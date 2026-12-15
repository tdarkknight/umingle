import { Sparkles } from "lucide-react";
import { AVATARS, BADGES, CHAT_BACKGROUNDS, FRAMES, NAME_EFFECTS, THEMES } from "@/lib/cosmetics";
import { UserAvatar, Username } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

/** Live CSS preview of a cosmetic, used in the shop and inventory. */
export function CosmeticPreview({ slug, category, username }: { slug: string; category: string; username: string }) {
  const box = "grid h-28 place-items-center rounded-xl border border-white/[0.08]";
  switch (category) {
    case "PROFILE_FRAME":
      return <div className={cn(box, "bg-white/[0.04]")}>{FRAMES[slug] ? <UserAvatar username={username} size={56} frame={slug} /> : null}</div>;
    case "AVATAR":
      return <div className={cn(box, "bg-white/[0.04]")}>{AVATARS[slug] ? <UserAvatar username={username} size={56} avatar={slug} /> : null}</div>;
    case "USERNAME_EFFECT":
      return (
        <div className={cn(box, "bg-white/[0.04]")}>
          <Username name={username} effect={NAME_EFFECTS[slug] ? slug : null} className="text-2xl font-extrabold" />
        </div>
      );
    case "CHAT_BACKGROUND":
      return <div className={cn(box, CHAT_BACKGROUNDS[slug])} />;
    case "PROFILE_THEME":
      return (
        <div className={cn(box, THEMES[slug])}>
          <span className="text-sm text-muted">Profile theme</span>
        </div>
      );
    case "BADGE":
      return <div className={cn(box, "bg-white/[0.04] text-sm font-semibold")}>{BADGES[slug] ?? slug}</div>;
    case "ANIMATED_EFFECT":
      return (
        <div className={cn(box, "relative overflow-hidden bg-white/[0.04]")}>
          <Sparkles className="size-8 text-coin" aria-hidden />
          <span className="absolute bottom-2 text-xs text-muted">Plays when you complete a challenge</span>
        </div>
      );
    default:
      return <div className={box} />;
  }
}
