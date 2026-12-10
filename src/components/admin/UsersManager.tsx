"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { inviteMember, resendAccess, updateMember } from "@/app/admin/(painel)/configuracoes/usuarios/actions";

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "editor";
  active: boolean;
  lastSignIn: string | null;
  isMe: boolean;
};

const ROLE_HELP = {
  admin: "Administrador: tudo, incluindo usuários e configurações.",
  editor: "Editor: calendários, clientes e envios.",
};

export function UsersManager({ members }: { members: Member[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ name: "", email: "", role: "editor" as "admin" | "editor" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [rowMsg, setRowMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";

  function invite(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const r = await inviteMember(form);
      setMsg(r.ok ? { ok: true, text: r.message ?? "Convite enviado." } : { ok: false, text: r.error });
      if (r.ok) {
        setForm({ name: "", email: "", role: "editor" });
        router.refresh();
      }
    });
  }

  function row(userId: string, fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await fn();
      setRowMsg((m) => ({ ...m, [userId]: { ok: r.ok, text: r.ok ? (r.message ?? "Salvo.") : (r.error ?? "Erro") } }));
      router.refresh();
    });
  }

  const dt = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  return (
    <div className="space-y-8">
      <form onSubmit={invite} className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6">
        <h2 className="text-lg font-semibold">Convidar pessoa da equipe</h2>
        <p className="mt-1 text-sm text-white/60">A pessoa recebe um e-mail para criar a própria senha. Se o link expirar, use “Reenviar acesso”.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_12rem]">
          <label>
            <span className="text-sm text-bravio-gray">Nome</span>
            <input className={input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            <span className="text-sm text-bravio-gray">E-mail</span>
            <input className={input} type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label>
            <span className="text-sm text-bravio-gray">Papel</span>
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "admin" | "editor" })}>
              <option value="editor" className="bg-bravio-night">Editor</option>
              <option value="admin" className="bg-bravio-night">Administrador</option>
            </select>
          </label>
        </div>
        <p className="mt-2 text-xs text-bravio-gray">{ROLE_HELP[form.role]}</p>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
        <button disabled={pending} className="mt-4 min-h-12 rounded-full bg-bravio-violet px-6 font-semibold disabled:opacity-50">
          {pending ? "Enviando…" : "Enviar convite"}
        </button>
      </form>

      <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.03]">
        <ul className="divide-y divide-white/10">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
              <div className="min-w-56 flex-1">
                <p className="font-semibold">
                  {m.name} {m.isMe && <span className="text-xs font-normal text-bravio-gray">(você)</span>}
                </p>
                <p className="text-sm text-white/60">{m.email}</p>
                <p className="text-xs text-bravio-gray">{m.lastSignIn ? `Último acesso: ${dt(m.lastSignIn)}` : "Ainda não entrou (convite pendente)"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Papel de ${m.name}`}
                  value={m.role}
                  disabled={pending}
                  onChange={(e) => row(m.userId, () => updateMember({ userId: m.userId, role: e.target.value as "admin" | "editor", active: m.active }))}
                  className="min-h-10 rounded-full border border-white/15 bg-black/35 px-3 text-sm"
                >
                  <option value="editor" className="bg-bravio-night">Editor</option>
                  <option value="admin" className="bg-bravio-night">Administrador</option>
                </select>
                {!m.isMe && (
                  <button
                    disabled={pending}
                    onClick={() => row(m.userId, () => updateMember({ userId: m.userId, role: m.role, active: !m.active }))}
                    className={`min-h-10 rounded-full px-4 text-sm font-semibold ${m.active ? "border border-white/15 hover:border-white/40" : "bg-bravio-violet"}`}
                  >
                    {m.active ? "Desativar" : "Ativar"}
                  </button>
                )}
                {m.active && !m.isMe && (
                  <button disabled={pending} onClick={() => row(m.userId, () => resendAccess(m.userId))} className="min-h-10 px-3 text-sm font-semibold text-bravio-lilac">
                    Reenviar acesso
                  </button>
                )}
                {!m.active && <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-bravio-gray">inativo</span>}
              </div>
              {rowMsg[m.userId] && (
                <p role="status" className={`w-full text-xs ${rowMsg[m.userId].ok ? "text-emerald-300" : "text-red-300"}`}>{rowMsg[m.userId].text}</p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
