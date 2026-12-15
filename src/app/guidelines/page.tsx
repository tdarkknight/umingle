import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/layout/site-header";

export const metadata: Metadata = { title: "Community guidelines" };

const rules = [
  ["18+ only", "You must be at least 18. Accounts we believe belong to minors are removed immediately."],
  ["Keep your clothes on", "No nudity, sexual content or sexual requests. Ever. This is the fastest way to a permanent ban."],
  ["Be kind", "No harassment, hate, threats, bullying or pressuring anyone to do anything they don't want to."],
  ["Challenges are optional", "Every challenge can be declined. Never push someone into a challenge, and never do anything unsafe for a reward."],
  ["Secret challenges are playful, not manipulative", "Make someone laugh, not uncomfortable. No tricks to get personal info, money, or anything off-platform."],
  ["Protect privacy", "Don't share or ask for addresses, phone numbers, social handles or other contact details. Don't record or screenshot people."],
  ["No spam or scams", "No advertising, links, selling, or asking for money or gifts."],
  ["No cheating", "Farming coins with alt accounts, bots or arranged matches gets rewards removed and accounts banned."],
] as const;

export default function GuidelinesPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <h1 className="text-3xl font-bold tracking-tight">Community guidelines</h1>
        <p className="mt-3 text-muted">
          UMingle connects you with strangers over live video. These rules keep it fun and safe. Breaking them can get you
          suspended or banned.
        </p>
        <ol className="mt-8 space-y-4">
          {rules.map(([title, body], i) => (
            <li key={title} className="flex gap-4 rounded-card border border-white/[0.08] bg-white/[0.03] backdrop-blur p-5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-violet-300">{i + 1}</span>
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm text-muted">
          See something wrong during a match? Use the <strong className="text-fg">Report</strong> button. It ends the match
          immediately and sends it to our moderators. You can also block anyone so you never match again.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
