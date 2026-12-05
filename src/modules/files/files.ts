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

export async function openFile(ctx: AccessContext, fileId: string) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) throw new NotFoundError();

  let allowed = file.uploadedById === ctx.userId;
  for (const rule of accessRules) {
    if (allowed) break;
    allowed = await rule(ctx, fileId);
  }
  // Not found rather than forbidden: the existence of the file is not revealed.
  if (!allowed) throw new NotFoundError();

  return {
    name: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: Number(file.sizeBytes),
    bytes: await getStorage().get(file.storageKey),
  };
}
