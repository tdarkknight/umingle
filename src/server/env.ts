import "server-only";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  INVITE_ONLY: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  REALTIME_SECRET: z.string().optional(),
  NEXT_PUBLIC_REALTIME_URL: z.string().url().optional(),
  STUN_URLS: z.string().optional(),
  TURN_URLS: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${msg}`);
  }
  return parsed.data;
}

let cached: ReturnType<typeof load> | undefined;

/** Lazily validated env, so `next build` does not need runtime secrets. */
export function env() {
  cached ??= load();
  return cached;
}

export function isGoogleConfigured() {
  const e = env();
  return Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
}

export function realtimeConfig() {
  const e = env();
  if (!e.REALTIME_SECRET || e.REALTIME_SECRET.length < 32 || !e.NEXT_PUBLIC_REALTIME_URL) return null;
  const list = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const iceServers: { urls: string[]; username?: string; credential?: string }[] = [];
  const stun = list(e.STUN_URLS);
  iceServers.push({ urls: stun.length ? stun : ["stun:stun.l.google.com:19302"] });
  const turn = list(e.TURN_URLS);
  if (turn.length) iceServers.push({ urls: turn, username: e.TURN_USERNAME, credential: e.TURN_CREDENTIAL });
  return { secret: e.REALTIME_SECRET, url: e.NEXT_PUBLIC_REALTIME_URL, iceServers, hasTurn: turn.length > 0 };
}
