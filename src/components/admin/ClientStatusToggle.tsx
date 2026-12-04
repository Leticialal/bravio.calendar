"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setClientStatus } from "@/app/admin/(painel)/clientes/actions";

export function ClientStatusToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setClientStatus(id, !active);
            if (!r.ok) setError(r.error ?? "Erro");
            else router.refresh();
          })
        }
        className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-semibold transition hover:border-white/40 disabled:opacity-50"
      >
        {pending ? "…" : active ? "Desativar" : "Ativar"}
      </button>
      {error && <span className="text-xs text-red-300">{error}</span>}
    </span>
  );
}
