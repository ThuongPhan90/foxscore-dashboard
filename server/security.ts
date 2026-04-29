import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { COOKIE_NAME, SESSION_TTL_MS } from "../shared/const";

const HASH_ALGO = "sha256";
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAX_MEM = 64 * 1024 * 1024;

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 6;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

interface SessionRecord {
  userId: string;
  csrfToken: string;
  expiresAt: number;
}

interface LoginAttemptRecord {
  count: number;
  windowStart: number;
  blockedUntil: number;
}

const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, LoginAttemptRecord>();

function hashToken(token: string): string {
  return createHash(HASH_ALGO).update(token).digest("hex");
}

function nowMs(): number {
  return Date.now();
}

export function parseCookies(rawCookie: string | undefined): Record<string, string> {
  if (!rawCookie) {
    return {};
  }
  return rawCookie.split(";").reduce<Record<string, string>>((acc, chunk) => {
    const trimmed = chunk.trim();
    if (!trimmed) {
      return acc;
    }
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex < 0) {
      return acc;
    }
    const key = decodeURIComponent(trimmed.slice(0, separatorIndex).trim());
    const value = decodeURIComponent(trimmed.slice(separatorIndex + 1).trim());
    acc[key] = value;
    return acc;
  }, {});
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function serializeSessionCookie(token: string): string {
  const attributes = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isProduction()) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}

export function serializeClearedSessionCookie(): string {
  const attributes = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
  ];
  if (isProduction()) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}

function cleanupExpiredSessions(): void {
  const now = nowMs();
  sessions.forEach((session, key) => {
    if (session.expiresAt <= now) {
      sessions.delete(key);
    }
  });
}

export function createSession(userId: string): {
  token: string;
  csrfToken: string;
  expiresAt: number;
} {
  cleanupExpiredSessions();
  const token = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(24).toString("base64url");
  const expiresAt = nowMs() + SESSION_TTL_MS;
  sessions.set(hashToken(token), { userId, csrfToken, expiresAt });
  return { token, csrfToken, expiresAt };
}

export function getSessionFromToken(
  token: string | undefined,
): (SessionRecord & { tokenHash: string }) | null {
  if (!token) {
    return null;
  }
  cleanupExpiredSessions();
  const tokenHash = hashToken(token);
  const session = sessions.get(tokenHash);
  if (!session) {
    return null;
  }
  if (session.expiresAt <= nowMs()) {
    sessions.delete(tokenHash);
    return null;
  }
  return { ...session, tokenHash };
}

export function rotateSessionTtl(tokenHash: string): void {
  const current = sessions.get(tokenHash);
  if (!current) {
    return;
  }
  sessions.set(tokenHash, { ...current, expiresAt: nowMs() + SESSION_TTL_MS });
}

export function invalidateSession(token: string | undefined): void {
  if (!token) {
    return;
  }
  sessions.delete(hashToken(token));
}

export function invalidateSessionsForUser(userId: string): void {
  sessions.forEach((session, tokenHash) => {
    if (session.userId === userId) {
      sessions.delete(tokenHash);
    }
  });
}

function deriveRateLimitKey(ipAddress: string, username: string): string {
  return `${ipAddress.toLowerCase()}::${username.trim().toLowerCase()}`;
}

export function checkLoginRateLimit(
  ipAddress: string,
  username: string,
): { allowed: true } | { allowed: false; retryAfterMs: number } {
  const key = deriveRateLimitKey(ipAddress, username);
  const current = loginAttempts.get(key);
  if (!current) {
    return { allowed: true };
  }

  const now = nowMs();
  if (current.blockedUntil > now) {
    return { allowed: false, retryAfterMs: current.blockedUntil - now };
  }

  return { allowed: true };
}

export function registerLoginFailure(ipAddress: string, username: string): void {
  const key = deriveRateLimitKey(ipAddress, username);
  const now = nowMs();
  const current = loginAttempts.get(key);

  if (!current) {
    loginAttempts.set(key, {
      count: 1,
      windowStart: now,
      blockedUntil: 0,
    });
    return;
  }

  if (now - current.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, {
      count: 1,
      windowStart: now,
      blockedUntil: 0,
    });
    return;
  }

  const nextCount = current.count + 1;
  const blockedUntil =
    nextCount >= LOGIN_MAX_ATTEMPTS ? now + LOGIN_LOCK_MS : current.blockedUntil;

  loginAttempts.set(key, {
    count: nextCount,
    windowStart: current.windowStart,
    blockedUntil,
  });
}

export function clearLoginFailures(ipAddress: string, username: string): void {
  const key = deriveRateLimitKey(ipAddress, username);
  loginAttempts.delete(key);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAX_MEM,
  }) as Buffer;
  return [
    "scrypt",
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const [, nValue, rValue, pValue, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(hashB64, "base64");
  const derived = scryptSync(password, salt, expected.length, {
    N: Number(nValue),
    r: Number(rValue),
    p: Number(pValue),
    maxmem: SCRYPT_MAX_MEM,
  }) as Buffer;
  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}
