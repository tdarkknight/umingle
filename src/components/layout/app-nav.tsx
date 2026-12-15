import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CoinAmount } from "@/components/ui/coin";
import { UserAvatar } from "@/components/ui/user-avatar";
import { logoutAction } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/server/auth/current-user";
import { DesktopNavLinks, MobileTabBar } from "./nav-links";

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
    <>
      <header className="sticky top-0 z-30 px-3 pt-3">
        <div className="glass mx-auto flex h-16 max-w-6xl items-center gap-4 rounded-2xl px-3 sm:px-4">
          <Logo href="/dashboard" />
          <div className="flex flex-1 justify-center">
            <DesktopNavLinks />
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/wallet"
              aria-label="Wallet"
              className="rounded-full border border-coin/25 bg-coin/10 px-3 py-1.5 text-sm font-semibold shadow-[0_0_20px_-6px_rgb(251_191_36_/_0.5)] transition-colors hover:border-coin/50"
            >
              <CoinAmount amount={user.coinBalance} />
            </Link>
            <Link href={`/u/${user.username}`} className="rounded-full p-0.5 transition-opacity hover:opacity-90" aria-label="Your profile">
              <UserAvatar username={user.username} size={34} avatar={avatar} frame={frame} />
            </Link>
            <Link
              href="/settings"
              className="rounded-full p-2 text-muted transition-colors hover:bg-white/[0.06] hover:text-fg"
              aria-label="Settings"
            >
              <Settings className="size-5" />
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Log out"
                className="rounded-full p-2 text-muted transition-colors hover:bg-white/[0.06] hover:text-fg"
              >
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <MobileTabBar />
    </>
  );
}
