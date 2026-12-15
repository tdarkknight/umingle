import { cn } from "@/lib/utils";

/**
 * Deterministic gradient avatar from the username. Custom avatars arrive with
 * the cosmetic marketplace (Phase 5); arbitrary image URLs are not allowed.
 */
export function UserAvatar({ username, size = 40, className }: { username: string; size?: number; className?: string }) {
  let hash = 0;
  for (const ch of username) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const h1 = hash % 360;
  const h2 = (h1 + 60) % 360;
  return (
    <div
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full font-bold text-white ring-2 ring-border", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `linear-gradient(135deg, hsl(${h1} 70% 55%), hsl(${h2} 70% 45%))`,
      }}
    >
      {username.slice(0, 1).toUpperCase()}
    </div>
  );
}
