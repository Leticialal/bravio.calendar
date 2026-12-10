"use client";

import { useMemo, useState } from "react";
import { markManualWhatsApp } from "@/app/admin/whatsapp-manual-actions";
import { formatWhatsapp } from "@/lib/clients";
import { waLink } from "@/lib/whatsapp-manual";

export type ManualItem = { clientId: string; name: string; company: string | null; phone: string; text: string; sentAt: string | null; sentBy: string | null };

export function ManualWhatsAppList({ target, targetId, items, track = true }: { target: "notice" | "calendar"; targetId: string; items: ManualItem[]; track?: boolean }) {
  const [rows, setRows] = useState(items);
  const [q, setQ] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);
  const sent = rows.filter((r) => r.sentAt).length;
  const dt = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (!onlyPending || !r.sentAt) && (!t || `${r.name} ${r.company ?? ""} ${r.phone}`.toLowerCase().includes(t)));
  }, [rows, q, onlyPending]);

  async function mark(clientId: string, value: boolean) {
    setRows((rs) => rs.map((r) => (r.clientId === clientId ? { ...r, sentAt: value ? new Date().toISOString() : null, sentBy: value ? "você" : null } : r)));
    if (!track) return;
    const res = await markManualWhatsApp({ target, targetId, clientId, sent: value });
    if (!res.ok) setRows((rs) => rs.map((r) => (r.clientId === clientId ? { ...r, sentAt: value ? null : r.sentAt } : r)));
  }

  if (rows.length === 0) {
    return <p className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-white/60">Nenhum cliente ativo com WhatsApp cadastrado (e que aceite avisos por WhatsApp) para este envio.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-emerald-400 transition-all" style={{ width: `${(sent / rows.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums text-white/70">{sent} de {rows.length} enviados</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente" aria-label="Buscar cliente" className="min-h-11 min-w-48 flex-1 rounded-full border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac" />
        <label className="flex min-h-11 items-center gap-2 text-sm text-white/70">
          <input type="checkbox" className="accent-[#7137C8]" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />
          Só os pendentes
        </label>
      </div>
      <ul className="divide-y divide-white/10 rounded-[1.5rem] border border-white/10 bg-white/[0.03]">
        {shown.map((r) => (
          <li key={r.clientId} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
            <div className="min-w-48 flex-1">
              <p className="font-medium">{r.company || r.name}</p>
              <p className="text-sm text-white/60">{r.company ? `${r.name} · ` : ""}{formatWhatsapp(r.phone)}</p>
            </div>
            {r.sentAt ? (
              <span className="flex items-center gap-3 text-sm">
                <span className="text-emerald-300">Enviado {dt(r.sentAt)}{r.sentBy ? ` · ${r.sentBy}` : ""}</span>
                <button onClick={() => mark(r.clientId, false)} className="min-h-10 px-2 text-xs text-bravio-gray hover:text-white">desfazer</button>
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <a
                  href={waLink(r.phone, r.text)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void mark(r.clientId, true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-[#0b2e1a]"
                >
                  Abrir no WhatsApp
                </a>
                <button onClick={() => mark(r.clientId, true)} className="min-h-10 px-2 text-xs text-bravio-gray hover:text-white">marcar como enviado</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-bravio-gray">
        O botão abre o WhatsApp (aplicativo ou WhatsApp Web) com a mensagem pronta. Confira e toque em enviar. Ao clicar, o cliente é marcado como enviado; use “desfazer” se não chegou a mandar.
      </p>
    </div>
  );
}
