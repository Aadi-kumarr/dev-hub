// Hub login service: signup, login, logout and "who am I".
// Run from the hub folder: node server/auth.mjs
// Env (see server/.env.example): MONGO_URL, AUTH_DB_NAME, AUTH_SECRET, AUTH_PORT, AUTH_COOKIE_SECURE.

import http from "node:http";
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

const SECRET = env("AUTH_SECRET");
if (SECRET.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
const PORT = Number(env("AUTH_PORT", "4001"));
const COOKIE_SECURE = env("AUTH_COOKIE_SECURE", "false") === "true";

const client = new MongoClient(env("MONGO_URL"), { serverSelectionTimeoutMS: 5000 });
const authDb = client.db(env("AUTH_DB_NAME", "hub"));
const users = authDb.collection("users");
const meta = authDb.collection("meta");
await client.connect();
await users.createIndex({ email: 1 }, { unique: true });

// A throwaway hash so a login for an unknown email costs the same time as a real one.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString("hex"));

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

function cookieHeader(value, maxAge) {
  const parts = [`${COOKIE}=${value}`, "HttpOnly", "SameSite=Lax", "Path=/", `Max-Age=${maxAge}`];
  if (COOKIE_SECURE) parts.push("Secure");
  return parts.join("; ");
}

function readCookie(req, name) {
  const header = req.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

async function readBody(req) {
  if (!req.headers["content-type"]?.includes("application/json")) {
    throw Object.assign(new Error("Content-Type must be application/json"), { status: 415 });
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

async function signup(req, res) {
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
    await users.insertOne(doc);
  } catch (err) {
    if (err.code === 11000) return send(res, 409, { error: "An account with this email already exists." });
    throw err;
  }
  // The first account ever created owns all the data that existed before login.
  // The unique _id makes this safe even if two signups arrive at once.
  try {
    await meta.insertOne({ _id: "first_user", userId: doc._id });
    await users.updateOne({ _id: doc._id }, { $set: { isFirst: true } });
    doc.isFirst = true;
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
  const token = signSession(doc._id, SECRET, TTL_SECONDS, doc.isFirst);
  send(res, 201, { user: publicUser(doc) }, { "Set-Cookie": cookieHeader(token, TTL_SECONDS) });
}

async function login(req, res) {
  const body = await readBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const user = await users.findOne({ email });
  // Always run one scrypt check so timing doesn't reveal whether the email exists.
  const ok = verifyPassword(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) return send(res, 401, { error: "Email or password is wrong." });
  const token = signSession(user._id, SECRET, TTL_SECONDS, user.isFirst);
  send(res, 200, { user: publicUser(user) }, { "Set-Cookie": cookieHeader(token, TTL_SECONDS) });
}

async function me(req, res) {
  const userId = verifySession(readCookie(req, COOKIE), SECRET);
  const user = userId ? await users.findOne({ _id: userId }) : null;
  if (!user) return send(res, 401, { error: "Not signed in." });
  send(res, 200, { user: publicUser(user) });
}

function logout(_req, res) {
  send(res, 200, { ok: true }, { "Set-Cookie": cookieHeader("", 0) });
}

const routes = {
  "POST /auth/signup": signup,
  "POST /auth/login": login,
  "GET /auth/me": me,
  "POST /auth/logout": logout,
};

http
  .createServer(async (req, res) => {
    const handler = routes[`${req.method} ${new URL(req.url, "http://x").pathname}`];
    if (!handler) return send(res, 404, { error: "Not found." });
    try {
      await handler(req, res);
    } catch (err) {
      if (err.status) return send(res, err.status, { error: err.message });
      console.error(err);
      send(res, 500, { error: "Something went wrong. Is MongoDB running?" });
    }
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Hub auth on http://127.0.0.1:${PORT}`));
