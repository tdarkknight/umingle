/**
 * Extra per-player text for challenges that need it (a word to describe, an
 * emoji to act...). Word lists are deliberately harmless.
 */
const WORDS = [
  "pineapple", "rainbow", "penguin", "volcano", "spaceship", "pancake", "umbrella", "dinosaur",
  "guitar", "snowman", "lighthouse", "kangaroo", "popcorn", "pyramid", "submarine", "waterfall",
];
const SECRET_WORDS = ["banana", "awesome", "Tuesday", "pizza", "adventure", "seriously", "coffee", "weekend", "music", "holiday"];
const EMOJIS = ["😱 shocked", "🤔 thinking hard", "😴 falling asleep", "🤢 tasted something gross", "😍 in love", "🤯 mind blown", "😎 too cool", "🥶 freezing"];
const WOULD_YOU_RATHER = [
  "Would you rather be able to fly or be invisible?",
  "Would you rather live without music or without movies?",
  "Would you rather always be 10 minutes late or 20 minutes early?",
  "Would you rather explore space or the deep ocean?",
  "Would you rather have a rewind button or a pause button for life?",
];

export type PlayerPrompts = {
  /** Text shown to everyone who sees the challenge. */
  shared?: string;
  /** Text shown only to a specific player. */
  byUser?: Record<string, string>;
  /** What the partner is told when verifying a secret mission. */
  reveal?: string;
};

const pick = <T,>(list: readonly T[], rand: () => number) => list[Math.floor(rand() * list.length)]!;

export function promptsFor(
  slug: string,
  users: readonly [string, string],
  assigneeId: string | null,
  rand: () => number = Math.random,
): PlayerPrompts {
  switch (slug) {
    case "guess-the-word": {
      const describer = users[Math.floor(rand() * 2)]!;
      const guesser = describer === users[0] ? users[1] : users[0];
      return {
        byUser: {
          [describer]: `You describe: “${pick(WORDS, rand)}”. Don't say the word!`,
          [guesser]: "Your partner is describing a word. Guess it!",
        },
      };
    }
    case "emoji-charades": {
      const actor = users[Math.floor(rand() * 2)]!;
      const guesser = actor === users[0] ? users[1] : users[0];
      return { byUser: { [actor]: `Act out: ${pick(EMOJIS, rand)}`, [guesser]: "Your partner is acting out an emoji. Guess it!" } };
    }
    case "quick-quiz":
      return { shared: [0, 1, 2].map(() => pick(WOULD_YOU_RATHER, rand)).filter((v, i, a) => a.indexOf(v) === i).join("\n") };
    case "secret-say-word": {
      const word = pick(SECRET_WORDS, rand);
      return assigneeId
        ? { byUser: { [assigneeId]: `The word is “${word}”.` }, reveal: `get you to say “${word}”` }
        : {};
    }
    case "secret-make-laugh":
      return { reveal: "make you laugh" };
    case "secret-tell-joke":
      return { reveal: "get you to tell a joke without asking for one" };
    case "secret-funny-face":
      return { reveal: "get you to make a funny face" };
    default:
      return {};
  }
}
