"use client";

import { deleteProduct } from "@/app/admin/actions";

export function DeleteProductButton({ id, name, hasOrders }: { id: string; name: string; hasOrders: boolean }) {
  return (
    <form
      action={deleteProduct}
      className="inline"
      onSubmit={(e) => {
        const msg = hasOrders
          ? `“${name}” has orders, so it will be hidden from the store instead of deleted. Continue?`
          : `Delete “${name}” permanently?`;
        if (!confirm(msg)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="text-[#8a1c1c] underline">{hasOrders ? "Archive" : "Delete"}</button>
    </form>
  );
}
