import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
import { COOKIE_NAME } from "../../shared/const.js";

export const LOCAL_ADMIN_OPEN_ID = "alberto-local-admin";
export const LOCAL_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const SESSION_ISSUER = "alberto";
const SESSION_AUDIENCE = "alberto-app";

export function getLocalAdminUsername(): string {
  return process.env.ALBERTO_ADMIN_USERNAME?.trim() || "alberto";
}

export function isLocalAuthConfigured(hasStoredPassword = false): boolean {
  return Boolean(
    (process.env.ALBERTO_ADMIN_PASSWORD || hasStoredPassword) &&
      (process.env.ALBERTO_SESSION_SECRET?.length ?? 0) >= 32
  );
}

function safeEqual(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

export function hashLocalPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyStoredLocalPassword(password: string, storedHash: string): boolean {
  try {
    const [algorithm, saltHex, hashHex, extra] = storedHash.split("$");
    if (algorithm !== "scrypt" || !saltHex || !hashHex || extra !== undefined) return false;
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = scryptSync(password, salt, expected.length);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function verifyLocalCredentials(
  username: string,
  password: string,
  storedHash?: string | null,
): boolean {
  if (!username || !password || !safeEqual(username, getLocalAdminUsername())) return false;
  if (storedHash) return verifyStoredLocalPassword(password, storedHash);
  const expectedPassword = process.env.ALBERTO_ADMIN_PASSWORD;
  return Boolean(expectedPassword && safeEqual(password, expectedPassword));
}

function getSessionKey(): Uint8Array {
  const secret = process.env.ALBERTO_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ALBERTO_SESSION_SECRET must contain at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function createLocalSessionToken(): Promise<string> {
  return new SignJWT({ username: getLocalAdminUsername() })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(LOCAL_ADMIN_OPEN_ID)
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${LOCAL_SESSION_TTL_SECONDS}s`)
    .sign(getSessionKey());
}

export async function getLocalSession(
  req: Request
): Promise<{ openId: string; username: string } | null> {
  const token = parseCookieHeader(req.headers.cookie ?? "")[COOKIE_NAME];
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSessionKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    });
    const username = payload.username;
    if (
      payload.sub !== LOCAL_ADMIN_OPEN_ID ||
      typeof username !== "string" ||
      username !== getLocalAdminUsername()
    ) {
      return null;
    }
    return { openId: LOCAL_ADMIN_OPEN_ID, username };
  } catch {
    return null;
  }
}
