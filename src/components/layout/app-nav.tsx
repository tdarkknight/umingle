import Link from "next/link";
import {
  LayoutDashboard,
  Settings,
  Swords,
  ShoppingBag,
  Trophy,
  Video,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CoinAmount } from "@/components/ui/coin";
import { UserAvatar } from "@/components/ui/user-avatar";
import { logoutAction } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/server/auth/current-user";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Match", icon: Video },
  { href: "/missions", label: "Missions", icon: Swords },
  { href: "/shop", label: "Shop", icon: ShoppingBag },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
] as const;

export function AppNav({
  user,
  avatar,
  frame,
}: {
  user: CurrentUser;
  avatar: string | null;
  frame: string | null;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Logo href="/dashboard" />
        <nav
          aria-label="Main"
          className="ml-4 hidden items-center gap-1 md:flex"
        >
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg"
            >
              <l.icon className="size-4" aria-hidden />
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <Link
            href="/wallet"
            aria-label="Wallet"
            className="rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-coin/50"
          >
            <CoinAmount amount={user.coinBalance} />
          </Link>
          <Link
            href={`/u/${user.username}`}
            className="flex items-center gap-2 rounded-full hover:opacity-90"
            aria-label="Your profile"
          >
            <UserAvatar
              username={user.username}
              size={34}
              avatar={avatar}
              frame={frame}
            />
          </Link>
          <Link
            href="/settings"
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
            aria-label="Settings"
          >
            <Settings className="size-5" />
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-lg px-2 py-2 text-sm text-muted hover:text-fg"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
      <nav
        aria-label="Main mobile"
        className="flex gap-1 overflow-x-auto border-t border-border px-2 py-1.5 md:hidden"
      >
        {links.map((l) => (
          <Link
            key={l.label}
            href={l.href}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <l.icon className="size-4" aria-hidden />
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
