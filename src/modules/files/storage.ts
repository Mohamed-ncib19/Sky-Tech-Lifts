import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Where file bytes live. The database holds the metadata; this holds the content.
// Nothing here is reachable by URL: every read goes through the files service,
// which checks access first.
export interface FileStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
}

const KEY = /^[a-z0-9]+(\/[a-z0-9]+)*$/;
const checked = (key: string) => {
  if (!KEY.test(key)) throw new Error("Invalid storage key");
  return key;
};

// Stores files in a private directory on the server's disk. Used for development
// and single-server deployments.
export class LocalFileStorage implements FileStorage {
  constructor(private readonly directory: string) {}

  private pathFor(key: string) {
    return path.join(this.directory, ...checked(key).split("/"));
  }

  async put(key: string, bytes: Buffer) {
    const target = this.pathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx" });
  }

  get(key: string) {
    return readFile(this.pathFor(key));
  }
}

type S3Options = {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
  prefix: string;
};
type Sdk = typeof import("@aws-sdk/client-s3");

// Stores files in a private bucket of S3 or of a service that speaks the same
// protocol. Needed with several copies of the application behind a load
// balancer: they must all see the same files. The bucket stays private; the
// application is the only reader.
export class S3FileStorage implements FileStorage {
  private loaded?: Promise<{ sdk: Sdk; client: InstanceType<Sdk["S3Client"]> }>;

  constructor(private readonly options: S3Options) {}

  // Loaded on first use: a server that stores files on disk never loads the SDK.
  private open() {
    const { region, endpoint, forcePathStyle, accessKeyId, secretAccessKey } = this.options;
    return (this.loaded ??= import("@aws-sdk/client-s3").then((sdk) => ({
      sdk,
      client: new sdk.S3Client({
        region,
        endpoint,
        forcePathStyle,
        // Without keys the SDK's own chain applies (for example the role of the server).
        credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
      }),
    })));
  }

  async put(key: string, bytes: Buffer) {
    const { sdk, client } = await this.open();
    await client.send(new sdk.PutObjectCommand({ Bucket: this.options.bucket, Key: this.options.prefix + checked(key), Body: bytes }));
  }

  async get(key: string) {
    const { sdk, client } = await this.open();
    const answer = await client.send(new sdk.GetObjectCommand({ Bucket: this.options.bucket, Key: this.options.prefix + checked(key) }));
    if (!answer.Body) throw new Error("The stored file has no content");
    return Buffer.from(await answer.Body.transformToByteArray());
  }
}

// STORAGE_DRIVER=s3 chooses the bucket; anything else the directory.
export function storageFromEnv(env: NodeJS.ProcessEnv = process.env): FileStorage {
  if (env.STORAGE_DRIVER === "s3") {
    if (!env.S3_BUCKET) throw new Error("STORAGE_DRIVER is s3 but S3_BUCKET is not set");
    return new S3FileStorage({
      bucket: env.S3_BUCKET,
      region: env.S3_REGION || "us-east-1",
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
      accessKeyId: env.S3_ACCESS_KEY_ID || undefined,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY || undefined,
      prefix: env.S3_PREFIX ?? "",
    });
  }
  // The directory is chosen at run time and lies outside the application bundle,
  // so the bundler must not try to trace it.
  return new LocalFileStorage(path.resolve(/* turbopackIgnore: true */ env.STORAGE_DIR ?? ".storage"));
}

let storage: FileStorage | undefined;

export function getStorage(): FileStorage {
  return (storage ??= storageFromEnv());
}
