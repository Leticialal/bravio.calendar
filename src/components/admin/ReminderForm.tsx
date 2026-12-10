"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCalendarReminder } from "@/app/admin/reminder-actions";

/** Lembrete por e-mail para a equipe enviar o calendário pelo WhatsApp no dia escolhido. */
export function ReminderForm({ calendarId, current, suggestion }: { calendarId: string; current: { date: string; time: string; label: string } | null; suggestion: string }) {
  const router = useRouter();
  const [date, setDate] = useState(current?.date ?? suggestion);
  const [time, setTime] = useState(current?.time ?? "08:00");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const input = "min-h-11 rounded-full border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac [color-scheme:dark]";

  async function save(remove = false) {
    setBusy(true);
    setMsg(null);
    const r = await saveCalendarReminder({ calendarId, date, time, remove });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "error", text: r.error });
    setMsg({ tone: "ok", text: remove ? "Lembrete removido." : "Lembrete programado." });
    router.refresh();
  }

  return (
    <section className="mb-6 rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6">
      <h2 className="text-lg font-semibold">Programar lembrete</h2>
      <p className="mt-1 text-sm text-white/60">
        No dia e hora escolhidos, a equipe recebe um e-mail com o botão para esta lista. O WhatsApp não envia sozinho: alguém precisa tocar em enviar.
      </p>
      {current && <p className="mt-3 text-sm text-emerald-300">Programado para {current.label}.</p>}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          <span className="text-sm text-bravio-gray">Dia</span>
          <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="text-sm text-bravio-gray">Horário</span>
          <input className={input} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <button disabled={busy} onClick={() => save()} className="min-h-11 rounded-full bg-bravio-violet px-5 text-sm font-semibold disabled:opacity-50">
          {current ? "Alterar lembrete" : "Programar lembrete"}
        </button>
        {current && (
          <button disabled={busy} onClick={() => save(true)} className="min-h-11 px-3 text-sm text-bravio-gray hover:text-white disabled:opacity-50">
            Remover
          </button>
        )}
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.tone === "ok" ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
    </section>
  );
}
