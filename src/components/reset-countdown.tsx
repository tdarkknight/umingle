"use client";
import { useSyncExternalStore } from "react";

const TICK_MS = 30_000;
function subscribe(cb: () => void) {
  const t = setInterval(cb, TICK_MS);
  return () => clearInterval(t);
}
// Snapshot changes every 30 s; null on the server so there is no hydration mismatch.
const getSnapshot = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const getServerSnapshot = () => null;

/** Time until the next 00:00 UTC, when missions and daily limits reset. */
export function ResetCountdown() {
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (now === null) return null;
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const mins = Math.ceil((next - now) / 60_000);
  const local = new Date(next).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <span>
      Resets in {Math.floor(mins / 60)}h {mins % 60}m (at {local} your time)
    </span>
  );
}
