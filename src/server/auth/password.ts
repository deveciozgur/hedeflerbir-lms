import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Password hashing with Node's built-in scrypt, which runs on libuv's threadpool: a login burst no longer
 * stalls every other request the way pure-JS bcryptjs (cost 12, ~300 ms on the only thread) did, and no
 * native module has to build on Hostinger. Parameters follow OWASP's scrypt option N=2^14, r=8, p=5
 * (16 MiB per hash). Format: `$scrypt$ln=14,r=8,p=5$<salt>$<key>` (base64).
 *
 * Existing bcrypt hashes (`$2a$`/`$2b$`/`$2y$`) still verify; `verifyPassword` reports them as
 * `needsRehash`, and a successful login replaces them. Kept free of `server-only` so the seed can use it.
 */
const LOG_N = 14;
const R = 8;
const P = 5;
const KEY_LENGTH = 64;
const PREFIX = "$scrypt$";

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { ...options, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, { N: 2 ** LOG_N, r: R, p: P });
  return `${PREFIX}ln=${LOG_N},r=${R},p=${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

type Parsed = { logN: number; r: number; p: number; salt: Buffer; key: Buffer };

function parse(stored: string): Parsed | null {
  const match = /^\$scrypt\$ln=(\d{1,2}),r=(\d{1,2}),p=(\d{1,2})\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/.exec(stored);
  if (!match) return null;
  const [, logN = "", r = "", p = "", salt = "", key = ""] = match;
  return { logN: Number(logN), r: Number(r), p: Number(p), salt: Buffer.from(salt, "base64"), key: Buffer.from(key, "base64") };
}

export const isLegacyHash = (stored: string) => /^\$2[aby]\$/.test(stored);

export type PasswordCheck = { valid: boolean; needsRehash: boolean };

/** Checks a password against a stored scrypt or legacy bcrypt hash. Unknown formats never match. */
export async function verifyPassword(password: string, stored: string): Promise<PasswordCheck> {
  if (isLegacyHash(stored)) return { valid: await bcrypt.compare(password, stored), needsRehash: true };
  const parsed = parse(stored);
  if (!parsed || parsed.key.length !== KEY_LENGTH) return { valid: false, needsRehash: false };
  const key = await derive(password, parsed.salt, { N: 2 ** parsed.logN, r: parsed.r, p: parsed.p });
  const valid = timingSafeEqual(key, parsed.key);
  return { valid, needsRehash: valid && (parsed.logN !== LOG_N || parsed.r !== R || parsed.p !== P) };
}

let dummyHash: Promise<string> | undefined;

/**
 * Burns the same work as a real check when the account doesn't exist or has no password, so the response
 * time doesn't reveal whether an e-mail is registered. The throwaway hash is made once per process.
 */
export async function verifyAgainstDummy(password: string): Promise<void> {
  dummyHash ??= hashPassword(randomBytes(24).toString("base64"));
  await verifyPassword(password, await dummyHash);
}
