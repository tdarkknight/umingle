import Link from "next/link";
import { Coins, EyeOff, Flag, Shield, Sparkles, Trophy, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/layout/site-header";
import { env } from "@/server/env";

// GUEST_MODE is read at request time, never baked in at build.
export const dynamic = "force-dynamic";

export default function LandingPage() {
  const startHref = env().GUEST_MODE ? "/start" : "/register";
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-14 md:pb-24 md:pt-20 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="animate-fade-in">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-xs text-muted backdrop-blur">
                <span className="rounded-full bg-brand-gradient px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Beta</span>
                <Sparkles className="size-3 text-violet-300" aria-hidden /> 18+ · Video chat, but make it a game
              </span>
              <h1 className="mt-6 text-5xl font-bold leading-[1.02] sm:text-6xl lg:text-7xl">
                Meet strangers.
                <br />
                <span className="text-brand-gradient">Play challenges.</span>
                <br />
                Win rewards.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
                Turn every random video chat into a fun challenge. Meet people, complete missions, collect coins, and
                customize your identity.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href={startHref}>
                    <Video aria-hidden /> Start Matching
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary">
                  <a href="#challenges">Explore Challenges</a>
                </Button>
              </div>
              <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4 text-sm">
                {[
                  ["10+", "challenges"],
                  ["2", "game modes"],
                  ["0", "recordings, ever"],
                ].map(([n, l]) => (
                  <div key={l}>
                    <dt className="sr-only">{l}</dt>
                    <dd>
                      <span className="font-display text-2xl font-bold text-fg">{n}</span>{" "}
                      <span className="text-muted">{l}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <ChatPreview />
          </div>
        </section>

        {/* Challenge marquee */}
        <section aria-label="Example challenges" className="mask-fade-x overflow-hidden border-y border-white/[0.06] bg-white/[0.015] py-4">
          <div className="flex w-max animate-marquee gap-3">
            {[...MARQUEE, ...MARQUEE].map((t, i) => (
              <span key={i} aria-hidden={i >= MARQUEE.length} className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-sm text-muted">
                {t}
              </span>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-4 py-24">
          <SectionHeading eyebrow="How it works" title="Four steps. Zero awkward silences." />
          <div className="mt-12 grid gap-4 md:grid-cols-4">
            {[
              [Video, "Match", "Get paired with a random person over live video.", "from-violet-500/25"],
              [Sparkles, "Play", "A challenge pops up. Accept it, or skip. Always your choice.", "from-sky-500/25"],
              [Coins, "Earn", "Complete it together to earn coins and XP, verified on our servers.", "from-amber-500/25"],
              [Trophy, "Show off", "Level up, climb leaderboards and unlock cosmetics.", "from-pink-500/25"],
            ].map(([Icon, title, body, tint], i) => {
              const I = Icon as typeof Video;
              return (
                <div key={title as string} className="glass group relative overflow-hidden rounded-card p-6 transition-transform duration-300 hover:-translate-y-1">
                  <div className={`absolute -right-10 -top-10 size-32 rounded-full bg-gradient-to-br ${tint as string} to-transparent blur-2xl transition-opacity group-hover:opacity-100 opacity-60`} />
                  <span className="font-display text-xs font-semibold text-muted">0{i + 1}</span>
                  <span className="mt-4 grid size-11 place-items-center rounded-xl border border-white/10 bg-white/[0.06]">
                    <I className="size-5 text-accent-bright" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{title as string}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{body as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Challenge modes */}
        <section id="challenges" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-24">
          <SectionHeading eyebrow="Game modes" title="Two ways to play" />
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <ModeCard
              icon={<Users className="size-5" aria-hidden />}
              tone="sky"
              title="Shared challenges"
              body="You both get the same challenge and play together."
              examples={["Don't Laugh: hold a straight face for 30 seconds", "Copy Me: mirror each other's expressions", "Guess the Word: describe it without saying it"]}
            />
            <ModeCard
              icon={<EyeOff className="size-5" aria-hidden />}
              tone="violet"
              title="Secret challenges"
              body="Only you see it. Pull it off naturally during the conversation."
              examples={["Make the other person laugh", "Get them to say a specific word", "Get them to tell you a joke"]}
            />
          </div>
        </section>

        {/* Safety */}
        <section className="mx-auto max-w-6xl px-4 pb-24">
          <div className="glass relative overflow-hidden rounded-[1.75rem] p-8 md:p-12">
            <div className="absolute -left-20 -top-20 size-64 rounded-full bg-emerald-500/15 blur-3xl" />
            <div className="relative flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl border border-success/30 bg-success/10">
                <Shield className="size-5 text-success" aria-hidden />
              </span>
              <h2 className="text-2xl font-bold sm:text-3xl">Safety comes first</h2>
            </div>
            <ul className="relative mt-8 grid gap-6 text-sm text-muted md:grid-cols-3">
              <li>
                <strong className="mb-1 block text-base text-fg">Adults only, invite-only</strong>
                UMingle is 18+ and currently open to invited testers only.
              </li>
              <li>
                <strong className="mb-1 flex items-center gap-1.5 text-base text-fg">
                  <Flag className="size-4" aria-hidden />
                  Report and block in one tap
                </strong>
                Reports end the match instantly and go to human moderators.
              </li>
              <li>
                <strong className="mb-1 block text-base text-fg">No recordings, no contact details</strong>
                We don&apos;t record video, and your email and birthday are never shown.
              </li>
            </ul>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-24">
          <div className="ring-gradient relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-violet-600/25 via-indigo-600/15 to-sky-500/20 px-6 py-14 text-center">
            <h2 className="text-3xl font-bold sm:text-4xl">Your next match is one tap away.</h2>
            <p className="mx-auto mt-3 max-w-md text-muted">No profile to fill in. Turn on your camera and say hi.</p>
            <Button asChild size="lg" className="mt-8">
              <Link href={startHref}>
                <Video aria-hidden /> Start Matching
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

const MARQUEE = [
  "😐 Don't Laugh",
  "🪞 Copy Me",
  "🎭 Emoji Charades",
  "🤫 Secret: make them laugh",
  "🗣️ Guess the Word",
  "😂 Tell a joke",
  "🎯 Say the magic word",
  "🔥 7-day streak",
  "👑 Legendary frames",
];

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-bright">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h2>
    </div>
  );
}

function ModeCard({
  icon,
  title,
  body,
  examples,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  examples: string[];
  tone: "sky" | "violet";
}) {
  const glow = tone === "sky" ? "bg-sky-500/20" : "bg-violet-500/25";
  const chip = tone === "sky" ? "border-sky-400/30 bg-sky-400/10 text-sky-300" : "border-violet-400/30 bg-violet-400/10 text-violet-300";
  return (
    <div className="glass relative overflow-hidden rounded-card p-7">
      <div className={`absolute -right-16 -top-16 size-48 rounded-full ${glow} blur-3xl`} />
      <div className="relative flex items-center gap-3">
        <span className={`grid size-10 place-items-center rounded-xl border ${chip}`}>{icon}</span>
        <h3 className="text-xl font-semibold">{title}</h3>
      </div>
      <p className="relative mt-3 text-sm text-muted">{body}</p>
      <ul className="relative mt-5 space-y-2">
        {examples.map((e) => (
          <li key={e} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-sm">
            <span className="size-1.5 shrink-0 rounded-full bg-brand-gradient" />
            {e}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Static illustration of the chat screen (not live video). */
function ChatPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md animate-fade-in [animation-delay:150ms]">
      <div className="absolute -inset-10 rounded-[3rem] bg-brand-gradient opacity-25 blur-3xl" />
      <div className="ring-gradient relative animate-float overflow-hidden rounded-[2rem] bg-surface shadow-2xl">
        <div className="relative aspect-[4/5] bg-[radial-gradient(circle_at_50%_35%,#4c2a8a_0%,#1a1638_45%,#0b1530_100%)]">
          <div className="absolute inset-x-0 top-[22%] grid place-items-center">
            <div className="relative">
              <div className="size-32 rounded-full bg-gradient-to-br from-violet-300/60 to-sky-400/50" />
              <div className="mx-auto -mt-2 h-24 w-48 rounded-t-[5rem] bg-gradient-to-b from-violet-400/40 to-transparent" />
            </div>
          </div>
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/40 py-1 pl-1 pr-3 text-xs backdrop-blur-md">
            <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-pink-400 to-orange-300 text-[10px] font-bold text-black">M</span>
            <span className="font-semibold">mira</span>
            <span className="rounded-full bg-violet-500/30 px-1.5 text-[10px] text-violet-200">Lv 7</span>
          </div>
          <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs backdrop-blur-md">
            <span className="size-2 animate-pulse rounded-full bg-success" /> Live · 1:24
          </div>
          <div className="absolute bottom-28 right-4 h-32 w-24 overflow-hidden rounded-2xl border border-white/15 bg-[radial-gradient(circle_at_50%_40%,#2b4a8a,#14203d)] shadow-xl">
            <div className="mx-auto mt-6 size-10 rounded-full bg-sky-300/40" />
          </div>
          <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/10 bg-black/50 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between text-[11px]">
              <span className="rounded-full bg-sky-400/15 px-2 py-0.5 font-semibold uppercase tracking-wider text-sky-300">Shared · Easy</span>
              <span className="font-mono tabular-nums text-muted">0:24</span>
            </div>
            <p className="mt-2 font-display text-lg font-semibold">😐 Don&apos;t Laugh</p>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-3/5 rounded-full bg-brand-gradient" />
            </div>
            <div className="mt-3 flex gap-2">
              <span className="flex-1 rounded-full bg-brand-gradient py-2 text-center text-xs font-semibold">Accept · +20 🪙</span>
              <span className="flex-1 rounded-full bg-white/10 py-2 text-center text-xs">Skip</span>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -left-8 top-24 rounded-2xl border border-white/10 bg-surface/85 shadow-xl backdrop-blur-xl hidden animate-float rounded-2xl px-3 py-2 text-xs [animation-delay:-2s] sm:block">
        <span className="font-semibold text-coin">+20 coins</span>
        <span className="block text-muted">Challenge complete</span>
      </div>
      <div className="absolute -right-8 bottom-44 rounded-2xl border border-white/10 bg-surface/85 shadow-xl backdrop-blur-xl hidden animate-float rounded-2xl px-3 py-2 text-xs [animation-delay:-4s] sm:block">
        <span className="font-semibold text-violet-300">Level up! ⚡</span>
        <span className="block text-muted">You reached Lv 8</span>
      </div>
    </div>
  );
}
