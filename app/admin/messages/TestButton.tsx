"use client";

import { useActionState } from "react";
import { sendTestMessage, type AdminFormState } from "../actions";

export function TestButton() {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(sendTestMessage, undefined);
  return (
    <form action={action} className="space-y-3">
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Sending…" : "Send a test email & SMS to me"}</button>
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      {state?.error && <p className="alert-error">{state.error}</p>}
    </form>
  );
}
