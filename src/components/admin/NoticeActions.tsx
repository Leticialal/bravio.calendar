"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelNotice, retryNoticeFailures } from "@/app/admin/(painel)/avisos/actions";
import { processNow } from "@/app/admin/(painel)/automacao/actions";

export function NoticeActions({ id, status, failed }: { id: string; status: string; failed: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; text: string }>) =>
    start(async () => {
      setMsg(await fn());
      router.refresh();
    });
  const btn = "min-h-11 rounded-full px-5 text-sm font-semibold transition disabled:opacity-50";
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        {(status === "processing" || status === "scheduled") && (
          <button disabled={pending} className={`${btn} border border-white/15`} onClick={() => run(async () => { const r = await processNow(); return { ok: r.ok, text: r.message }; })}>
            Processar fila agora
          </button>
        )}
        {failed > 0 && (
          <button disabled={pending} className={`${btn} bg-bravio-violet`} onClick={() => run(async () => { const r = await retryNoticeFailures(id); return { ok: r.ok, text: r.ok ? `${r.count} envios recolocados na fila.` : r.error }; })}>
            Reenviar falhas
          </button>
        )}
        {status === "scheduled" && (
          <button disabled={pending} className={`${btn} border border-red-300/30 text-red-200`} onClick={() => run(async () => { const r = await cancelNotice(id); return { ok: r.ok, text: r.ok ? "Aviso cancelado." : r.error }; })}>
            Cancelar aviso
          </button>
        )}
      </div>
      {pending && <span className="text-xs text-white/60">Processando…</span>}
      {msg && <span role="status" className={`text-xs ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</span>}
    </div>
  );
}
