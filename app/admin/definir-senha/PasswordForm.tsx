"use client";

import { useActionState } from "react";
import { setNewPassword, type LoginState } from "../auth-actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(setNewPassword, {});
  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm text-bravio-gray">Senha nova (mínimo 8 caracteres)</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className={input} />
      </label>
      <label className="block">
        <span className="text-sm text-bravio-gray">Repita a senha</span>
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={input} />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-300">{state.error}</p>}
      <button disabled={pending} className="min-h-12 w-full rounded-full bg-white font-semibold text-bravio-night disabled:opacity-60">
        {pending ? "Salvando…" : "Salvar senha e entrar"}
      </button>
    </form>
  );
}
