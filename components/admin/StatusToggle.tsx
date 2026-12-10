"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setCalendarStatus } from "@/app/admin/(painel)/calendarios/actions";

export function StatusToggle({ id, published, compact }: { id: string; published: boolean; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  function run() {
    setAsking(false);
    setError(null);
    start(async () => {
      const res = await setCalendarStatus(id, !published);
      if (!res.ok) setError(res.error ?? "Não foi possível alterar.");
      else router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      {asking ? (
        <span className="inline-flex items-center gap-2 text-sm">
          <span className="text-white/70">{published ? "Tirar da área pública?" : "Publicar agora?"}</span>
          <button onClick={run} className="min-h-10 rounded-full bg-white px-3 font-semibold text-bravio-night">
            Sim
          </button>
          <button onClick={() => setAsking(false)} className="min-h-10 px-2 text-bravio-gray">
            Não
          </button>
        </span>
      ) : (
        <button
          disabled={pending}
          onClick={() => setAsking(true)}
          className={`min-h-10 rounded-full px-4 text-sm font-semibold transition disabled:opacity-50 ${
            published ? "border border-white/15 hover:border-white/40" : "bg-bravio-violet"
          } ${compact ? "" : "min-h-11 px-5"}`}
        >
          {pending ? "Salvando…" : published ? "Despublicar" : "Publicar"}
        </button>
      )}
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-red-300">
          {error}
        </span>
      )}
    </span>
  );
}
