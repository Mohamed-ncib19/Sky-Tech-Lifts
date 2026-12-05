import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Where file bytes live. The database holds the metadata; this holds the content.
// Nothing here is reachable by URL: every read goes through the files service,
// which checks access first.
export interface FileStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
}

// Stores files in a private directory on the server's disk. Used for development
// and single-server deployments. An S3-compatible implementation of the same
// interface replaces it for hosted deployments.
export class LocalFileStorage implements FileStorage {
  constructor(private readonly directory: string) {}

  private pathFor(key: string) {
    if (!/^[a-z0-9]+(\/[a-z0-9]+)*$/.test(key)) throw new Error("Invalid storage key");
    return path.join(this.directory, ...key.split("/"));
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

let storage: FileStorage | undefined;

// The directory is chosen at run time and lies outside the application bundle,
// so the bundler must not try to trace it.
export function getStorage(): FileStorage {
  return (storage ??= new LocalFileStorage(path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? ".storage")));
}
