"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeMyPassword, updateMyName } from "@/app/admin/(painel)/configuracoes/usuarios/actions";

export function AccountForms({ name, email, role }: { name: string; email: string; role: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [n, setN] = useState(name);
  const [pw, setPw] = useState({ current: "", password: "", confirm: "" });
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";
  const show = (k: string) => msg[k] && <p role="status" className={`mt-3 text-sm ${msg[k].ok ? "text-emerald-300" : "text-red-300"}`}>{msg[k].text}</p>;

  return (
    <div className="grid max-w-3xl gap-6">
      <form
        className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await updateMyName(n);
            setMsg((m) => ({ ...m, name: { ok: r.ok, text: r.ok ? (r.message ?? "Salvo.") : r.error } }));
            router.refresh();
          });
        }}
      >
        <h2 className="text-lg font-semibold">Meus dados</h2>
        <p className="mt-1 text-sm text-white/60">{email} · {role === "admin" ? "Administrador" : "Editor"}</p>
        <label className="mt-4 block">
          <span className="text-sm text-bravio-gray">Nome</span>
          <input className={input} value={n} onChange={(e) => setN(e.target.value)} maxLength={120} required />
        </label>
        {show("name")}
        <button disabled={pending} className="mt-4 min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">Salvar nome</button>
      </form>

      <form
        className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await changeMyPassword(pw);
            setMsg((m) => ({ ...m, pw: { ok: r.ok, text: r.ok ? (r.message ?? "Senha alterada.") : r.error } }));
            if (r.ok) setPw({ current: "", password: "", confirm: "" });
          });
        }}
      >
        <h2 className="text-lg font-semibold">Trocar senha</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label>
            <span className="text-sm text-bravio-gray">Senha atual</span>
            <input className={input} type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
          </label>
          <label>
            <span className="text-sm text-bravio-gray">Senha nova</span>
            <input className={input} type="password" autoComplete="new-password" minLength={8} value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} required />
          </label>
          <label>
            <span className="text-sm text-bravio-gray">Repita a nova</span>
            <input className={input} type="password" autoComplete="new-password" minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
          </label>
        </div>
        {show("pw")}
        <button disabled={pending} className="mt-4 min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">Trocar senha</button>
      </form>
    </div>
  );
}
