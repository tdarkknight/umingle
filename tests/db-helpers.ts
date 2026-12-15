import { db } from "@/server/db";

/** Wipes all tables between tests. Only ever runs against the test database. */
export async function resetDatabase() {
  if (!process.env.DATABASE_URL?.includes("umingle_test") && !process.env.TEST_DATABASE_URL) {
    throw new Error("Refusing to reset a non-test database");
  }
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  if (list) await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
