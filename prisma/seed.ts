/**
 * Seed data: starter challenges, cosmetics, achievements and beta invite codes.
 * Idempotent: safe to run repeatedly (upserts by slug / code).
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { ChallengeType, Difficulty, CosmeticCategory, Rarity } from "../src/generated/prisma/enums";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

type ChallengeSeed = {
  slug: string;
  title: string;
  description: string;
  challengeType: ChallengeType;
  difficulty: Difficulty;
  rewardCoins: number;
  rewardXp: number;
  durationSeconds: number;
};

/*
 * Safety review of the challenge list:
 * - Everything is optional and declinable; nothing physical beyond small, seated movements.
 * - No dares, stunts, undressing, body-focused or appearance-rating tasks.
 * - Secret challenges only target harmless outcomes (laugh, say a word, tell a joke).
 *   Nothing asks for personal info, contact details, money, or moving off-platform.
 */
const challenges: ChallengeSeed[] = [
  // Shared
  { slug: "dont-laugh", title: "Don't Laugh", description: "Look at each other without laughing for 30 seconds.", challengeType: "SHARED", difficulty: "EASY", rewardCoins: 15, rewardXp: 20, durationSeconds: 30 },
  { slug: "copy-me", title: "Copy Me", description: "Take turns copying each other's facial expression. Three rounds each.", challengeType: "SHARED", difficulty: "EASY", rewardCoins: 20, rewardXp: 25, durationSeconds: 60 },
  { slug: "guess-the-word", title: "Guess the Word", description: "One of you describes the word on screen without saying it. Switch after each guess.", challengeType: "SHARED", difficulty: "MEDIUM", rewardCoins: 35, rewardXp: 45, durationSeconds: 90 },
  { slug: "quick-quiz", title: "Quick Quiz", description: "Answer five silly would-you-rather questions together. Match answers to score.", challengeType: "SHARED", difficulty: "EASY", rewardCoins: 15, rewardXp: 20, durationSeconds: 75 },
  { slug: "seated-dance", title: "Seated Dance-Off", description: "Do your best dance move from your seat. Totally optional, keep it comfy.", challengeType: "SHARED", difficulty: "MEDIUM", rewardCoins: 30, rewardXp: 40, durationSeconds: 30 },
  { slug: "two-truths", title: "Two Truths and a Lie", description: "Each share two harmless truths and one lie (no personal details). Guess the lie.", challengeType: "SHARED", difficulty: "MEDIUM", rewardCoins: 40, rewardXp: 50, durationSeconds: 120 },
  { slug: "story-chain", title: "Story Chain", description: "Build a story together, one sentence each, for 10 sentences.", challengeType: "SHARED", difficulty: "HARD", rewardCoins: 60, rewardXp: 80, durationSeconds: 150 },
  { slug: "emoji-charades", title: "Emoji Charades", description: "Act out the emoji shown on screen using only your face. Partner guesses.", challengeType: "SHARED", difficulty: "EASY", rewardCoins: 20, rewardXp: 25, durationSeconds: 60 },
  // Secret
  { slug: "secret-make-laugh", title: "Make Them Laugh", description: "Get the other person to laugh before time runs out. Jokes, not pranks.", challengeType: "SECRET", difficulty: "EASY", rewardCoins: 20, rewardXp: 25, durationSeconds: 90 },
  { slug: "secret-say-word", title: "Say the Word", description: "Get the other person to say the word shown on your screen, naturally.", challengeType: "SECRET", difficulty: "MEDIUM", rewardCoins: 45, rewardXp: 55, durationSeconds: 120 },
  { slug: "secret-tell-joke", title: "Joke Request", description: "Get the other person to tell you a joke without directly asking for one.", challengeType: "SECRET", difficulty: "MEDIUM", rewardCoins: 40, rewardXp: 50, durationSeconds: 120 },
  { slug: "secret-funny-face", title: "Funny Face", description: "Get the other person to make a funny face, for example by starting a face-off.", challengeType: "SECRET", difficulty: "HARD", rewardCoins: 65, rewardXp: 85, durationSeconds: 120 },
];

type CosmeticSeed = { slug: string; name: string; description: string; category: CosmeticCategory; rarity: Rarity; price: number; isActive?: boolean };

const cosmetics: CosmeticSeed[] = [
  { slug: "frame-neon-violet", name: "Neon Violet Frame", description: "A soft violet glow around your avatar.", category: "PROFILE_FRAME", rarity: "COMMON", price: 100 },
  { slug: "frame-electric", name: "Electric Frame", description: "Crackling blue energy.", category: "PROFILE_FRAME", rarity: "RARE", price: 300 },
  { slug: "frame-aurora", name: "Aurora Frame", description: "Shifting northern lights.", category: "PROFILE_FRAME", rarity: "EPIC", price: 750 },
  { slug: "frame-crown", name: "Royal Crown Frame", description: "For legends only.", category: "PROFILE_FRAME", rarity: "LEGENDARY", price: 2000 },
  { slug: "avatar-fox", name: "Pixel Fox", description: "A clever pixel-art fox avatar.", category: "AVATAR", rarity: "COMMON", price: 120 },
  { slug: "avatar-astronaut", name: "Astronaut", description: "Floating through the matchmaking galaxy.", category: "AVATAR", rarity: "RARE", price: 350 },
  { slug: "name-rainbow", name: "Rainbow Name", description: "Your username cycles through colors.", category: "USERNAME_EFFECT", rarity: "EPIC", price: 900 },
  { slug: "name-gold", name: "Golden Name", description: "Solid gold lettering.", category: "USERNAME_EFFECT", rarity: "RARE", price: 400 },
  { slug: "bg-synthwave", name: "Synthwave Background", description: "Retro grid behind your video.", category: "CHAT_BACKGROUND", rarity: "RARE", price: 300 },
  { slug: "bg-starfield", name: "Starfield Background", description: "Drifting stars behind your video.", category: "CHAT_BACKGROUND", rarity: "COMMON", price: 150 },
  { slug: "theme-midnight", name: "Midnight Theme", description: "Deep blue profile theme.", category: "PROFILE_THEME", rarity: "COMMON", price: 100 },
  { slug: "badge-early-tester", name: "Early Tester", description: "You were here during the private beta.", category: "BADGE", rarity: "EPIC", price: 0, isActive: false /* granted, not sold */ },
  { slug: "fx-confetti", name: "Confetti Burst", description: "Confetti when you complete a challenge.", category: "ANIMATED_EFFECT", rarity: "LEGENDARY", price: 1800 },
];

const achievements = [
  { slug: "first-match", name: "First Hello", description: "Completed your first match." },
  { slug: "first-challenge", name: "Challenger", description: "Completed your first challenge." },
  { slug: "ten-challenges", name: "On a Roll", description: "Completed 10 challenges." },
  { slug: "streak-7", name: "Week Warrior", description: "Played 7 days in a row." },
  { slug: "secret-agent", name: "Secret Agent", description: "Completed 5 secret challenges." },
];

async function main() {
  for (const c of challenges) {
    await db.challenge.upsert({ where: { slug: c.slug }, update: c, create: c });
  }
  for (const c of cosmetics) {
    const data = { ...c, assetUrl: `/cosmetics/${c.slug}.svg` };
    await db.cosmeticItem.upsert({ where: { slug: c.slug }, update: data, create: data });
  }
  for (const a of achievements) {
    const data = { ...a, iconUrl: `/achievements/${a.slug}.svg` };
    await db.achievement.upsert({ where: { slug: a.slug }, update: data, create: data });
  }

  // Beta invites for local development. Create real ones with `npm run invite:create`.
  // Never seeded in production: a well-known code would open the beta to anyone.
  console.log(`Seeded ${challenges.length} challenges, ${cosmetics.length} cosmetics, ${achievements.length} achievements.`);
  if (process.env.NODE_ENV !== "production") {
    const devInvites = ["UM-BETA-TEST", "UM-DEV-0001"];
    for (const code of devInvites) {
      await db.inviteCode.upsert({ where: { code }, update: {}, create: { code, maxUses: 25 } });
    }
    console.log(`Dev invite codes: ${devInvites.join(", ")}`);
  }

  // Optional first invite for a deployment, chosen by the operator (e.g. in the Render dashboard).
  const bootstrap = process.env.BOOTSTRAP_INVITE_CODE?.trim().toUpperCase();
  if (bootstrap) {
    if (bootstrap.length < 8) throw new Error("BOOTSTRAP_INVITE_CODE must be at least 8 characters");
    await db.inviteCode.upsert({ where: { code: bootstrap }, update: {}, create: { code: bootstrap, maxUses: 50 } });
    console.log("Bootstrap invite code is ready (50 uses).");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
