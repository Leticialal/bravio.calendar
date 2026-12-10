"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveAutomationSettings, type SettingsInput } from "@/app/admin/(painel)/automacao/actions";

const MODES = [
  { value: "manual", label: "Envio manual", text: "Nada sai sozinho. A equipe cria cada envio quando quiser." },
  { value: "auto_on_publish", label: "Automático ao publicar", text: "Assim que um calendário é publicado, ele vai para os clientes do regime." },
  { value: "scheduled", label: "Programado no mês", text: "Ao publicar, o envio fica agendado para o dia e horário abaixo do mês do calendário." },
] as const;

export function AutomationSettingsForm({ initial, canEdit }: { initial: SettingsInput; canEdit: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof SettingsInput>(k: K, val: SettingsInput[K]) => setV((s) => ({ ...s, [k]: val }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await saveAutomationSettings(v);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Configurações salvas." } : { ok: false, text: r.error ?? "Erro ao salvar." });
    if (r.ok) router.refresh();
  }

  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac disabled:opacity-60";

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset disabled={!canEdit} className="space-y-6">
        <div>
          <p className="mb-2 text-sm font-semibold text-bravio-lilac">Remetente</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className="text-sm text-bravio-gray">Nome</span>
              <input className={input} value={v.fromName} maxLength={80} onChange={(e) => set("fromName", e.target.value)} />
            </label>
            <label>
              <span className="text-sm text-bravio-gray">E-mail de envio</span>
              <input className={input} type="email" value={v.fromAddress} onChange={(e) => set("fromAddress", e.target.value)} />
            </label>
            <label>
              <span className="text-sm text-bravio-gray">Respostas vão para (opcional)</span>
              <input className={input} type="email" value={v.replyTo} placeholder="atendimento@…" onChange={(e) => set("replyTo", e.target.value)} />
            </label>
          </div>
          <p className="mt-2 text-xs text-bravio-gray">O domínio do e-mail de envio precisa estar verificado no Resend.</p>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-bravio-lilac">Quando enviar</p>
          <div className="grid gap-2 lg:grid-cols-3">
            {MODES.map((m) => (
              <label
                key={m.value}
                className={`cursor-pointer rounded-2xl border p-4 transition ${v.mode === m.value ? "border-bravio-violet bg-bravio-violet/15" : "border-white/10 hover:border-white/30"}`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input type="radio" name="mode" className="accent-[#7137C8]" checked={v.mode === m.value} onChange={() => set("mode", m.value)} />
                  {m.label}
                </span>
                <span className="mt-1 block text-xs text-white/60">{m.text}</span>
              </label>
            ))}
          </div>
          {v.mode === "scheduled" && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label>
                <span className="text-sm text-bravio-gray">Dia do mês</span>
                <input className={`${input} w-28`} type="number" min={1} max={28} value={v.day} onChange={(e) => set("day", Number(e.target.value))} />
              </label>
              <label>
                <span className="text-sm text-bravio-gray">Horário (Brasília)</span>
                <input className={`${input} w-36`} type="time" value={v.time} onChange={(e) => set("time", e.target.value)} />
              </label>
              <p className="pb-3 text-xs text-bravio-gray">Se a data já tiver passado quando o calendário for publicado, o envio sai logo em seguida.</p>
            </div>
          )}
        </div>

        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-[#7137C8]" checked={v.attachPdf} onChange={(e) => set("attachPdf", e.target.checked)} />
          Anexar o PDF do calendário no e-mail
        </label>
      </fieldset>

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
      {canEdit ? (
        <button disabled={busy} className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold disabled:opacity-50">
          {busy ? "Salvando…" : "Salvar configurações"}
        </button>
      ) : (
        <p className="text-xs text-bravio-gray">Só administradores alteram estas configurações.</p>
      )}
    </form>
  );
}
