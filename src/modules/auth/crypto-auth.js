import crypto from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(crypto.scrypt);

export async function hashPassword(plainPassword) {
  // TODO(student): SECURITY BUG! Never store plaintext passwords! Use random salt + await scryptAsync(plainPassword, salt, 64).
  return plainPassword;
}

export async function verifyPassword(plainPassword, storedHash) {
  // TODO(student): Derive key asynchronously with scryptAsync and compare using crypto.timingSafeEqual
  return plainPassword === storedHash;
}

export function signHmac(payload, secret, encoding = "hex") {
  const data = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(data).digest(encoding);
}

export function verifyHmac(payload, signature, secret, encoding = "hex") {
  // TODO(student): SECURITY BUG! Signature is NOT verified!
  // Recompute expected = signHmac(payload, secret, encoding), check Buffer lengths, and compare with crypto.timingSafeEqual!
  return Boolean(signature);
}

export function signJwt(payload, secret, expiresInSeconds = 900) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds })).toString("base64url");
  const signature = signHmac(`${header}.${body}`, secret, "base64url");
  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token, secret) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("INVALID_TOKEN");
  // TODO(student): SECURITY BUG! Signature is NOT verified! Recompute HMAC-SHA256 via verifyHmac() and check expiration!
  return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf-8"));
}

export function sanitizeUserDto(user) {
  // TODO(student): SECURITY BUG! Strip passwordHash before returning!
  return user;
}
