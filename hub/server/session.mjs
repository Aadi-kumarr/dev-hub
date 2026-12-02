// Password hashing and signed session tokens for the hub login.
// Node built-ins only, so there are no extra packages to install.
//
// Token format: base64url(payloadJSON) + "." + base64url(HMAC-SHA256(secret, payloadPart)).
// Each app backend checks the same token with the same AUTH_SECRET (see verifySession).

import crypto from "node:crypto";

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
  });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltB64, hashB64] = String(stored).split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
  });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

const b64url = (buf) => Buffer.from(buf).toString("base64url");

// first = true marks the very first account, which owns all pre-login data.
export function signSession(userId, secret, ttlSeconds, first = false) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ sub: userId, first: !!first, iat: now, exp: now + ttlSeconds }));
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

// Returns the user id when the token is genuine and unexpired, otherwise null.
export function verifySession(token, secret) {
  return verifySessionFull(token, secret)?.sub ?? null;
}

// Returns { sub, first } for a genuine, unexpired token, otherwise null.
export function verifySessionFull(token, secret) {
  if (!token || typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.exp !== "number" || data.exp < Math.floor(Date.now() / 1000)) return null;
    return typeof data.sub === "string" ? { sub: data.sub, first: data.first === true } : null;
  } catch {
    return null;
  }
}
