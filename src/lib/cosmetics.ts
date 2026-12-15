/**
 * How each cosmetic looks. Cosmetics are rendered with CSS (no image files),
 * keyed by the item's slug. The DB holds price/rarity/ownership; this file
 * holds presentation only, so the client can render it safely.
 */
export type CosmeticCategory =
  | "PROFILE_FRAME"
  | "AVATAR"
  | "USERNAME_EFFECT"
  | "CHAT_BACKGROUND"
  | "PROFILE_THEME"
  | "BADGE"
  | "ANIMATED_EFFECT";

export type Equipped = {
  frame?: string;
  avatar?: string;
  nameEffect?: string;
  chatBackground?: string;
  theme?: string;
  effect?: string;
  badges: string[];
};

export const EMPTY_EQUIPPED: Equipped = { badges: [] };

export const CATEGORY_LABELS: Record<CosmeticCategory, string> = {
  PROFILE_FRAME: "Frames",
  AVATAR: "Avatars",
  USERNAME_EFFECT: "Name effects",
  CHAT_BACKGROUND: "Chat backgrounds",
  PROFILE_THEME: "Profile themes",
  BADGE: "Badges",
  ANIMATED_EFFECT: "Effects",
};

/** Which slot a category fills in `Equipped`. Badges can stack; everything else is one at a time. */
export const CATEGORY_SLOT: Record<CosmeticCategory, keyof Equipped> = {
  PROFILE_FRAME: "frame",
  AVATAR: "avatar",
  USERNAME_EFFECT: "nameEffect",
  CHAT_BACKGROUND: "chatBackground",
  PROFILE_THEME: "theme",
  BADGE: "badges",
  ANIMATED_EFFECT: "effect",
};

export const AVATARS: Record<string, { emoji: string; background: string }> = {
  "avatar-fox": { emoji: "🦊", background: "linear-gradient(135deg,#fb923c,#c2410c)" },
  "avatar-astronaut": { emoji: "🧑‍🚀", background: "linear-gradient(135deg,#1e3a8a,#0f172a)" },
};

/** CSS class names defined in globals.css (.cos-frame-*, .cos-name-*, .cos-bg-*, .cos-theme-*). */
export const FRAMES: Record<string, string> = {
  "frame-neon-violet": "cos-frame-neon",
  "frame-electric": "cos-frame-electric",
  "frame-aurora": "cos-frame-aurora",
  "frame-crown": "cos-frame-crown",
};

export const NAME_EFFECTS: Record<string, string> = {
  "name-rainbow": "cos-name-rainbow",
  "name-gold": "cos-name-gold",
};

export const CHAT_BACKGROUNDS: Record<string, string> = {
  "bg-synthwave": "cos-bg-synthwave",
  "bg-starfield": "cos-bg-starfield",
};

export const THEMES: Record<string, string> = {
  "theme-midnight": "cos-theme-midnight",
};

export const BADGES: Record<string, string> = {
  "badge-early-tester": "🧪 Early Tester",
};

export const RARITY_STYLES: Record<string, { label: string; text: string; border: string }> = {
  COMMON: { label: "Common", text: "text-gray-300", border: "border-gray-500/40" },
  RARE: { label: "Rare", text: "text-sky-300", border: "border-sky-500/50" },
  EPIC: { label: "Epic", text: "text-violet-300", border: "border-violet-500/60" },
  LEGENDARY: { label: "Legendary", text: "text-amber-300", border: "border-amber-400/70" },
};
