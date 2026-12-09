import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function passwordFields(password: string) {
  const password_salt = randomBytes(16).toString("hex");
  const digest = (await derive(password, password_salt, 64)) as Buffer;
  return { password_salt, password_hash: "scrypt:" + digest.toString("hex") };
}

export async function matchesPassword(password: string, hash: string, salt: string) {
  const modern = hash.startsWith("scrypt:");
  const stored = Buffer.from(modern ? hash.slice(7) : hash, "hex");
  const digest = modern ? (await derive(password, salt, 64) as Buffer)
    : createHash("sha256").update(password + salt).digest();
  return stored.length === digest.length && timingSafeEqual(stored, digest);
}

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && value.length <= 128;
}
