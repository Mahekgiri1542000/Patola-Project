"use client";

import { useActionState } from "react";
import { deleteCategory, saveCategory, type AdminFormState } from "@/app/admin/actions";

type C = { id: string; name: string; slug: string; description: string | null; sortOrder: number; count: number };

export function CategoryRow({ c }: { c: C }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveCategory, undefined);
  const [delState, delAction, deleting] = useActionState<AdminFormState, FormData>(deleteCategory, undefined);
  const msg = delState ?? state;
  return (
    <div className="card p-4">
      <form action={action} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_2fr_80px_auto]">
        <input type="hidden" name="id" value={c.id} />
        <div><label className="label">Name</label><input name="name" defaultValue={c.name} className="input" required /></div>
        <div><label className="label">Slug</label><input name="slug" defaultValue={c.slug} className="input" pattern="[a-z0-9-]*" /></div>
        <div><label className="label">Description</label><input name="description" defaultValue={c.description ?? ""} className="input" /></div>
        <div><label className="label">Order</label><input name="sortOrder" type="number" min={0} defaultValue={c.sortOrder} className="input" /></div>
        <div className="flex items-center gap-2">
          <button className="btn btn-primary btn-sm" disabled={pending}>Save</button>
          <button formAction={delAction} formNoValidate className="btn btn-outline btn-sm" disabled={deleting} title={c.count ? "Category has products" : "Delete"}>Delete</button>
        </div>
      </form>
      <p className="mt-2 text-xs text-muted">{c.count} products</p>
      {msg?.error && <p className="alert-error mt-2">{msg.error}</p>}
      {msg?.ok && <p className="alert-ok mt-2">{msg.ok}</p>}
    </div>
  );
}

export function NewCategoryForm() {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveCategory, undefined);
  return (
    <form action={action} className="card grid items-end gap-3 p-4 md:grid-cols-[1fr_2fr_80px_auto]" key={state?.ok}>
      <div><label className="label" htmlFor="cname">New category name</label><input id="cname" name="name" className="input" required /></div>
      <div><label className="label" htmlFor="cdesc">Description</label><input id="cdesc" name="description" className="input" /></div>
      <div><label className="label" htmlFor="corder">Order</label><input id="corder" name="sortOrder" type="number" min={0} defaultValue={0} className="input" /></div>
      <button className="btn btn-gold btn-sm" disabled={pending}>Add category</button>
      {state?.error && <p className="alert-error md:col-span-4">{state.error}</p>}
    </form>
  );
}
