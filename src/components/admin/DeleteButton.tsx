"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCampaign } from "@/app/admin/(painel)/automacao/actions";
import { deleteNotice } from "@/app/admin/(painel)/avisos/actions";
import { deleteClient } from "@/app/admin/(painel)/clientes/actions";

const ACTIONS = { notice: deleteNotice, campaign: deleteCampaign, client: deleteClient };
const WHAT = { notice: "o aviso", campaign: "o envio", client: "o cliente" };
const DETAIL = {
  notice: "O histórico de envios dele também será apagado.",
  campaign: "O histórico de envios dele também será apagado.",
  client: "Ele sai de todas as listas e não recebe mais nada. O histórico de envios continua registrado.",
};

/** Botão "×" que exclui um aviso, envio ou cliente depois de confirmar num popup. */
export function DeleteButton({ kind, id, name, redirectTo }: { kind: keyof typeof ACTIONS; id: string; name: string; redirectTo?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const r = await ACTIONS[kind](id);
    setBusy(false);
    if (!r.ok) return setError(("error" in r && r.error) || "Não foi possível excluir.");
    setOpen(false);
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Excluir ${name}`}
        title="Excluir"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-lg leading-none text-bravio-gray transition hover:bg-red-500/15 hover:text-red-300"
      >
        ×
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`del-${id}`}
          onClick={(e) => e.target === e.currentTarget && !busy && setOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && !busy && setOpen(false)}
        >
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-bravio-night p-7 text-left text-white">
            <h2 id={`del-${id}`} className="text-xl font-semibold">
              Tem certeza que deseja excluir {WHAT[kind]}?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/80">“{name}”</p>
            <p className="mt-2 text-sm leading-relaxed text-white/60">{DETAIL[kind]} Não dá para desfazer.</p>
            {error && <p role="alert" className="mt-3 rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" onClick={confirm} disabled={busy} className="min-h-11 rounded-full bg-red-500 px-5 font-semibold text-white disabled:opacity-50">
                {busy ? "Excluindo…" : "Sim, excluir"}
              </button>
              <button type="button" autoFocus onClick={() => setOpen(false)} disabled={busy} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
