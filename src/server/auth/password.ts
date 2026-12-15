import "server-only";
import bcrypt from "bcryptjs";

const COST = 12;

export function hashPassword(password: string) {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

/** Used when no user exists, so response time does not reveal which emails are registered. */
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO5L1C4KxLe4kZ4pVKY7l2sKq5xQyXr2u";
export async function burnPasswordCheck(password: string) {
  await bcrypt.compare(password, DUMMY_HASH);
}
