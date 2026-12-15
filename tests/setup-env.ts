// Point every test at the dedicated test database, never the dev one.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://umingle:umingle@localhost:5432/umingle_test?schema=public";
