"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCampaign } from "@/app/admin/(painel)/automacao/actions";
import { deleteNotice } from "@/app/admin/(painel)/avisos/actions";

const ACTIONS = { notice: deleteNotice, campaign: deleteCampaign };

/** Botão "×" que exclui um aviso ou envio depois de confirmar. */
export function DeleteButton({ kind, id, name, redirectTo }: { kind: keyof typeof ACTIONS; id: string; name: string; redirectTo?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    const what = kind === "notice" ? "o aviso" : "o envio";
    if (!window.confirm(`Excluir ${what} “${name}”? O histórico de envios dele também será apagado. Não dá para desfazer.`)) return;
    setBusy(true);
    const r = await ACTIONS[kind](id);
    setBusy(false);
    if (!r.ok) return window.alert("error" in r && r.error ? r.error : "Não foi possível excluir.");
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={`Excluir ${name}`}
      title="Excluir"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-lg leading-none text-bravio-gray transition hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40"
    >
      ×
    </button>
  );
}
