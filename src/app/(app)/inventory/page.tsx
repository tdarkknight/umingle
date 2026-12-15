import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { inventory } from "@/server/services/shop";
import { CATEGORY_LABELS, RARITY_STYLES, type CosmeticCategory } from "@/lib/cosmetics";
import { CosmeticPreview } from "@/components/shop/cosmetic-preview";
import { EquipButton } from "@/components/shop/equip-button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage() {
  const user = await requireUser();
  const items = await inventory(db as unknown as PrismaClient, user.id);
  const groups = new Map<CosmeticCategory, typeof items>();
  for (const i of items) {
    const c = i.category as CosmeticCategory;
    groups.set(c, [...(groups.get(c) ?? []), i]);
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
        <p className="mt-1 text-sm text-muted">Everything you own, forever. One item per slot (badges stack).</p>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-10 text-center text-sm text-muted">
          Nothing here yet.{" "}
          <Link href="/shop" className="text-fg underline">
            Visit the shop
          </Link>
          .
        </p>
      ) : (
        [...groups.entries()].map(([category, list]) => (
          <section key={category}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{CATEGORY_LABELS[category]}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {list.map((item) => (
                <article key={item.id} className={cn("flex flex-col rounded-card border bg-white/[0.03] p-4 backdrop-blur transition-transform duration-300 hover:-translate-y-1", RARITY_STYLES[item.rarity]!.border, item.equipped && "ring-2 ring-primary")}>
                  <CosmeticPreview slug={item.slug} category={item.category} username={user.username} />
                  <h3 className="mt-3 font-semibold">{item.name}</h3>
                  <p className="mb-3 flex-1 text-xs text-muted">{item.description}</p>
                  <EquipButton itemId={item.id} equipped={item.equipped} />
                </article>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
