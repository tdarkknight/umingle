import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/current-user";
import { env } from "@/server/env";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const guestMode = env().GUEST_MODE;
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-bg/70 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Button asChild size="sm">
              <Link href="/dashboard">Open dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href={guestMode ? "/start" : "/register"}>{guestMode ? "Start now" : "Join the beta"}</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 py-8 text-center text-xs text-muted">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-4 px-4">
        <span>© {new Date().getFullYear()} UMingle · 18+ only · Private beta</span>
        <Link href="/guidelines" className="hover:text-fg">
          Community guidelines
        </Link>
      </div>
    </footer>
  );
}
