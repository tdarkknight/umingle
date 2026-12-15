"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ShoppingBag, Swords, Trophy, Video } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/chat", label: "Match", icon: Video },
  { href: "/missions", label: "Missions", icon: Swords },
  { href: "/shop", label: "Shop", icon: ShoppingBag },
  { href: "/leaderboard", label: "Ranks", icon: Trophy },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop pill navigation with an active indicator. */
export function DesktopNavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 md:flex">
      {links.map((l) => {
        const active = isActive(pathname, l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
              active
                ? "bg-white/[0.1] text-fg shadow-[inset_0_1px_0_rgb(255_255_255_/_0.08)]"
                : "text-muted hover:bg-white/[0.05] hover:text-fg",
            )}
          >
            <l.icon className={cn("size-4", active && "text-accent-bright")} aria-hidden />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile bottom tab bar, app-style. The Match tab is a raised center button. */
export function MobileTabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main mobile"
      className="glass fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-3xl px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {links.map((l) => {
        const active = isActive(pathname, l.href);
        if (l.href === "/chat") {
          return (
            <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} aria-label={l.label} className="-mt-7">
              <span className="grid size-14 place-items-center rounded-2xl bg-brand-gradient text-white shadow-[0_10px_30px_-6px_rgb(139_92_246_/_0.8)] ring-4 ring-bg">
                <l.icon className="size-6" aria-hidden />
              </span>
            </Link>
          );
        }
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex w-14 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium", active ? "text-fg" : "text-muted")}
          >
            <l.icon className={cn("size-5", active && "text-accent-bright")} aria-hidden />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
