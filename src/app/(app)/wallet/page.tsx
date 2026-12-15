import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/server/auth/current-user";
import { walletFor } from "@/server/services/gamification";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CoinAmount } from "@/components/ui/coin";
import { formatNumber } from "@/lib/utils";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Wallet" };

const LABELS: Record<string, string> = {
  CHALLENGE_REWARD: "Challenge reward",
  MISSION_REWARD: "Daily mission",
  STREAK_REWARD: "Streak bonus",
  PURCHASE: "Shop purchase",
  ADMIN_ADJUSTMENT: "Adjustment",
  REFUND: "Refund",
};

export default async function WalletPage({ searchParams }: PageProps<"/wallet">) {
  const user = await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const wallet = await walletFor(user.id, page);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Wallet</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-muted">Balance</p>
          <CoinAmount amount={user.coinBalance} className="mt-1 text-3xl" />
        </Card>
        <Card>
          <p className="text-sm text-muted">Earned today</p>
          <CoinAmount amount={wallet.earnedToday} className="mt-1 text-3xl" />
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>History</CardTitle>
            <CardDescription>Coins are virtual credits for cosmetics. They have no cash value.</CardDescription>
          </div>
        </CardHeader>
        {wallet.rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-sm text-muted">
            No transactions yet. Complete challenges in a match to earn coins.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {wallet.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{LABELS[r.transactionType] ?? r.transactionType}</p>
                  <p className="text-xs text-muted">{r.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</p>
                </div>
                <div className="text-right">
                  <p className={cn("font-semibold tabular-nums", r.amount > 0 ? "text-green-300" : "text-red-300")}>
                    {r.amount > 0 ? "+" : ""}
                    {formatNumber(r.amount)}
                  </p>
                  <p className="text-xs text-muted tabular-nums">Balance {formatNumber(r.balanceAfter)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {wallet.pages > 1 ? (
          <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
            {page > 1 ? <Link href={`/wallet?page=${page - 1}`} className="underline">Newer</Link> : <span />}
            <span className="text-muted">
              Page {page} of {wallet.pages}
            </span>
            {page < wallet.pages ? <Link href={`/wallet?page=${page + 1}`} className="underline">Older</Link> : <span />}
          </nav>
        ) : null}
      </Card>
    </div>
  );
}
