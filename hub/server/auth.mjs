// Hub login service for local use: node --env-file=server/.env server/auth.mjs
// (hosted, the same code runs as the function in api/auth.mjs).
import http from "node:http";
import { handleAuth, start } from "./auth-core.mjs";

const PORT = Number(process.env.AUTH_PORT ?? "4001");

await start(); // fail at startup, not on the first request, if MongoDB or the secret is wrong

http
  .createServer((req, res) => handleAuth(req, res, new URL(req.url, "http://x").pathname))
  .listen(PORT, "127.0.0.1", () => console.log(`Hub auth on http://127.0.0.1:${PORT}`));
