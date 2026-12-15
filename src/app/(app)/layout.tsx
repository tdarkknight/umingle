import { requireUser } from "@/server/auth/current-user";
import { AppNav } from "@/components/layout/app-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-dvh">
      <AppNav user={user} />
      <main className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">{children}</main>
    </div>
  );
}
