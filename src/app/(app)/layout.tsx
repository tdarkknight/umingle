import { requireUser } from "@/server/auth/current-user";
import { AppNav } from "@/components/layout/app-nav";
import { getEquipped } from "@/server/services/my-cosmetics";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const equipped = await getEquipped(user.id);
  return (
    <div className="min-h-dvh">
      <AppNav user={user} avatar={equipped.avatar ?? null} frame={equipped.frame ?? null} />
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 animate-fade-in md:pb-12 md:pt-8">{children}</main>
    </div>
  );
}
