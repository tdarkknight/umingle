import { equipAction } from "@/app/(app)/shop/actions";
import { Button } from "@/components/ui/button";

export function EquipButton({ itemId, equipped }: { itemId: string; equipped: boolean }) {
  return (
    <form action={equipAction}>
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="on" value={equipped ? "0" : "1"} />
      <Button type="submit" size="sm" variant={equipped ? "secondary" : "outline"} className="w-full">
        {equipped ? "Unequip" : "Equip"}
      </Button>
    </form>
  );
}
