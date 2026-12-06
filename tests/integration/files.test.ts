import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import { MAX_FILE_BYTES, getStorage, openFile, serveFile, storeFile } from "@/modules/files";
import { actor } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

// Smallest byte sequences that start like the real formats.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("jpeg-body")]);
const PDF = Buffer.from("%PDF-1.7 pdf-body");
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBPVP8 body")]);

describe("storeFile", () => {
  it("stores the bytes and records name, size, checksum and uploader", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });

    const row = await prisma.file.findUniqueOrThrow({ where: { id: file.id } });
    expect(row.originalName).toBe("cabin.png");
    expect(Number(row.sizeBytes)).toBe(PNG.length);
    expect(row.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(row.uploadedById).toBe(chief.user.id);
    expect((await openFile(chief.ctx, file.id)).bytes.equals(PNG)).toBe(true);
  });

  it.each([
    ["photo.jpg", JPEG, "image/jpeg"],
    ["photo.png", PNG, "image/png"],
    ["photo.webp", WEBP, "image/webp"],
    ["report.pdf", PDF, "application/pdf"],
  ])("recognises %s from its content", async (name, bytes, mimeType) => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name, bytes });
    expect(file.mimeType).toBe(mimeType);
  });

  it("decides the type from the content, not from the file name", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "holiday.pdf", bytes: JPEG });
    expect(file.mimeType).toBe("image/jpeg");
  });

  it("refuses content that is neither an image nor a PDF, whatever its name says", async () => {
    const chief = await actor("project_chief");
    await expect(
      storeFile(chief.ctx, { name: "innocent.png", bytes: Buffer.from("<html><script>alert(1)</script></html>") }),
    ).rejects.toMatchObject({ code: "file_type_not_allowed" });
    expect(await prisma.file.count()).toBe(0);
  });

  it("refuses an empty file", async () => {
    const chief = await actor("project_chief");
    await expect(storeFile(chief.ctx, { name: "empty.png", bytes: Buffer.alloc(0) })).rejects.toMatchObject({
      code: "file_empty",
    });
  });

  it("refuses a file over the size limit", async () => {
    const chief = await actor("project_chief");
    const tooBig = Buffer.concat([PNG, Buffer.alloc(MAX_FILE_BYTES)]);
    await expect(storeFile(chief.ctx, { name: "huge.png", bytes: tooBig })).rejects.toMatchObject({
      code: "file_too_large",
    });
  });

  it("never uses the original file name in the storage key", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "../../etc/passwd.png", bytes: PNG });
    const row = await prisma.file.findUniqueOrThrow({ where: { id: file.id } });
    expect(row.storageKey).not.toContain("passwd");
    expect(row.storageKey).not.toContain("..");
  });
});

describe("openFile", () => {
  it("reports a file as not found to a user who has no access to it", async () => {
    const chief = await actor("project_chief");
    const otherChief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });

    await expect(openFile(otherChief.ctx, file.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("does not open a file for an admin just because they are an admin", async () => {
    const chief = await actor("project_chief");
    const admin = await actor("admin");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });

    await expect(openFile(admin.ctx, file.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("reports an unknown file as not found", async () => {
    const chief = await actor("project_chief");
    await expect(openFile(chief.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });
});

// A stored file never changes, so a browser that already has it is told
// "unchanged" instead of being sent the content again. Access is still checked
// on every request: nothing is served from a cache without asking the server.
describe("serveFile", () => {
  it("sends the content with a validator and asks the browser to check back every time", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });

    const response = await serveFile(chief.ctx, file.id, null);

    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).equals(PNG)).toBe(true);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("ETag")).toMatch(/^"[0-9a-f]{64}"$/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("answers unchanged, without reading the content, when the browser already has the file", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });
    const etag = (await serveFile(chief.ctx, file.id, null)).headers.get("ETag")!;
    const read = vi.spyOn(getStorage(), "get");

    const response = await serveFile(chief.ctx, file.id, etag);

    expect(response.status).toBe(304);
    expect((await response.arrayBuffer()).byteLength).toBe(0);
    expect(response.headers.get("ETag")).toBe(etag);
    expect(read).not.toHaveBeenCalled();
    read.mockRestore();
  });

  it("sends the content again when the browser has something else", async () => {
    const chief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });

    expect((await serveFile(chief.ctx, file.id, '"something-else"')).status).toBe(200);
  });

  it("answers not found to someone without access, even when they name the right validator", async () => {
    const chief = await actor("project_chief");
    const otherChief = await actor("project_chief");
    const file = await storeFile(chief.ctx, { name: "cabin.png", bytes: PNG });
    const etag = (await serveFile(chief.ctx, file.id, null)).headers.get("ETag")!;

    const response = await serveFile(otherChief.ctx, file.id, etag);

    expect(response.status).toBe(404);
    expect(response.headers.get("ETag")).toBeNull();
    expect((await serveFile(chief.ctx, "00000000-0000-0000-0000-000000000000", null)).status).toBe(404);
  });
});
