/**
 * Entry point: `npm run realtime` (dev) / `npm run realtime:start` (prod).
 */
import "dotenv/config";
import { createServer } from "node:http";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { createRealtimeServer } from "./server";
import { cooldownFromEnv } from "../src/lib/realtime/matchmaking";

const port = Number(process.env.REALTIME_PORT ?? process.env.PORT ?? 4000);
const secret = process.env.REALTIME_SECRET ?? "";
const appUrl = process.env.APP_URL ?? "http://localhost:3000";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
if (secret.length < 32) throw new Error("REALTIME_SECRET must be set (32+ characters)");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let stats = () => ({});
const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", ...stats() }));
    return;
  }
  res.writeHead(404).end();
});

const server = createRealtimeServer(
  {
  db,
  secret,
  repeatMatchCooldownMs: cooldownFromEnv(process.env.REPEAT_MATCH_COOLDOWN_SECONDS),
  corsOrigin: appUrl.split(",").map((s) => s.trim()),
    log: (msg, extra) => console.log(`[realtime] ${msg}`, extra ?? ""),
  },
  httpServer,
);
stats = server.stats;

server.httpServer.listen(port, () => console.log(`[realtime] listening on :${port}, allowing ${appUrl}`));

async function shutdown() {
  console.log("[realtime] shutting down");
  await server.close();
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
