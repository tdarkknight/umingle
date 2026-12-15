"use client";
import { useActionState } from "react";
import { purchaseAction, type ShopActionState } from "@/app/(app)/shop/actions";
import { SubmitButton } from "@/components/forms/submit-button";
import { CoinAmount } from "@/components/ui/coin";

export function BuyButton({ itemId, price, affordable }: { itemId: string; price: number; affordable: boolean }) {
  const [state, action] = useActionState<ShopActionState, FormData>(purchaseAction, {});
  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="itemId" value={itemId} />
      <SubmitButton size="sm" className="w-full" disabled={!affordable} pendingText="Buying…">
        Buy for <CoinAmount amount={price} />
      </SubmitButton>
      {!affordable ? <p className="text-center text-[11px] text-muted">Not enough coins</p> : null}
      {state.message ? (
        <p className={state.ok ? "text-center text-xs text-green-300" : "text-center text-xs text-red-300"} role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
