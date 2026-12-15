/**
 * Production entry for single-service hosting (e.g. one Render web service):
 * Next.js and the realtime Socket.IO server share one HTTP server and port.
 * The browser connects to the page's own origin (REALTIME_EMBEDDED=true).
 *
 *   npm run build && npm run start:combined
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { createRealtimeServer } from "./server";
import { cooldownFromEnv } from "../src/lib/realtime/matchmaking";

const port = Number(process.env.PORT ?? 3000);
const secret = process.env.REALTIME_SECRET ?? "";
const appUrl = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
if (secret.length < 32) throw new Error("REALTIME_SECRET must be set (32+ characters)");
process.env.REALTIME_EMBEDDED = "true";

async function main() {
  const app = next({ dev: false, port });
  const handle = app.getRequestHandler();
  await app.prepare();

  // Socket.IO answers on /socket.io; everything else goes to Next.js.
  const httpServer = createServer((req, res) => {
    if (req.url?.startsWith("/socket.io")) return;
    void handle(req, res);
  });

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const realtime = createRealtimeServer(
    {
      db,
      secret,
      repeatMatchCooldownMs: cooldownFromEnv(process.env.REPEAT_MATCH_COOLDOWN_SECONDS),
      corsOrigin: appUrl.split(",").map((s) => s.trim()),
      log: (msg, extra) => console.log(`[realtime] ${msg}`, extra ?? ""),
    },
    httpServer,
  );

  httpServer.listen(port, () => console.log(`[umingle] web + realtime listening on :${port} (${appUrl})`));

  const shutdown = async () => {
    console.log("[umingle] shutting down");
    await realtime.close();
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
