"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveWhatsApp } from "@/app/admin/(painel)/avisos/actions";

export type WaInitial = { enabled: boolean; phoneNumberId: string; displayNumber: string; templateName: string; templateLanguage: string };

export function WhatsAppSettingsForm({ initial, canEdit, tokenReady }: { initial: WaInitial; canEdit: boolean; tokenReady: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac disabled:opacity-60";
  const ready = v.enabled && v.phoneNumberId && tokenReady;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveWhatsApp(v);
          setMsg(r.ok ? { ok: true, text: "Configuração do WhatsApp salva." } : { ok: false, text: r.error });
          if (r.ok) router.refresh();
        });
      }}
      className="space-y-4"
    >
      <p className={`text-sm font-semibold ${ready ? "text-emerald-300" : "text-amber-200"}`}>
        {ready ? `Ativo${v.displayNumber ? ` · enviando pelo ${v.displayNumber}` : ""}` : !tokenReady ? "Falta o token na Vercel (WHATSAPP_ACCESS_TOKEN)." : v.enabled ? "Falta o ID do número." : "Desativado."}
      </p>
      <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="text-sm text-bravio-gray">Número que aparece para o cliente</span>
          <input className={input} value={v.displayNumber} placeholder="(83) 99999-0000" onChange={(e) => setV({ ...v, displayNumber: e.target.value })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">ID do número (Phone number ID, da Meta)</span>
          <input className={input} inputMode="numeric" value={v.phoneNumberId} placeholder="Ex.: 123456789012345" onChange={(e) => setV({ ...v, phoneNumberId: e.target.value.trim() })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">Nome do modelo aprovado</span>
          <input className={input} value={v.templateName} onChange={(e) => setV({ ...v, templateName: e.target.value.trim() })} />
        </label>
        <label>
          <span className="text-sm text-bravio-gray">Idioma do modelo</span>
          <input className={input} value={v.templateLanguage} onChange={(e) => setV({ ...v, templateLanguage: e.target.value.trim() })} />
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
          <input type="checkbox" className="size-4 accent-[#7137C8]" checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} />
          Ativar envios pelo WhatsApp
        </label>
      </fieldset>
      <p className="text-xs text-bravio-gray">Para <b>trocar de número</b>, cadastre o número novo na Meta e troque aqui o “ID do número” e o número exibido. O token continua o mesmo se o número ficar na mesma conta da Meta.</p>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
      {canEdit && <button disabled={pending} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">Salvar WhatsApp</button>}
    </form>
  );
}
