import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// scrypt with OWASP-recommended cost (N=2^17, r=8, p=1). Parameters are stored
// with each hash so the cost can be raised later without breaking old hashes.
// PASSWORD_SCRYPT_LOG2_N lowers the cost for automated tests; production refuses a weaker value.
const DEFAULT_LOG2_N = 17;
function cost() {
  const log2N = Number(process.env.PASSWORD_SCRYPT_LOG2_N ?? DEFAULT_LOG2_N);
  if (!Number.isInteger(log2N) || log2N < 10 || log2N > 20) throw new Error("PASSWORD_SCRYPT_LOG2_N must be an integer from 10 to 20");
  if (process.env.NODE_ENV === "production" && log2N < DEFAULT_LOG2_N) {
    throw new Error("PASSWORD_SCRYPT_LOG2_N below 17 is not allowed in production");
  }
  return { N: 2 ** log2N, r: 8, p: 1 };
}
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

function derive(password: string, salt: Buffer, N: number, r: number, p: number, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, { N, r, p, maxmem: 256 * N * r }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const { N, r, p } = cost();
  const key = await derive(password, salt, N, r, p, KEY_LENGTH);
  return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    const [scheme, N, r, p, saltB64, keyB64] = storedHash.split("$");
    if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
    const expected = Buffer.from(keyB64, "base64");
    const actual = await derive(password, Buffer.from(saltB64, "base64"), Number(N), Number(r), Number(p), expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
