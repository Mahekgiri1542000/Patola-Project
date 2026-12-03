"use client";

import { useActionState, useState, useTransition } from "react";
import { createLanguage, deleteLanguage, updateLanguage } from "./actions";

export function LanguageToggle({ code, enabled, locked }: { code: string; enabled: boolean; locked?: boolean }) {
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`Show ${code} in the store`}
        disabled={locked || pending}
        onClick={() =>
          start(async () => {
            const res = await updateLanguage(code, { enabled: !on });
            if (res?.error) setError(res.error);
            else {
              setError("");
              setOn(!on);
            }
          })
        }
        className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-60 ${on ? "bg-teal" : "bg-line"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
      <span className="text-xs text-muted">{locked ? "Always on" : on ? "On" : "Off"}</span>
      {error && <span className="text-xs text-maroon">{error}</span>}
    </span>
  );
}

export function NewLanguageForm() {
  const [state, action, pending] = useActionState(createLanguage, undefined);
  return (
    <form action={action} className="space-y-5 border border-line bg-paper p-6">
      <div>
        <h2 className="text-2xl">Add a language</h2>
        <p className="mt-1 text-sm text-muted">After adding it, you'll go straight to its translation page. You can also upload a translation file there.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <label className="space-y-1.5">
          <span className="label">Code</span>
          <input name="code" required placeholder="mr" maxLength={10} className="input font-mono" />
          <span className="block text-[11px] text-muted">ISO code: mr, ta, bn, fr, ar…</span>
        </label>
        <label className="space-y-1.5">
          <span className="label">English name</span>
          <input name="name" required placeholder="Marathi" maxLength={40} className="input" />
        </label>
        <label className="space-y-1.5">
          <span className="label">Own name</span>
          <input name="native" required placeholder="मराठी" maxLength={40} className="input" />
          <span className="block text-[11px] text-muted">Shown in the language picker</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="label">Direction</span>
            <select name="dir" className="input" defaultValue="ltr">
              <option value="ltr">Left to right</option>
              <option value="rtl">Right to left</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="label">Script</span>
            <select name="latin" className="input" defaultValue="joined">
              <option value="joined">Indic, Arabic…</option>
              <option value="latin">Latin (a–z)</option>
            </select>
          </label>
        </div>
      </div>
      {state?.error && <p className="alert-error">{state.error}</p>}
      <button className="btn btn-primary" disabled={pending}>{pending ? "Adding…" : "Add language"}</button>
    </form>
  );
}

export function LanguageSettings({ code, name, native, dir, latin }: { code: string; name: string; native: string; dir: "ltr" | "rtl"; latin: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  return (
    <form
      className="grid items-end gap-4 border border-line bg-paper p-5 md:grid-cols-[1fr_1fr_160px_160px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () =>
          setMsg(
            (await updateLanguage(code, {
              name: String(fd.get("name")),
              native: String(fd.get("native")),
              dir: fd.get("dir") === "rtl" ? "rtl" : "ltr",
              latin: fd.get("latin") === "latin",
            })) ?? {},
          ),
        );
      }}
    >
      <label className="space-y-1.5"><span className="label">English name</span><input name="name" defaultValue={name} className="input" /></label>
      <label className="space-y-1.5"><span className="label">Own name</span><input name="native" defaultValue={native} className="input" /></label>
      <label className="space-y-1.5">
        <span className="label">Direction</span>
        <select name="dir" defaultValue={dir} className="input"><option value="ltr">Left to right</option><option value="rtl">Right to left</option></select>
      </label>
      <label className="space-y-1.5">
        <span className="label">Script</span>
        <select name="latin" defaultValue={latin ? "latin" : "joined"} className="input"><option value="joined">Indic, Arabic…</option><option value="latin">Latin (a–z)</option></select>
      </label>
      <div className="flex items-center gap-3">
        <button className="btn btn-outline btn-sm" disabled={pending}>Save details</button>
        {code !== "en" && (
          <button
            type="button"
            className="text-xs text-maroon underline"
            disabled={pending}
            onClick={() => {
              if (confirm(`Delete ${name} and all of its translations? This can't be undone.`)) start(async () => setMsg((await deleteLanguage(code)) ?? {}));
            }}
          >
            Delete
          </button>
        )}
      </div>
      {(msg.error || msg.ok) && <p className={`md:col-span-5 text-xs ${msg.error ? "text-maroon" : "text-teal"}`}>{msg.error ?? msg.ok}</p>}
    </form>
  );
}
