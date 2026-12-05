import { createHash, randomBytes } from "node:crypto";

// Random secrets handed to a browser (session cookie, invitation link, reset link).
// Only the SHA-256 hash is stored, so a database leak does not expose usable tokens.

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function generateToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString("base64url");
  return { raw, hash: hashToken(raw) };
}
