"use client";

import { useActionState } from "react";
import { requestPasswordReset, type LoginState } from "../auth-actions";

export function ResetForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm text-bravio-gray">E-mail</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          className="mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac"
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-300">{state.error}</p>}
      <button disabled={pending} className="min-h-12 w-full rounded-full bg-white font-semibold text-bravio-night disabled:opacity-60">
        {pending ? "Enviando…" : "Enviar link"}
      </button>
    </form>
  );
}
