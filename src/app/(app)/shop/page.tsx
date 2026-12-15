import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { shopCatalog } from "@/server/services/shop";
import { CATEGORY_LABELS, RARITY_STYLES, type CosmeticCategory } from "@/lib/cosmetics";
import { CosmeticPreview } from "@/components/shop/cosmetic-preview";
import { BuyButton } from "@/components/shop/buy-button";
import { EquipButton } from "@/components/shop/equip-button";
import { CoinAmount } from "@/components/ui/coin";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shop" };

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const user = await requireUser();
  const sp = await searchParams;
  const items = await shopCatalog(db as unknown as PrismaClient, user.id);
  const categories = [...new Set(items.map((i) => i.category))] as CosmeticCategory[];
  const active = typeof sp.category === "string" && categories.includes(sp.category as CosmeticCategory) ? (sp.category as CosmeticCategory) : null;
  const shown = active ? items.filter((i) => i.category === active) : items;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ShoppingBag className="size-6 text-violet-300" aria-hidden /> Shop
          </h1>
          <p className="mt-1 text-sm text-muted">Cosmetics only. They change how you look, never how you play.</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted">Your balance</span>
          <CoinAmount amount={user.coinBalance} className="text-lg" />
          <Link href="/inventory" className="rounded-lg border border-white/[0.08] px-3 py-1.5 hover:bg-white/[0.05]">
            Inventory
          </Link>
        </div>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Categories">
        <Link href="/shop" className={cn("rounded-full border px-3 py-1 text-sm", !active ? "border-primary bg-primary/15" : "border-white/[0.08] text-muted hover:text-fg")}>
          All
        </Link>
        {categories.map((c) => (
          <Link key={c} href={`/shop?category=${c}`} className={cn("rounded-full border px-3 py-1 text-sm", active === c ? "border-primary bg-primary/15" : "border-white/[0.08] text-muted hover:text-fg")}>
            {CATEGORY_LABELS[c]}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-10 text-center text-sm text-muted">The shop is empty. Run the database seed.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((item) => {
            const rarity = RARITY_STYLES[item.rarity]!;
            return (
              <article key={item.id} className={cn("flex flex-col rounded-card border bg-white/[0.03] p-4 backdrop-blur transition-transform duration-300 hover:-translate-y-1", rarity.border)}>
                <CosmeticPreview slug={item.slug} category={item.category} username={user.username} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{item.name}</h2>
                  <span className={cn("text-xs font-semibold", rarity.text)}>{rarity.label}</span>
                </div>
                <p className="mt-1 flex-1 text-xs text-muted">{item.description}</p>
                <div className="mt-3">
                  {item.owned ? (
                    <div className="space-y-1.5">
                      <Badge variant="success" className="w-full justify-center">Owned</Badge>
                      <EquipButton itemId={item.id} equipped={item.equipped} />
                    </div>
                  ) : (
                    <BuyButton itemId={item.id} price={item.price} affordable={user.coinBalance >= item.price} />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
