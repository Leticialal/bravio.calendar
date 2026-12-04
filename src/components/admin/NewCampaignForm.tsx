"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createCampaignAction } from "@/app/admin/(painel)/automacao/actions";

export type CampaignCalendarOption = {
  id: string;
  label: string;
  published: boolean;
  recipients: number;
  alreadySent: boolean;
  hasFile: boolean;
};

export function NewCampaignForm({
  calendars,
  defaultCalendarId,
  staffEmail,
  attachDefault,
  resendReady,
}: {
  calendars: CampaignCalendarOption[];
  defaultCalendarId?: string;
  staffEmail: string;
  attachDefault: boolean;
  resendReady: boolean;
}) {
  const router = useRouter();
  const [calendarId, setCalendarId] = useState(defaultCalendarId ?? calendars.find((c) => c.published)?.id ?? calendars[0]?.id ?? "");
  const [when, setWhen] = useState<"now" | "schedule" | "test">("test");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [attachPdf, setAttachPdf] = useState(attachDefault);
  const [isCorrection, setIsCorrection] = useState(false);
  const [testRecipients, setTestRecipients] = useState(staffEmail);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<{ text: string; existingId?: string } | null>(null);

  const cal = calendars.find((c) => c.id === calendarId);
  const realSend = when !== "test";

  function review(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!cal) return setError({ text: "Escolha um calendário." });
    if (realSend && !cal.published) return setError({ text: "Este calendário não está publicado. Publique antes de enviar aos clientes (o teste funciona com rascunho)." });
    if (realSend && cal.alreadySent && !isCorrection) return setError({ text: "Este calendário já foi enviado. Marque “reenvio por correção” para mandar de novo." });
    if (when === "schedule" && !scheduledLocal) return setError({ text: "Escolha a data e o horário do envio." });
    if (realSend) setConfirming(true);
    else void submit();
  }

  async function submit() {
    setConfirming(false);
    setBusy(true);
    const r = await createCampaignAction({ calendarId, when, scheduledLocal, attachPdf, isCorrection, testRecipients });
    setBusy(false);
    if (!r.ok) return setError({ text: r.error, existingId: r.existingId });
    router.push(`/admin/automacao/${r.id}?nova=1`);
    router.refresh();
  }

  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";
  if (calendars.length === 0) {
    return (
      <p className="text-sm text-white/60">
        Nenhum calendário cadastrado ainda.{" "}
        <Link href="/admin/calendarios/novo" className="font-semibold text-bravio-lilac">
          Cadastre um calendário
        </Link>
        .
      </p>
    );
  }

  return (
    <form onSubmit={review} className="max-w-3xl space-y-7">
      {!resendReady && (
        <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          A chave do Resend ainda não está configurada na Vercel: a campanha é criada, mas os e-mails ficam na fila até a chave ser adicionada.
        </p>
      )}
      <label className="block">
        <span className="text-sm font-semibold text-bravio-lilac">1. Calendário</span>
        <select className={input} value={calendarId} onChange={(e) => setCalendarId(e.target.value)}>
          {calendars.map((c) => (
            <option key={c.id} value={c.id} className="bg-bravio-night">
              {c.label}
              {c.published ? "" : " (não publicado)"}
              {c.alreadySent ? " · já enviado" : ""}
            </option>
          ))}
        </select>
        {cal && (
          <span className="mt-2 block text-sm text-white/60">
            {cal.recipients} {cal.recipients === 1 ? "cliente ativo" : "clientes ativos"} neste regime.
            {!cal.hasFile && " Sem arquivo oficial: o e-mail vai sem imagem e sem PDF."}
          </span>
        )}
      </label>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-bravio-lilac">2. Tipo de envio</legend>
        <div className="grid gap-2 md:grid-cols-3">
          <Option current={when} onPick={setWhen} value="test" title="Enviar teste" text="Só para os e-mails abaixo. Os clientes não recebem." />
          <Option current={when} onPick={setWhen} value="now" title="Enviar agora" text="Para todos os clientes ativos do regime." />
          <Option current={when} onPick={setWhen} value="schedule" title="Agendar" text="Para todos os clientes, na data e hora escolhidas." />
        </div>
        {when === "test" && (
          <label className="mt-3 block">
            <span className="text-sm text-bravio-gray">E-mails de teste (até 5, separados por vírgula)</span>
            <input className={input} value={testRecipients} onChange={(e) => setTestRecipients(e.target.value)} />
          </label>
        )}
        {when === "schedule" && (
          <label className="mt-3 block max-w-xs">
            <span className="text-sm text-bravio-gray">Data e horário (Brasília)</span>
            <input className={input} type="datetime-local" value={scheduledLocal} onChange={(e) => setScheduledLocal(e.target.value)} />
          </label>
        )}
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-semibold text-bravio-lilac">3. Opções</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-[#7137C8]" checked={attachPdf} onChange={(e) => setAttachPdf(e.target.checked)} />
          Anexar o PDF do calendário
        </label>
        {realSend && cal?.alreadySent && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-4 accent-[#7137C8]" checked={isCorrection} onChange={(e) => setIsCorrection(e.target.checked)} />
            Reenvio por correção (manda de novo para quem já recebeu)
          </label>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {error.text}{" "}
          {error.existingId && (
            <Link href={`/admin/automacao/${error.existingId}`} className="font-semibold underline">
              Ver campanha existente
            </Link>
          )}
        </p>
      )}

      <button disabled={busy} className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold transition hover:-translate-y-0.5 disabled:opacity-50">
        {busy ? "Criando…" : when === "test" ? "Enviar teste" : when === "now" ? "Revisar e enviar" : "Revisar e agendar"}
      </button>

      {confirming && cal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-send">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-bravio-night p-7">
            <h2 id="confirm-send" className="text-xl font-semibold">
              {when === "now" ? "Enviar para os clientes?" : "Agendar envio?"}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              {cal.label}
              <br />
              Até {cal.recipients} {cal.recipients === 1 ? "cliente" : "clientes"}
              {isCorrection ? " (reenvio por correção)" : ""}
              {when === "schedule" && scheduledLocal ? ` · ${scheduledLocal.replace("T", " às ").split("-").reverse().join("/")}` : ""}
            </p>
            <p className="mt-3 text-sm text-white/60">Clientes inativos, descadastrados e quem já recebeu este calendário ficam de fora automaticamente.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" autoFocus onClick={submit} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold">
                {when === "now" ? "Enviar agora" : "Agendar"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold">
                Voltar
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

type When = "now" | "schedule" | "test";
function Option({ value, current, onPick, title, text }: { value: When; current: When; onPick: (w: When) => void; title: string; text: string }) {
  return (
    <label className={`cursor-pointer rounded-2xl border p-4 transition ${current === value ? "border-bravio-violet bg-bravio-violet/15" : "border-white/10 hover:border-white/30"}`}>
      <span className="flex items-center gap-2 font-medium">
        <input type="radio" name="when" className="accent-[#7137C8]" checked={current === value} onChange={() => onPick(value)} />
        {title}
      </span>
      <span className="mt-1 block text-xs text-white/60">{text}</span>
    </label>
  );
}
