"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteList, saveList } from "@/app/admin/(painel)/avisos/actions";
import { ClientPicker, type PickerClient } from "./ClientPicker";

type List = { id: string; name: string; clientIds: string[] };

export function ListManager({ lists, clients }: { lists: List[]; clients: PickerClient[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<List | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";

  if (editing) {
    return (
      <form
        className="space-y-4 rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveList({ id: editing.id || undefined, name: editing.name, clientIds: editing.clientIds });
            if (!r.ok) return setMsg({ ok: false, text: r.error });
            setMsg({ ok: true, text: "Lista salva." });
            setEditing(null);
            router.refresh();
          });
        }}
      >
        <h2 className="text-lg font-semibold">{editing.id ? "Editar lista" : "Nova lista"}</h2>
        <label className="block">
          <span className="text-sm text-bravio-gray">Nome</span>
          <input className={input} value={editing.name} maxLength={80} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Ex.: FEEF/FAIN" />
        </label>
        <ClientPicker clients={clients} selected={editing.clientIds} onChange={(ids) => setEditing({ ...editing, clientIds: ids })} />
        {msg && !msg.ok && <p role="alert" className="text-sm text-red-300">{msg.text}</p>}
        <div className="flex gap-2">
          <button disabled={pending} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold disabled:opacity-50">{pending ? "Salvando…" : "Salvar lista"}</button>
          <button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold">Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <button onClick={() => { setMsg(null); setEditing({ id: "", name: "", clientIds: [] }); }} className="min-h-11 rounded-full bg-bravio-violet px-5 text-sm font-semibold">
        + Nova lista
      </button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
      <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.03]">
        {lists.length === 0 ? (
          <p className="p-8 text-center text-sm text-white/60">Nenhuma lista ainda. Crie uma para avisos que valem só para algumas empresas, como FEEF/FAIN.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {lists.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                <span>
                  <span className="font-semibold">{l.name}</span>
                  <span className="block text-sm text-white/60">{l.clientIds.length} {l.clientIds.length === 1 ? "empresa" : "empresas"}</span>
                </span>
                <span className="flex items-center gap-2">
                  <button onClick={() => { setMsg(null); setEditing(l); }} className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-semibold">Editar</button>
                  {confirmDelete === l.id ? (
                    <>
                      <span className="text-sm text-white/70">Apagar?</span>
                      <button
                        disabled={pending}
                        onClick={() => start(async () => { const r = await deleteList(l.id); setMsg(r.ok ? { ok: true, text: "Lista apagada." } : { ok: false, text: r.error }); setConfirmDelete(null); router.refresh(); })}
                        className="min-h-10 rounded-full bg-white px-3 text-sm font-semibold text-bravio-night"
                      >
                        Sim
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className="min-h-10 px-2 text-sm text-bravio-gray">Não</button>
                    </>
                  ) : (
                    <button onClick={() => setConfirmDelete(l.id)} className="min-h-10 px-3 text-sm text-bravio-gray hover:text-red-200">Apagar</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
