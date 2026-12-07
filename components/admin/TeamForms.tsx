"use client";

import { useActionState, useState } from "react";
import type { AdminFormState } from "@/app/admin/actions";
import { addStaff, changeStaffRole, deleteRole, removeStaff, saveRole } from "@/app/admin/team/actions";
import { PERMISSIONS } from "@/lib/permissions";

const Msg = ({ s }: { s: AdminFormState }) =>
  s?.error ? <p className="alert-error mt-3">{s.error}</p> : s?.ok ? <p className="alert-ok mt-3">{s.ok}</p> : null;

export type RoleRow = { id: string; name: string; description: string; permissions: string[]; system: boolean; members: number };

/** Create a role, or edit one (name, description and the sections it can use). */
export function RoleForm({ role }: { role?: RoleRow }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveRole, undefined);
  const [delState, delAction, deleting] = useActionState<AdminFormState, FormData>(deleteRole, undefined);
  const [open, setOpen] = useState(!role);
  const [picked, setPicked] = useState<string[]>(role?.permissions ?? []);

  if (role?.system) {
    return (
      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-2xl">{role.name}</h2>
          <span className="rounded-full bg-maroon px-2.5 py-0.5 text-[11px] text-ivory">Everything · locked</span>
          <span className="ml-auto text-xs text-muted">{role.members} staff</span>
        </div>
        <p className="mt-1 text-sm text-muted">{role.description} Only Super Admins can add staff, change roles and create new roles.</p>
      </div>
    );
  }

  return (
    <form action={action} className="card p-5" key={role ? undefined : state?.ok}>
      {role && <input type="hidden" name="id" value={role.id} />}
      {role && !open ? (
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-2xl">{role.name}</h2>
            <span className="ml-auto text-xs text-muted">{role.members} staff</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>Edit</button>
          </div>
          {role.description && <p className="mt-1 text-sm text-muted">{role.description}</p>}
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {PERMISSIONS.filter((p) => role.permissions.includes(p.key)).map((p) => (
              <li key={p.key} className="rounded-full bg-sand px-2.5 py-0.5 text-[11.5px]">{p.label}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <h2 className="mb-4 font-display text-2xl">{role ? `Edit ${role.name}` : "New role"}</h2>
          <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
            <div>
              <label className="label" htmlFor={`rn-${role?.id ?? "new"}`}>Role name</label>
              <input id={`rn-${role?.id ?? "new"}`} name="name" defaultValue={role?.name} placeholder="e.g. Product Keeper" className="input" required maxLength={40} />
            </div>
            <div>
              <label className="label" htmlFor={`rd-${role?.id ?? "new"}`}>What they do (optional)</label>
              <input id={`rd-${role?.id ?? "new"}`} name="description" defaultValue={role?.description} placeholder="e.g. Keeps products, prices and stock up to date" className="input" maxLength={200} />
            </div>
          </div>
          <fieldset className="mt-5">
            <legend className="label mb-2 flex w-full items-center justify-between">
              <span>Sections this role can use</span>
              <span className="flex gap-3 normal-case tracking-normal">
                <button type="button" className="text-xs text-maroon underline" onClick={() => setPicked(PERMISSIONS.map((p) => p.key))}>All</button>
                <button type="button" className="text-xs text-maroon underline" onClick={() => setPicked([])}>None</button>
              </span>
            </legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSIONS.map((p) => {
                const on = picked.includes(p.key);
                return (
                  <label key={p.key} className={`flex cursor-pointer gap-3 border p-3 transition-colors ${on ? "border-maroon bg-maroon/[0.04]" : "border-line hover:border-ink/30"}`}>
                    <input
                      type="checkbox"
                      name="perm"
                      value={p.key}
                      checked={on}
                      onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, p.key] : cur.filter((k) => k !== p.key)))}
                      className="mt-0.5 h-4 w-4 accent-maroon"
                    />
                    <span>
                      <span className="block text-sm font-medium">{p.label}</span>
                      <span className="block text-xs text-muted">{p.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : role ? "Save role" : "Create role"}</button>
            {role && (
              <>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { setOpen(false); setPicked(role.permissions); }}>Cancel</button>
                <button
                  formAction={delAction}
                  formNoValidate
                  className="btn btn-outline btn-sm ml-auto"
                  disabled={deleting || role.members > 0}
                  title={role.members ? "Give its staff another role first" : "Delete this role"}
                >
                  Delete role
                </button>
              </>
            )}
          </div>
        </>
      )}
      <Msg s={delState ?? state} />
    </form>
  );
}

type RoleOption = { id: string; name: string };

export function AddStaffForm({ roles }: { roles: RoleOption[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(addStaff, undefined);
  return (
    <form action={action} className="card p-5" key={state?.ok}>
      <h2 className="font-display text-2xl">Add a staff member</h2>
      <p className="mt-1 text-sm text-muted">
        They first create an ordinary account at <span className="font-mono">/account/register</span>. Add them here by that email and choose their role.
        They'll set up two-factor sign-in before the admin opens for them.
      </p>
      <div className="mt-4 grid items-end gap-3 md:grid-cols-[2fr_1fr_auto]">
        <div><label className="label" htmlFor="staff-email">Their account email</label><input id="staff-email" name="email" type="email" className="input" required placeholder="name@example.com" /></div>
        <div>
          <label className="label" htmlFor="staff-role">Role</label>
          <select id="staff-role" name="roleId" className="input" required defaultValue="">
            <option value="" disabled>Choose…</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <button className="btn btn-gold btn-sm" disabled={pending}>{pending ? "Adding…" : "Add staff"}</button>
      </div>
      <Msg s={state} />
    </form>
  );
}

export type StaffRowData = { id: string; name: string; email: string; roleId: string | null; roleName: string | null; totp: boolean; lastLogin: string | null; me: boolean };

export function StaffRow({ s, roles }: { s: StaffRowData; roles: RoleOption[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(changeStaffRole, undefined);
  const [rmState, rmAction, removing] = useActionState<AdminFormState, FormData>(removeStaff, undefined);
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="p-4">
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="userId" value={s.id} />
        <div className="min-w-[200px] flex-1">
          <p className="font-medium">{s.name} {s.me && <span className="text-xs text-muted">(you)</span>}</p>
          <p className="text-xs text-muted">
            {s.email} · {s.totp ? <span className="text-teal">2FA on</span> : <span className="text-maroon">2FA not set up yet</span>} · {s.lastLogin ? `last sign-in ${s.lastLogin}` : "never signed in"}
          </p>
        </div>
        {s.me ? (
          <span className="rounded-full bg-sand px-3 py-1 text-sm">{s.roleName ?? "No role"}</span>
        ) : (
          <>
            <label className="sr-only" htmlFor={`role-${s.id}`}>Role for {s.name}</label>
            <select id={`role-${s.id}`} name="roleId" defaultValue={s.roleId ?? ""} className="input w-auto" key={s.roleId}>
              {!s.roleId && <option value="">No role</option>}
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <button className="btn btn-primary btn-sm" disabled={pending}>Save</button>
            {confirm ? (
              <>
                <button formAction={rmAction} formNoValidate className="btn btn-sm bg-maroon text-ivory" disabled={removing}>Yes, remove access</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirm(false)}>Keep</button>
              </>
            ) : (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirm(true)}>Remove access</button>
            )}
          </>
        )}
      </form>
      <Msg s={rmState ?? state} />
    </li>
  );
}
