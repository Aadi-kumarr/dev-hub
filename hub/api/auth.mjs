// Vercel serverless function behind /auth/* (see the rewrite in vercel.json).
import { handleAuth } from "../server/auth-core.mjs";

export default async function handler(req, res) {
  const action = new URL(req.url, "http://x").searchParams.get("action") ?? "";
  await handleAuth(req, res, `/auth/${action}`);
}
