"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveCompany, saveEmailTexts } from "@/app/admin/(painel)/configuracoes/actions";

const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac disabled:opacity-60";

function useSave() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: "Salvo." } : { ok: false, text: r.error ?? "Erro ao salvar." });
      if (r.ok) router.refresh();
    });
  const note = msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>;
  return { pending, run, note };
}

export function CompanyForm({ initial, canEdit }: { initial: { name: string; site: string; email: string; whatsapp: string }; canEdit: boolean }) {
  const [v, setV] = useState(initial);
  const { pending, run, note } = useSave();
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveCompany(v)); }} className="space-y-4">
      <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="text-sm text-bravio-gray">Nome da empresa</span>
          <input className={input} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">Site</span>
          <input className={input} type="url" placeholder="https://…" value={v.site} onChange={(e) => setV({ ...v, site: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">E-mail de contato</span>
          <input className={input} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">WhatsApp de contato</span>
          <input className={input} type="tel" placeholder="(11) 98888-7777" value={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} />
        </label>
      </fieldset>
      <p className="text-xs text-bravio-gray">Aparecem no rodapé do site. O site também vai no rodapé do e-mail.</p>
      {note}
      {canEdit && <button disabled={pending} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">Salvar dados</button>}
    </form>
  );
}

export function EmailTextsForm({ initial, canEdit }: { initial: { closing: string; signature: string; footerNote: string }; canEdit: boolean }) {
  const [v, setV] = useState(initial);
  const { pending, run, note } = useSave();
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveEmailTexts(v)); }} className="space-y-4">
      <fieldset disabled={!canEdit} className="grid gap-3">
        <label>
          <span className="text-sm text-bravio-gray">Frase de encerramento</span>
          <input className={input} maxLength={200} value={v.closing} onChange={(e) => setV({ ...v, closing: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">Assinatura</span>
          <input className={input} maxLength={80} value={v.signature} onChange={(e) => setV({ ...v, signature: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">Texto do rodapé</span>
          <input className={input} maxLength={200} value={v.footerNote} onChange={(e) => setV({ ...v, footerNote: e.target.value })} />
        </label>
      </fieldset>
      <p className="text-xs text-bravio-gray">
        A saudação (“Olá, [Nome]!”), o texto principal e o botão “Visualizar calendário” seguem o modelo do briefing. Faça um envio de teste para ver o resultado.
      </p>
      {note}
      {canEdit && <button disabled={pending} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">Salvar textos</button>}
    </form>
  );
}
