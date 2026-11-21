// Runs before `npm start`. Makes sure PostgreSQL accepts connections for Throttle. This only
// opens a TCP socket: it never logs in to PostgreSQL or reads or writes any database.
import { readFileSync } from "node:fs";
import net from "node:net";

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 5432;
const SERVICE = "postgresql-x64-17";
const ENV_FILE = "throttle/.env";

// DATABASE_URL from the environment wins, as it does for Throttle itself.
function readDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const line = readFileSync(ENV_FILE, "utf8")
      .split(/\r?\n/)
      .find((entry) => /^\s*DATABASE_URL\s*=/.test(entry));
    return line?.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
  } catch {
    return undefined;
  }
}

function target() {
  try {
    const url = new URL(readDatabaseUrl());
    return { host: url.hostname || DEFAULT_HOST, port: Number(url.port) || DEFAULT_PORT };
  } catch {
    return { host: DEFAULT_HOST, port: DEFAULT_PORT };
  }
}

const { host: HOST, port: PORT } = target();

function isListening() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: HOST, port: PORT });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(1500);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

if (await isListening()) {
  console.log(`PostgreSQL is running on ${HOST}:${PORT}.`);
  process.exit(0);
}

console.error(`
PostgreSQL is not running on ${HOST}:${PORT}, so nothing else was launched. Throttle needs it.

Start the "${SERVICE}" Windows service. Starting a service needs administrator rights, so either:
  - open Services, find "${SERVICE}" and click Start, or
  - run this in an administrator terminal: net start ${SERVICE}
Then run start-all again.
`);
process.exit(1);
