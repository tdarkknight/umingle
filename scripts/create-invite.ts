/**
 * Creates beta invite codes.
 *   npm run invite:create -- [count=1] [maxUses=1]
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function code() {
  const chars = Array.from(randomBytes(8), (b) => alphabet[b % alphabet.length]).join("");
  return `UM-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

async function main() {
  const count = Math.min(100, Math.max(1, Number(process.argv[2] ?? 1)));
  const maxUses = Math.min(1000, Math.max(1, Number(process.argv[3] ?? 1)));
  for (let i = 0; i < count; i++) {
    const invite = await db.inviteCode.create({ data: { code: code(), maxUses } });
    console.log(invite.code);
  }
}

main().finally(() => db.$disconnect());
