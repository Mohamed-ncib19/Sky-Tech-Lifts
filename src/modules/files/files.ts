import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/server/db";
import { NotFoundError, ValidationError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { getStorage } from "./storage";

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

// The type is decided from the first bytes of the content. The file name and the
// type announced by the browser are never trusted.
export function detectMimeType(bytes: Buffer): string | null {
  const startsWith = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

// Other modules (tasks, completion submissions, maintenance) register here how a
// file attached to one of their records may be read. Access to a file always
// derives from access to the record it is attached to.
export type FileAccessRule = (ctx: AccessContext, fileId: string) => Promise<boolean>;
const accessRules: FileAccessRule[] = [];
export function registerFileAccessRule(rule: FileAccessRule) {
  accessRules.push(rule);
}

export async function storeFile(ctx: AccessContext, input: { name: string; bytes: Buffer }) {
  if (input.bytes.length === 0) throw new ValidationError("file_empty", "The file is empty.");
  if (input.bytes.length > MAX_FILE_BYTES) {
    throw new ValidationError("file_too_large", "The file is larger than 15 MB.");
  }
  const mimeType = detectMimeType(input.bytes);
  if (!mimeType) {
    throw new ValidationError("file_type_not_allowed", "Only JPEG, PNG and WebP images and PDF documents are accepted.");
  }

  const id = randomBytes(16).toString("hex");
  const storageKey = `${id.slice(0, 2)}/${id}`;
  await getStorage().put(storageKey, input.bytes);

  return prisma.file.create({
    data: {
      storageKey,
      originalName: input.name.slice(0, 255),
      mimeType,
      sizeBytes: input.bytes.length,
      sha256: createHash("sha256").update(input.bytes).digest("hex"),
      uploadedById: ctx.userId,
    },
    select: { id: true, originalName: true, mimeType: true, sizeBytes: true, uploadedAt: true },
  });
}

// The record of a file the caller may read. The content is not touched.
async function readableFile(ctx: AccessContext, fileId: string) {
  const file = await prisma.file.findUnique({
    where: { id: fileId },
    select: { originalName: true, mimeType: true, sizeBytes: true, sha256: true, storageKey: true, uploadedById: true },
  });
  if (!file) throw new NotFoundError();

  let allowed = file.uploadedById === ctx.userId;
  for (const rule of accessRules) {
    if (allowed) break;
    allowed = await rule(ctx, fileId);
  }
  // Not found rather than forbidden: the existence of the file is not revealed.
  if (!allowed) throw new NotFoundError();
  return file;
}

export async function openFile(ctx: AccessContext, fileId: string) {
  const file = await readableFile(ctx, fileId);
  return {
    name: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: Number(file.sizeBytes),
    bytes: await getStorage().get(file.storageKey),
  };
}

const THUMBNAIL_EDGE = 480;

// The small copy of a photo, for galleries (X-007): at most 480 pixels on its
// longer side, WebP. Made the first time it is asked for and kept in storage
// next to the original, so photos stored before this existed get one too.
async function thumbnailOf(storageKey: string): Promise<Buffer> {
  const storage = getStorage();
  const key = `t/${storageKey}`;
  try {
    return await storage.get(key);
  } catch {
    // Not made yet.
  }
  const original = await storage.get(storageKey);
  const { default: sharp } = await import("sharp");
  const small = await sharp(original)
    .autoOrient()
    .resize(THUMBNAIL_EDGE, THUMBNAIL_EDGE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
  // Another request may have stored it a moment ago: the copy is the same.
  await storage.put(key, small).catch(() => undefined);
  return small;
}

const notFound = () => new Response("Not found", { status: 404 });

// The answer to a download. A stored file never changes, so its checksum is
// its validator: a browser that already has the file sends the validator back
// and is answered "unchanged" (304) without the content being read or sent.
// "no-cache" makes the browser ask every time, so access is checked on every
// request and nothing is shown from a cache after access is lost.
export async function serveFile(ctx: AccessContext, fileId: string, ifNoneMatch: string | null, small = false): Promise<Response> {
  let file: Awaited<ReturnType<typeof readableFile>>;
  try {
    file = await readableFile(ctx, fileId);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound();
    throw error;
  }
  // The small copy exists for photos only; a document is always sent whole.
  const asThumbnail = small && file.mimeType.startsWith("image/");
  const etag = asThumbnail ? `"${file.sha256}-s"` : `"${file.sha256}"`;
  const caching = { ETag: etag, "Cache-Control": "private, no-cache" };
  const known = (ifNoneMatch ?? "").split(",").map((value) => value.trim().replace("W/", ""));
  if (known.includes(etag)) return new Response(null, { status: 304, headers: caching });

  const bytes = asThumbnail ? await thumbnailOf(file.storageKey) : await getStorage().get(file.storageKey);
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...caching,
      "Content-Type": asThumbnail ? "image/webp" : file.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
