"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveClient } from "@/app/admin/(painel)/clientes/actions";
import type { RegimeSlug } from "@/lib/clients";

export type ClientFormInitial = {
  id: string;
  name: string;
  company: string;
  email: string;
  whatsapp: string;
  regimes: RegimeSlug[];
  active: boolean;
  whatsappOptOut: boolean;
  notes: string;
};

export function ClientForm({
  regimes,
  initial,
}: {
  regimes: { slug: RegimeSlug; name: string }[];
  initial?: ClientFormInitial;
}) {
  const router = useRouter();
  const [v, setV] = useState<Omit<ClientFormInitial, "id">>(
    initial ?? { name: "", company: "", email: "", whatsapp: "", regimes: [], active: true, whatsappOptOut: false, notes: "" },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; existingId?: string } | null>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (v.regimes.length === 0) return setError({ text: "Escolha ao menos um regime tributário." });
    setBusy(true);
    const res = await saveClient({ id: initial?.id, ...v });
    setBusy(false);
    if (!res.ok) return setError({ text: res.error, existingId: res.existingId });
    router.push(`/admin/clientes/${res.id}?ok=1`);
    router.refresh();
  }

  const input =
    "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="text-sm text-bravio-gray">Nome do cliente *</span>
          <input className={input} required maxLength={160} value={v.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
        </label>
        <label className="sm:col-span-2">
          <span className="text-sm text-bravio-gray">Empresa</span>
          <input className={input} maxLength={200} value={v.company} onChange={(e) => set("company", e.target.value)} autoComplete="off" />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">E-mail *</span>
          <input className={input} type="email" required maxLength={254} value={v.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">WhatsApp</span>
          <input className={input} type="tel" inputMode="tel" maxLength={40} placeholder="(11) 98888-7777" value={v.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm text-bravio-gray">Regime tributário * (define quais calendários o cliente recebe)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {regimes.map((r) => {
            const on = v.regimes.includes(r.slug);
            return (
              <label
                key={r.slug}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 text-sm font-medium transition ${
                  on ? "border-bravio-violet bg-bravio-violet/20" : "border-white/10 hover:border-white/30"
                }`}
              >
                <input
                  type="checkbox"
                  className="size-4 accent-[#7137C8]"
                  checked={on}
                  onChange={() => set("regimes", on ? v.regimes.filter((x) => x !== r.slug) : [...v.regimes, r.slug])}
                />
                {r.name}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 accent-[#7137C8]" checked={v.active} onChange={(e) => set("active", e.target.checked)} />
        Contato ativo (recebe os envios automáticos)
      </label>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 accent-[#7137C8]" checked={!v.whatsappOptOut} onChange={(e) => set("whatsappOptOut", !e.target.checked)} />
        Aceita receber avisos pelo WhatsApp
      </label>

      <label className="block">
        <span className="text-sm text-bravio-gray">Observações</span>
        <textarea className={`${input} min-h-24 py-3`} maxLength={1000} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {error.text}{" "}
          {error.existingId && (
            <Link className="font-semibold underline" href={`/admin/clientes/${error.existingId}`}>
              Abrir cadastro existente
            </Link>
          )}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold transition hover:-translate-y-0.5 disabled:opacity-50">
          {busy ? "Salvando…" : initial ? "Salvar alterações" : "Cadastrar cliente"}
        </button>
        <Link href="/admin/clientes" className="flex min-h-12 items-center rounded-full border border-white/15 px-6 font-semibold hover:border-white/40">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
