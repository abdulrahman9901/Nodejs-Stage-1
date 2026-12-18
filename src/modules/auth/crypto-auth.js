import crypto from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(crypto.scrypt);

export async function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(plainPassword, salt, 64)).toString("hex");
  return `${salt}:${derived}`;
}

export async function verifyPassword(plainPassword, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = await scryptAsync(plainPassword, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signHmac(payload, secret, encoding = "hex") {
  const data = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(data).digest(encoding);
}

export function verifyHmac(payload, signature, secret, encoding = "hex") {
  if (!signature || typeof signature !== "string") return false;
  const expected = signHmac(payload, secret, encoding);
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function signJwt(payload, secret, expiresInSeconds = 900) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds })
  ).toString("base64url");
  const signature = signHmac(`${header}.${body}`, secret, "base64url");
  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token, secret) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("INVALID_TOKEN");
  const [header, body, sig] = parts;
  if (!verifyHmac(`${header}.${body}`, sig, secret, "base64url")) {
    throw new Error("INVALID_SIGNATURE");
  }

  const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
  if (decoded.exp !== undefined && decoded.exp < Math.floor(Date.now() / 1000)) {
    throw new Error("TOKEN_EXPIRED");
  }
  return decoded;
}

export function sanitizeUserDto({ passwordHash, ...safeUser }) {
  return safeUser;
}
