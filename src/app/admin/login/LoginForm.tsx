"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "../auth-actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={state.email} />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" />
      {state.error && (
        <p role="alert" className="text-sm text-red-300">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-full bg-white font-semibold text-bravio-night transition hover:-translate-y-0.5 disabled:opacity-60"
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

function Field(props: { label: string; name: string; type: string; autoComplete: string; defaultValue?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-bravio-gray">{props.label}</span>
      <input
        name={props.name}
        type={props.type}
        autoComplete={props.autoComplete}
        defaultValue={props.defaultValue}
        required
        className="mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac"
      />
    </label>
  );
}
