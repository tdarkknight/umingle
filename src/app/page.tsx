import Link from "next/link";
import { Coins, EyeOff, Flag, Shield, Sparkles, Trophy, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
        <section className="bg-glow">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:py-24 lg:grid-cols-2">
            <div className="animate-fade-in">
              <Badge variant="primary" className="mb-5">
                <Sparkles className="size-3" aria-hidden /> Private beta · 18+
              </Badge>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                Meet Random People. <span className="text-brand-gradient">Complete Challenges.</span> Earn Rewards.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted">
                Turn every random video chat into a fun challenge. Meet people, complete missions, collect coins, and
                customize your identity.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href={startHref}>
                    <Video aria-hidden /> Start Matching
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary">
                  <a href="#challenges">Explore Challenges</a>
                </Button>
              </div>
            </div>
            <ChatPreview />
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">How it works</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-4">
            {[
              [Video, "Match", "Get paired with a random person over live video."],
              [Sparkles, "Play", "A challenge pops up. Accept it, or skip. Always your choice."],
              [Coins, "Earn", "Complete it together to earn coins and XP, verified on our servers."],
              [Trophy, "Show off", "Level up, climb leaderboards and unlock cosmetics."],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Video;
              return (
                <div key={title as string} className="rounded-card border border-border bg-surface p-5">
                  <I className="size-6 text-accent-bright" aria-hidden />
                  <h3 className="mt-3 font-semibold">{title as string}</h3>
                  <p className="mt-1 text-sm text-muted">{body as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Challenge modes */}
        <section id="challenges" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">Two ways to play</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <ModeCard
              icon={<Users className="size-5" aria-hidden />}
              title="Shared challenges"
              body="You both get the same challenge and play together."
              examples={["Don't Laugh: hold a straight face for 30 seconds", "Copy Me: mirror each other's expressions", "Guess the Word: describe it without saying it"]}
            />
            <ModeCard
              icon={<EyeOff className="size-5" aria-hidden />}
              title="Secret challenges"
              body="Only you see it. Pull it off naturally during the conversation."
              examples={["Make the other person laugh", "Get them to say a specific word", "Get them to tell you a joke"]}
            />
          </div>
        </section>

        {/* Safety */}
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <div className="rounded-card border border-border bg-surface p-8 md:p-10">
            <div className="flex items-center gap-3">
              <Shield className="size-6 text-success" aria-hidden />
              <h2 className="text-2xl font-bold tracking-tight">Safety comes first</h2>
            </div>
            <ul className="mt-6 grid gap-4 text-sm text-muted md:grid-cols-3">
              <li>
                <strong className="block text-fg">Adults only, invite-only</strong>
                UMingle is 18+ and currently open to invited testers only.
              </li>
              <li>
                <strong className="block text-fg">
                  <Flag className="mr-1 inline size-4" aria-hidden />
                  Report and block in one tap
                </strong>
                Reports end the match instantly and go to human moderators.
              </li>
              <li>
                <strong className="block text-fg">No recordings, no contact details</strong>
                We don&apos;t record video, and your email and birthday are never shown.
              </li>
            </ul>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function ModeCard({ icon, title, body, examples }: { icon: React.ReactNode; title: string; body: string; examples: string[] }) {
  return (
    <div className="rounded-card border border-border bg-surface p-6">
      <div className="flex items-center gap-2 text-violet-300">
        {icon}
        <h3 className="text-lg font-semibold text-fg">{title}</h3>
      </div>
      <p className="mt-2 text-sm text-muted">{body}</p>
      <ul className="mt-4 space-y-2">
        {examples.map((e) => (
          <li key={e} className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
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
    <div aria-hidden className="relative mx-auto w-full max-w-md animate-fade-in">
      <div className="absolute -inset-6 rounded-[2rem] bg-brand-gradient opacity-20 blur-3xl" />
      <div className="relative overflow-hidden rounded-[1.5rem] border border-border bg-surface shadow-2xl">
        <div className="relative aspect-[4/5] bg-gradient-to-br from-[#2a1f4d] via-[#151a33] to-[#0f2240]">
          <div className="absolute inset-0 grid place-items-center">
            <div className="size-28 rounded-full bg-gradient-to-br from-violet-400/50 to-sky-400/40 blur-[1px]" />
          </div>
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs">
            <span className="size-2 rounded-full bg-success" /> Connected
          </div>
          <div className="absolute right-3 top-3 rounded-full bg-black/40 px-2.5 py-1 text-xs font-semibold text-coin">● 240</div>
          <div className="absolute bottom-24 right-3 h-28 w-20 rounded-xl border border-white/10 bg-gradient-to-br from-[#3b2a6b] to-[#1d3b6b]" />
          <div className="absolute inset-x-3 bottom-3 rounded-xl border border-primary/40 bg-black/60 p-3 backdrop-blur">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-violet-300">SHARED · EASY</span>
              <span className="tabular-nums text-muted">0:24</span>
            </div>
            <p className="mt-1 font-semibold">Don&apos;t Laugh</p>
            <div className="mt-2 flex gap-2">
              <span className="flex-1 rounded-lg bg-brand-gradient py-1.5 text-center text-xs font-semibold">Accept · +20</span>
              <span className="flex-1 rounded-lg bg-surface-2 py-1.5 text-center text-xs">Decline</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
