import { requireUser } from "@/server/auth/current-user";
import { AppNav } from "@/components/layout/app-nav";
import { getEquipped } from "@/server/services/my-cosmetics";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const equipped = await getEquipped(user.id);
  return (
    <div className="min-h-dvh">
      <AppNav user={user} avatar={equipped.avatar ?? null} frame={equipped.frame ?? null} />
      <main className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">{children}</main>
    </div>
  );
}
