// One-time setup for the hub login: creates one random AUTH_SECRET and writes it into the
// env file of the hub login service and of each app that checks the login.
// Safe to run again: it reuses the secret already in hub/server/.env. The secret is never printed.
//   node scripts/setup-auth.mjs
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import crypto from "node:crypto";

const HUB_ENV = "hub/server/.env";
const targets = [
  HUB_ENV,
  "Fintra/.env.local",
  "throttle/.env",
  "Nivesh-control-room/backend/.env",
];

function readSecret(file) {
  if (!existsSync(file)) return null;
  const match = readFileSync(file, "utf8").match(/^AUTH_SECRET=(.{32,})$/m);
  const value = match?.[1].trim();
  // A placeholder copied from an example file is not a secret.
  return value && !/change-me|example|placeholder/i.test(value) ? value : null;
}

// The hub's env file starts from its example, so the other settings are there too.
if (!existsSync(HUB_ENV)) copyFileSync("hub/server/.env.example", HUB_ENV);

const secret = readSecret(HUB_ENV) ?? crypto.randomBytes(48).toString("base64url");

for (const file of targets) {
  if (!existsSync(file)) {
    console.log(`skipped  ${file} (not found)`);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const line = `AUTH_SECRET=${secret}`;
  const next = /^AUTH_SECRET=.*$/m.test(text)
    ? text.replace(/^AUTH_SECRET=.*$/m, line)
    : `${text}${text.endsWith("\n") || text === "" ? "" : "\n"}${line}\n`;
  if (next === text) {
    console.log(`ok       ${file} (already set)`);
  } else {
    writeFileSync(file, next);
    console.log(`updated  ${file}`);
  }
}
console.log("\nRestart start-all.bat so every app picks up the secret.");
