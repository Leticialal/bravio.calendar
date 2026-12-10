"use client";

import { useMemo, useState } from "react";

export type PickerClient = { id: string; name: string; company: string | null; regimes: string[]; hasWhatsapp: boolean };

/** Lista de empresas com busca e caixas de seleção. */
export function ClientPicker({
  clients,
  selected,
  onChange,
}: {
  clients: PickerClient[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shown = useMemo(() => {
    const t = norm(q.trim());
    return t ? clients.filter((c) => norm(`${c.name} ${c.company ?? ""} ${c.regimes.join(" ")}`).includes(t)) : clients;
  }, [q, clients]);
  const set = new Set(selected);
  const toggle = (id: string) => onChange(set.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const allShown = shown.length > 0 && shown.every((c) => set.has(c.id));

  return (
    <div className="rounded-2xl border border-white/10 bg-black/20">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar empresa, contato ou regime"
          aria-label="Buscar empresas"
          className="min-h-11 min-w-48 flex-1 rounded-full border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac"
        />
        <button
          type="button"
          onClick={() => onChange(allShown ? selected.filter((id) => !shown.some((c) => c.id === id)) : [...new Set([...selected, ...shown.map((c) => c.id)])])}
          className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-semibold"
        >
          {allShown ? "Desmarcar estes" : "Marcar estes"}
        </button>
        <span className="text-sm text-bravio-gray">{selected.length} selecionadas</span>
      </div>
      <ul className="max-h-80 divide-y divide-white/5 overflow-y-auto">
        {shown.length === 0 && <li className="p-4 text-sm text-white/60">Nenhuma empresa encontrada.</li>}
        {shown.map((c) => (
          <li key={c.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 hover:bg-white/[0.03]">
              <input type="checkbox" className="size-4 accent-[#7137C8]" checked={set.has(c.id)} onChange={() => toggle(c.id)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{c.company || c.name}</span>
                <span className="block truncate text-xs text-bravio-gray">
                  {c.company ? `${c.name} · ` : ""}
                  {c.regimes.join(", ") || "sem regime"}
                  {c.hasWhatsapp ? "" : " · sem WhatsApp"}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
