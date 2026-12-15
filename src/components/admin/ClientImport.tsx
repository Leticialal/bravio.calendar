"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { importClients } from "@/app/admin/(painel)/clientes/actions";
import { formatWhatsapp, readImport, TEMPLATE_CSV, type ParsedImport } from "@/lib/clients";

const REGIME_PT = { "simples-nacional": "Simples Nacional", "lucro-real-presumido": "Lucro Real e Presumido", mei: "MEI" } as const;

export function ClientImport() {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ inserted: number; updated: number; skipped: number } | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);

  async function pick(file: File | undefined) {
    setError(null);
    setDone(null);
    setParsed(null);
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) {
      return setError("Envie um arquivo .csv. No Excel ou Google Sheets: Arquivo → Salvar como / Fazer download → CSV.");
    }
    if (file.size > 5 * 1024 * 1024) return setError("O arquivo precisa ter até 5 MB.");
    const buf = await file.arrayBuffer();
    // Excel em português costuma salvar CSV em Windows-1252; se não for UTF-8 válido, lê como 1252.
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf);
    }
    setFileName(file.name);
    setParsed(readImport(text));
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-clientes-bravio.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const valid = parsed?.rows.filter((r) => r.errors.length === 0) ?? [];
  const invalid = parsed?.rows.filter((r) => r.errors.length > 0) ?? [];
  const warned = parsed?.rows.filter((r) => r.errors.length === 0 && r.warnings.length > 0) ?? [];
  const shown = (parsed?.rows ?? []).filter((r) => !onlyProblems || r.errors.length || r.warnings.length);

  async function confirm() {
    if (!parsed || valid.length === 0) return;
    setBusy(true);
    setError(null);
    const res = await importClients({
      fileName,
      rows: valid.map((r) => ({ name: r.name, company: r.company, email: r.email, whatsapp: r.whatsapp, regimes: r.regimes })),
      skipped: invalid.length,
      errors: invalid.map((r) => ({ line: r.line, message: r.errors.join("; ") })),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res);
    setParsed(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6">
        <h2 className="font-semibold">1. Prepare a planilha</h2>
        <p className="mt-1 text-sm text-white/65">
          Colunas: <b>nome</b>, <b>empresa</b>, <b>email</b>, <b>whatsapp</b> e <b>regime</b>. No regime vale escrever “Simples”, “Simples Nacional”,
          “Lucro Real”, “Lucro Presumido” ou “Lucro Real e Presumido”; para os dois, separe por vírgula. Empresa e WhatsApp são opcionais.
        </p>
        <button onClick={downloadTemplate} className="mt-4 min-h-11 rounded-full border border-white/15 px-5 text-sm font-semibold hover:border-white/40">
          Baixar planilha modelo (.csv)
        </button>
      </div>

      <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6">
        <h2 className="font-semibold">2. Envie o arquivo CSV</h2>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void pick(e.dataTransfer.files[0]);
          }}
          className="mt-3 flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-white/20 p-4 hover:border-bravio-lilac/60"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-bravio-violet/25 text-xl text-bravio-lilac">↑</span>
          <span>
            <span className="block font-medium">{fileName || "Escolher ou arrastar o arquivo .csv"}</span>
            <span className="block text-xs text-bravio-gray">Nada é salvo antes da sua confirmação.</span>
          </span>
          <input type="file" accept=".csv,text/csv,.txt" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {done && (
        <div role="status" className="rounded-[1.5rem] bg-emerald-400/10 p-5 text-emerald-100">
          <p className="font-semibold">Importação concluída</p>
          <p className="mt-1 text-sm">
            {done.inserted} {done.inserted === 1 ? "cliente novo" : "clientes novos"} · {done.updated} {done.updated === 1 ? "atualizado" : "atualizados"} ·{" "}
            {done.skipped} {done.skipped === 1 ? "linha ignorada" : "linhas ignoradas"}
          </p>
          <Link href="/admin/clientes" className="mt-3 inline-block text-sm font-semibold underline">
            Ver lista de clientes
          </Link>
        </div>
      )}

      {parsed && parsed.missingColumns.length > 0 && (
        <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">
          Não encontramos as colunas: <b>{parsed.missingColumns.join(", ")}</b>. Colunas no arquivo: {parsed.columns.join(", ") || "nenhuma"}. Use a planilha modelo como base.
        </p>
      )}

      {parsed && parsed.missingColumns.length === 0 && (
        <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">3. Confira e confirme</h2>
            <label className="flex items-center gap-2 text-sm text-white/70">
              <input type="checkbox" className="accent-[#7137C8]" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
              Mostrar só linhas com problema
            </label>
          </div>
          <p className="mt-2 text-sm">
            <span className="text-emerald-300">{valid.length} prontas para importar</span>
            {invalid.length > 0 && <span className="text-red-300"> · {invalid.length} com erro (serão ignoradas)</span>}
            {warned.length > 0 && <span className="text-amber-200"> · {warned.length} com aviso</span>}
          </p>

          <div className="mt-4 max-h-[28rem] overflow-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="sticky top-0 bg-bravio-night text-xs text-bravio-gray">
                <tr>
                  <th className="px-3 py-2 font-medium">Linha</th>
                  <th className="px-3 py-2 font-medium">Nome / empresa</th>
                  <th className="px-3 py-2 font-medium">E-mail / WhatsApp</th>
                  <th className="px-3 py-2 font-medium">Regime</th>
                  <th className="px-3 py-2 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 500).map((r) => (
                  <tr key={r.line} className={`border-t border-white/5 align-top ${r.errors.length ? "bg-red-400/[0.06]" : ""}`}>
                    <td className="px-3 py-2 tabular-nums text-bravio-gray">{r.line}</td>
                    <td className="px-3 py-2">
                      {r.name || "—"}
                      <span className="block text-xs text-bravio-gray">{r.company}</span>
                    </td>
                    <td className="px-3 py-2">
                      {r.email || "—"}
                      <span className="block text-xs text-bravio-gray">{formatWhatsapp(r.whatsapp)}</span>
                    </td>
                    <td className="px-3 py-2">{r.regimes.map((x) => REGIME_PT[x]).join(", ") || "—"}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.errors.length ? (
                        <span className="text-red-300">{r.errors.join("; ")}</span>
                      ) : r.warnings.length ? (
                        <span className="text-amber-200">{r.warnings.join("; ")}</span>
                      ) : (
                        <span className="text-emerald-300">OK</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length > 500 && <p className="mt-2 text-xs text-bravio-gray">Mostrando as primeiras 500 linhas da prévia.</p>}

          <p className="mt-4 text-xs text-bravio-gray">
            E-mails que já existem no cadastro têm os dados atualizados e ganham os regimes da planilha (nenhum regime é removido).
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={confirm}
              disabled={busy || valid.length === 0}
              className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold transition hover:-translate-y-0.5 disabled:opacity-50"
            >
              {busy ? "Importando…" : `Importar ${valid.length} ${valid.length === 1 ? "cliente" : "clientes"}`}
            </button>
            <button
              onClick={() => {
                setParsed(null);
                setFileName("");
              }}
              className="min-h-12 rounded-full border border-white/15 px-6 font-semibold hover:border-white/40"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
