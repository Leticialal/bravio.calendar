"use client";

import { useState } from "react";
import { parseObligationsText, type ParseResult } from "@/lib/obligation-text";

type Props = {
  year: number;
  month: number;
  knownNames: string[];
  file: File | null;
  currentFileUrl: string | null;
  hasRows: boolean;
  onApply: (items: { dueDate: string; name: string }[], mode: "replace" | "append") => void;
};

const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Preenche os vencimentos a partir de um texto colado ou da leitura do arquivo do calendário. */
export function ObligationAutofill({ year, month, knownNames, file, currentFileUrl, hasRows, onApply }: Props) {
  const [mode, setMode] = useState<null | "text">(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [source, setSource] = useState<"texto" | "arquivo">("texto");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canRead = Boolean(file || currentFileUrl);

  function fromText() {
    setError(null);
    setSource("texto");
    setResult(parseObligationsText(text, year, month, knownNames));
  }

  async function fromFile() {
    setError(null);
    setResult(null);
    setSource("arquivo");
    try {
      const { readCalendarText } = await import("@/lib/ocr-client");
      const raw = await readCalendarText(file ?? currentFileUrl!, (label, pct) => setStatus(pct !== undefined ? `${label} ${pct}%` : label));
      setText(raw);
      setResult(parseObligationsText(raw, year, month, knownNames));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally {
      setStatus(null);
    }
  }

  function apply(how: "replace" | "append") {
    if (!result) return;
    onApply(result.found, how);
    setResult(null);
    setMode(null);
    setText("");
  }

  return (
    <div className="mb-4 rounded-2xl border border-bravio-violet/40 bg-bravio-violet/10 p-4">
      <p className="text-sm font-semibold">Preencher automaticamente</p>
      <p className="mt-0.5 text-xs text-white/60">As datas encontradas vão para a lista abaixo para você conferir. Nada é salvo sem sua revisão.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canRead || status !== null}
          onClick={fromFile}
          title={canRead ? undefined : "Envie o arquivo no passo 2 primeiro"}
          className="min-h-10 rounded-full bg-white px-4 text-sm font-semibold text-bravio-night disabled:opacity-40"
        >
          Ler datas do arquivo
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === "text" ? null : "text")}
          className="min-h-10 rounded-full border border-white/20 px-4 text-sm font-semibold hover:border-white/40"
        >
          Colar texto
        </button>
      </div>
      {!canRead && <p className="mt-2 text-xs text-bravio-gray">Para ler do arquivo, escolha o arquivo no passo 2.</p>}

      {mode === "text" && (
        <div className="mt-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            aria-label="Texto com os vencimentos"
            placeholder={"Uma obrigação por linha, por exemplo:\n09/12 ICMS ST Entrada\n15/12 - ICMS Fronteira\nDia 18: INSS e FGTS"}
            className="block w-full rounded-2xl border border-white/10 bg-black/35 p-3 text-base outline-none focus:border-bravio-lilac"
          />
          <button type="button" onClick={fromText} disabled={!text.trim()} className="mt-2 min-h-10 rounded-full bg-bravio-violet px-4 text-sm font-semibold disabled:opacity-40">
            Identificar datas
          </button>
        </div>
      )}

      {status && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-white/80">
          <span className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-4 rounded-xl bg-black/30 p-3">
          {result.found.length === 0 ? (
            <p className="text-sm text-amber-200">
              Não encontramos datas deste mês {source === "arquivo" ? "no arquivo" : "no texto"}.{" "}
              {source === "arquivo" && "Você pode usar “Colar texto” ou preencher manualmente."}
            </p>
          ) : (
            <>
              <p className="text-sm font-semibold">
                {result.found.length} {result.found.length === 1 ? "vencimento encontrado" : "vencimentos encontrados"}
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {result.found.map((f) => (
                  <li key={f.dueDate + f.name} className="grid grid-cols-[3.5rem_1fr] gap-2">
                    <span className="tabular-nums text-bravio-lilac">{fmt(f.dueDate)}</span>
                    <span className="uppercase">{f.name}</span>
                  </li>
                ))}
              </ul>
              {source === "arquivo" && <p className="mt-2 text-xs text-amber-200">Leitura automática: confira os nomes com o arquivo, ela pode errar letras.</p>}
            </>
          )}
          {result.otherPeriod.length > 0 && (
            <p className="mt-2 text-xs text-bravio-gray">
              Ignoramos {result.otherPeriod.length} {result.otherPeriod.length === 1 ? "data de outro mês" : "datas de outro mês"}:{" "}
              {result.otherPeriod.map((o) => o.date).join(", ")}.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {result.found.length > 0 && (
              <>
                <button type="button" onClick={() => apply("replace")} className="min-h-10 rounded-full bg-bravio-violet px-4 text-sm font-semibold">
                  {hasRows ? "Substituir a lista" : "Usar estas datas"}
                </button>
                {hasRows && (
                  <button type="button" onClick={() => apply("append")} className="min-h-10 rounded-full border border-white/20 px-4 text-sm font-semibold">
                    Adicionar à lista
                  </button>
                )}
              </>
            )}
            <button type="button" onClick={() => setResult(null)} className="min-h-10 px-3 text-sm text-bravio-gray hover:text-white">
              Descartar
            </button>
            {source === "arquivo" && text && (
              <button type="button" onClick={() => setMode("text")} className="min-h-10 px-3 text-sm text-bravio-gray hover:text-white">
                Ver texto lido
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
