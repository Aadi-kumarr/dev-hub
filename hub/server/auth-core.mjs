// Hub login: signup, login, logout and "who am I". Used two ways:
//   - locally, by server/auth.mjs (a small Node server on port 4001)
//   - hosted, by api/auth.mjs (a Vercel serverless function)
// Env: MONGO_URL, AUTH_DB_NAME (default hub), AUTH_SECRET (32+ chars), AUTH_COOKIE_SECURE.

import crypto from "node:crypto";
import { MongoClient } from "mongodb";
import { hashPassword, signSession, verifyPassword, verifySession } from "./session.mjs";

const COOKIE = "hub_session";
const TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_BODY = 16 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") throw new Error(`${name} is not set (see server/.env.example)`);
  return value;
};

// Connected once per process. A hosted function keeps this between requests while warm.
let started = null;
export function start() {
  started ??= (async () => {
    const secret = env("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
    const client = new MongoClient(env("MONGO_URL"), { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const db = client.db(env("AUTH_DB_NAME", "hub"));
    const users = db.collection("users");
    await users.createIndex({ email: 1 }, { unique: true });
    return {
      secret,
      secure: env("AUTH_COOKIE_SECURE", "false") === "true",
      users,
      meta: db.collection("meta"),
      // A throwaway hash, so a login for an unknown email costs the same time as a real one.
      dummyHash: hashPassword(crypto.randomBytes(16).toString("hex")),
    };
  })().catch((err) => {
    started = null; // let the next request try again
    throw err;
  });
  return started;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

function cookieHeader(ctx, value, maxAge) {
  const parts = [`${COOKIE}=${value}`, "HttpOnly", "SameSite=Lax", "Path=/", `Max-Age=${maxAge}`];
  if (ctx.secure) parts.push("Secure");
  return parts.join("; ");
}

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

async function readBody(req) {
  if (!req.headers["content-type"]?.includes("application/json")) {
    throw Object.assign(new Error("Content-Type must be application/json"), { status: 415 });
  }
  // Vercel has already read and parsed the body; a plain Node server has not.
  if (req.body !== undefined) {
    try {
      return typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});
    } catch {
      throw Object.assign(new Error("Request body is not valid JSON"), { status: 400 });
    }
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Request too large"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("Request body is not valid JSON"), { status: 400 });
  }
}

const publicUser = (doc) => ({ id: doc._id, email: doc.email, name: doc.name });

async function signup(ctx, req, res) {
  const body = await readBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const name = String(body.name ?? "").trim().slice(0, 60);
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return send(res, 400, { error: "Enter a valid email address." });
  }
  if (password.length < 8 || password.length > 200) {
    return send(res, 400, { error: "Password must be between 8 and 200 characters." });
  }
  const doc = {
    _id: crypto.randomUUID(),
    email,
    name: name || email.split("@")[0],
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  try {
    await ctx.users.insertOne(doc);
  } catch (err) {
    if (err.code === 11000) return send(res, 409, { error: "An account with this email already exists." });
    throw err;
  }
  // The first account ever created owns all the data that existed before login.
  // The unique _id makes this safe even if two signups arrive at once.
  try {
    await ctx.meta.insertOne({ _id: "first_user", userId: doc._id });
    await ctx.users.updateOne({ _id: doc._id }, { $set: { isFirst: true } });
    doc.isFirst = true;
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
  const token = signSession(doc._id, ctx.secret, TTL_SECONDS, doc.isFirst);
  send(res, 201, { user: publicUser(doc) }, { "Set-Cookie": cookieHeader(ctx, token, TTL_SECONDS) });
}

async function login(ctx, req, res) {
  const body = await readBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const user = await ctx.users.findOne({ email });
  // Always run one scrypt check so timing doesn't reveal whether the email exists.
  const ok = verifyPassword(password, user ? user.passwordHash : ctx.dummyHash);
  if (!user || !ok) return send(res, 401, { error: "Email or password is wrong." });
  const token = signSession(user._id, ctx.secret, TTL_SECONDS, user.isFirst);
  send(res, 200, { user: publicUser(user) }, { "Set-Cookie": cookieHeader(ctx, token, TTL_SECONDS) });
}

async function me(ctx, req, res) {
  const userId = verifySession(readCookie(req, COOKIE), ctx.secret);
  const user = userId ? await ctx.users.findOne({ _id: userId }) : null;
  if (!user) return send(res, 401, { error: "Not signed in." });
  send(res, 200, { user: publicUser(user) });
}

function logout(ctx, _req, res) {
  send(res, 200, { ok: true }, { "Set-Cookie": cookieHeader(ctx, "", 0) });
}

const routes = {
  "POST /auth/signup": signup,
  "POST /auth/login": login,
  "GET /auth/me": me,
  "POST /auth/logout": logout,
};

/** Handles one request for pathname such as "/auth/login". */
export async function handleAuth(req, res, pathname) {
  const handler = routes[`${req.method} ${pathname}`];
  if (!handler) return send(res, 404, { error: "Not found." });
  try {
    await handler(await start(), req, res);
  } catch (err) {
    if (err.status) return send(res, err.status, { error: err.message });
    console.error(err);
    send(res, 500, { error: "Something went wrong. Is MongoDB reachable?" });
  }
}
