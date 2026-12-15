import { cn } from "@/lib/utils";
import { AVATARS, FRAMES, NAME_EFFECTS } from "@/lib/cosmetics";

/**
 * Avatar: an equipped cosmetic avatar, or a deterministic gradient with the
 * user's initial. Arbitrary image URLs are not allowed. An equipped frame is
 * drawn around it.
 */
export function UserAvatar({
  username,
  size = 40,
  className,
  avatar,
  frame,
}: {
  username: string;
  size?: number;
  className?: string;
  avatar?: string | null;
  frame?: string | null;
}) {
  let hash = 0;
  for (const ch of username) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const h1 = hash % 360;
  const h2 = (h1 + 60) % 360;
  const cosmetic = avatar ? AVATARS[avatar] : undefined;
  const frameClass = frame ? FRAMES[frame] : undefined;

  const face = (
    <div
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full font-bold text-white", !frameClass && "ring-2 ring-border", !frameClass && className)}
      style={{
        width: size,
        height: size,
        fontSize: cosmetic ? size * 0.55 : size * 0.4,
        background: cosmetic?.background ?? `linear-gradient(135deg, hsl(${h1} 70% 55%), hsl(${h2} 70% 45%))`,
      }}
    >
      {cosmetic ? cosmetic.emoji : username.slice(0, 1).toUpperCase()}
    </div>
  );
  if (!frameClass) return face;
  return <span className={cn("inline-grid shrink-0 place-items-center rounded-full", frameClass, className)} style={{ fontSize: size }}>{face}</span>;
}

export function Username({ name, effect, className }: { name: string; effect?: string | null; className?: string }) {
  return <span className={cn(effect ? NAME_EFFECTS[effect] : undefined, className)}>{name}</span>;
}
