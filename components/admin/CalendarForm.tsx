"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { MonthCalendarCard } from "@/components/calendar/MonthCalendarCard";
import { MONTHS_PT } from "@/lib/calendar";
import { browserClient } from "@/lib/supabase/browser";
import { saveCalendar } from "@/app/admin/(painel)/calendarios/actions";
import { ObligationAutofill } from "./ObligationAutofill";

type Regime = { id: number; slug: string; name: string; cardTitle: string };
type Period = { id: string; regimeId: number; year: number; month: number };
type Row = { key: string; dueDate: string; name: string };

export type CalendarFormInitial = {
  id: string;
  regimeId: number;
  year: number;
  month: number;
  title: string;
  description: string;
  status: "draft" | "published" | "unpublished";
  obligations: { dueDate: string; name: string }[];
  currentFile: { name: string; isPdf: boolean; url: string | null; version: number } | null;
};

type Props = {
  regimes: Regime[];
  periods: Period[];
  years: number[];
  defaults: { year: number; month: number };
  initial?: CalendarFormInitial;
  /** Nomes de obrigações já usados (ajudam a corrigir a leitura automática). */
  knownNames?: string[];
};

const pad = (n: number) => String(n).padStart(2, "0");
const ACCEPT = ["application/pdf", "image/png", "image/jpeg"];
const MAX = 20 * 1024 * 1024;
let seq = 0;
const newRow = (dueDate = "", name = ""): Row => ({ key: `r${++seq}`, dueDate, name });

export function CalendarForm({ regimes, periods, years, defaults, initial, knownNames = [] }: Props) {
  const router = useRouter();
  const ids = useId();
  const editing = Boolean(initial);

  const [regimeId, setRegimeId] = useState(initial?.regimeId ?? regimes[0]?.id);
  const [year, setYear] = useState(initial?.year ?? defaults.year);
  const [month, setMonth] = useState(initial?.month ?? defaults.month);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [rows, setRows] = useState<Row[]>(
    initial?.obligations.length ? initial.obligations.map((o) => newRow(o.dueDate, o.name)) : [newRow()],
  );
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ text: string; existingId?: string } | null>(null);
  const [busy, setBusy] = useState<null | "upload" | "save">(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => () => void (fileUrl && URL.revokeObjectURL(fileUrl)), [fileUrl]);

  const regime = regimes.find((r) => r.id === regimeId)!;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const duplicate = !editing ? periods.find((p) => p.regimeId === regimeId && p.year === year && p.month === month) : undefined;
  const filled = rows.filter((r) => r.dueDate || r.name.trim());

  const preview = {
    regimeSlug: regime.slug,
    regimeTitle: regime.cardTitle,
    year,
    month,
    obligations: filled.filter((r) => r.dueDate && r.name.trim()).map((r) => ({ dueDate: r.dueDate, name: r.name.trim() })),
  };

  function changePeriod(next: { year?: number; month?: number }) {
    const y = next.year ?? year;
    const m = next.month ?? month;
    if (y !== year || m !== month) {
      // Datas do mês anterior deixam de valer: mantém os nomes, limpa as datas.
      setRows((rs) => rs.map((r) => ({ ...r, dueDate: r.dueDate.startsWith(`${y}-${pad(m)}-`) ? r.dueDate : "" })));
    }
    setYear(y);
    setMonth(m);
  }

  function pickFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!ACCEPT.includes(f.type)) return setError({ text: "Formato não aceito. Envie um PDF, PNG ou JPG." });
    if (f.size > MAX) return setError({ text: "O arquivo precisa ter até 20 MB." });
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFile(f);
    setFileUrl(URL.createObjectURL(f));
  }

  function validate(publish: boolean): string | null {
    if (duplicate) return "Já existe um calendário para esse período.";
    if (!editing && !file) return "Envie o arquivo oficial do calendário.";
    for (const [i, r] of filled.entries()) {
      if (!r.dueDate || !r.name.trim()) return `Vencimento ${i + 1}: preencha a data e o nome.`;
      if (!r.dueDate.startsWith(`${year}-${pad(month)}-`)) return `Vencimento ${i + 1}: a data precisa ser de ${MONTHS_PT[month - 1]} de ${year}.`;
    }
    if (publish && filled.length === 0) return "Informe ao menos um vencimento antes de publicar.";
    if (publish && !file && !initial?.currentFile) return "Envie o arquivo oficial antes de publicar.";
    return null;
  }

  function askSubmit(publish: boolean) {
    const problem = validate(publish);
    if (problem) return setError({ text: problem });
    setError(null);
    if (publish) setConfirming(true);
    else void submit(false);
  }

  async function submit(publish: boolean) {
    setConfirming(false);
    setError(null);
    let upload: { path: string; originalName: string } | undefined;
    try {
      if (file) {
        setBusy("upload");
        const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
        const path = `${regime.slug}/${year}/${pad(month)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await browserClient()
          .storage.from("calendars")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw new Error("Não foi possível enviar o arquivo. Verifique a conexão e tente de novo.");
        upload = { path, originalName: file.name };
      }
      setBusy("save");
      const res = await saveCalendar({
        id: initial?.id,
        regimeId,
        year,
        month,
        title,
        description,
        note,
        publish,
        upload,
        obligations: filled.map((r) => ({ dueDate: r.dueDate, name: r.name })),
      });
      if (!res.ok) {
        setError({ text: res.error, existingId: res.existingId });
        return;
      }
      router.push(`/admin/calendarios/${res.id}?ok=${publish ? "publicado" : "salvo"}`);
      router.refresh();
    } catch (e) {
      setError({ text: e instanceof Error ? e.message : "Algo deu errado. Tente novamente." });
    } finally {
      setBusy(null);
    }
  }

  const input =
    "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac disabled:opacity-50";

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
      <form
        className="space-y-7"
        onSubmit={(e) => {
          e.preventDefault();
          askSubmit(true);
        }}
      >
        <Step n={1} title="Período">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="text-sm text-bravio-gray">Regime tributário</span>
              <select className={input} value={regimeId} disabled={editing} onChange={(e) => setRegimeId(Number(e.target.value))}>
                {regimes.map((r) => (
                  <option key={r.id} value={r.id} className="bg-bravio-night">
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-sm text-bravio-gray">Mês</span>
              <select className={input} value={month} disabled={editing} onChange={(e) => changePeriod({ month: Number(e.target.value) })}>
                {MONTHS_PT.map((m, i) => (
                  <option key={m} value={i + 1} className="bg-bravio-night">
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-sm text-bravio-gray">Ano</span>
              <select className={input} value={year} disabled={editing} onChange={(e) => changePeriod({ year: Number(e.target.value) })}>
                {years.map((y) => (
                  <option key={y} value={y} className="bg-bravio-night">
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {duplicate && (
            <p className="mt-3 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              Já existe um calendário para esse período.{" "}
              <Link href={`/admin/calendarios/${duplicate.id}`} className="font-semibold underline">
                Abrir para editar ou substituir o arquivo
              </Link>
            </p>
          )}
        </Step>

        <Step n={2} title={editing ? "Arquivo oficial" : "Arquivo oficial (PDF ou imagem)"}>
          {initial?.currentFile && !file && (
            <p className="mb-3 text-sm text-white/70">
              Atual: <span className="font-medium text-white">{initial.currentFile.name}</span> (versão {initial.currentFile.version}).
              Enviar outro arquivo cria uma nova versão e guarda a anterior no histórico.
            </p>
          )}
          {editing && !initial?.currentFile && !file && (
            <p className="mb-3 text-sm text-amber-200">Este calendário ainda não tem arquivo oficial.</p>
          )}
          <label
            htmlFor={`${ids}-file`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pickFile(e.dataTransfer.files[0]);
            }}
            className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-white/20 p-4 transition hover:border-bravio-lilac/60"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-bravio-violet/25 text-xl text-bravio-lilac">↑</span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{file ? file.name : editing ? "Substituir arquivo" : "Escolher ou arrastar arquivo"}</span>
              <span className="block text-xs text-bravio-gray">
                {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · clique para trocar` : "PDF, PNG ou JPG até 20 MB"}
              </span>
            </span>
            <input
              id={`${ids}-file`}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </label>
          {file && editing && (
            <label className="mt-3 block">
              <span className="text-sm text-bravio-gray">Motivo da substituição (opcional)</span>
              <input className={input} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: correção da data do ICMS" />
            </label>
          )}
        </Step>

        <Step n={3} title="Vencimentos do mês">
          <ObligationAutofill
            year={year}
            month={month}
            knownNames={knownNames}
            file={file}
            currentFileUrl={initial?.currentFile?.url ?? null}
            hasRows={filled.length > 0}
            onApply={(items, how) => {
              const add = items.map((i) => newRow(i.dueDate, i.name));
              setRows((rs) => {
                const keep = how === "append" ? rs.filter((r) => r.dueDate || r.name.trim()) : [];
                const merged = [...keep, ...add].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
                return merged.length ? merged : [newRow()];
              });
            }}
          />
          <p className="mb-3 text-sm text-white/60">Confira as datas e obrigações com o arquivo oficial. Só esses dias recebem o círculo roxo.</p>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={r.key} className="grid grid-cols-[9.5rem_minmax(0,1fr)_2.75rem] gap-2">
                <input
                  type="date"
                  aria-label={`Data do vencimento ${i + 1}`}
                  className={`${input} mt-0 px-3`}
                  min={`${year}-${pad(month)}-01`}
                  max={`${year}-${pad(month)}-${pad(lastDay)}`}
                  value={r.dueDate}
                  onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, dueDate: e.target.value } : x)))}
                />
                <input
                  aria-label={`Obrigação ${i + 1}`}
                  className={`${input} mt-0`}
                  placeholder="Ex.: INSS e FGTS"
                  maxLength={120}
                  value={r.name}
                  onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
                />
                <button
                  type="button"
                  aria-label={`Remover vencimento ${i + 1}`}
                  className="min-h-12 rounded-2xl border border-white/10 text-bravio-gray hover:border-red-300/50 hover:text-red-200"
                  onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [newRow()]))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="mt-3 min-h-11 text-sm font-semibold text-bravio-lilac" onClick={() => setRows((rs) => [...rs, newRow()])}>
            + Adicionar vencimento
          </button>
        </Step>

        <Step n={4} title="Título e descrição (opcional)">
          <input className={input} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Título interno" aria-label="Título" />
          <textarea
            className={`${input} mt-2 min-h-24 py-3`}
            value={description}
            maxLength={1000}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Observações sobre este calendário"
            aria-label="Descrição"
          />
        </Step>

        {error && (
          <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">
            {error.text}{" "}
            {error.existingId && (
              <Link href={`/admin/calendarios/${error.existingId}`} className="font-semibold underline">
                Abrir calendário existente
              </Link>
            )}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy !== null || Boolean(duplicate)}
            className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold transition hover:-translate-y-0.5 disabled:opacity-50"
          >
            {busy === "upload" ? "Enviando arquivo…" : busy === "save" ? "Salvando…" : "Revisar e publicar"}
          </button>
          <button
            type="button"
            disabled={busy !== null || Boolean(duplicate)}
            onClick={() => askSubmit(false)}
            className="min-h-12 rounded-full border border-white/15 px-6 font-semibold transition hover:border-white/40 disabled:opacity-50"
          >
            {initial?.status === "published" ? "Salvar alterações" : "Salvar rascunho"}
          </button>
        </div>
        {initial?.status === "published" && (
          <p className="text-xs text-bravio-gray">Este calendário está publicado: salvar alterações já atualiza a área pública.</p>
        )}
      </form>

      <div className="space-y-6 xl:sticky xl:top-8 xl:self-start">
        <div>
          <p className="mb-3 text-sm font-semibold text-bravio-lilac">Prévia — como o cliente vai ver</p>
          <MonthCalendarCard calendar={preview} />
        </div>
        {(fileUrl || initial?.currentFile?.url) && (
          <div>
            <p className="mb-3 text-sm font-semibold text-bravio-lilac">{file ? "Arquivo selecionado" : "Arquivo oficial atual"}</p>
            <FilePreview url={(fileUrl ?? initial?.currentFile?.url)!} isPdf={file ? file.type === "application/pdf" : Boolean(initial?.currentFile?.isPdf)} />
          </div>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby={`${ids}-confirm`}>
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-bravio-night p-7">
            <h2 id={`${ids}-confirm`} className="text-xl font-semibold">
              Confirmar publicação
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              {regime.name} — {MONTHS_PT[month - 1]} de {year}
              <br />
              {filled.length} {filled.length === 1 ? "vencimento" : "vencimentos"}
              {file ? ` · arquivo ${file.name}` : ""}
            </p>
            {file && initial?.currentFile && (
              <p className="mt-3 text-sm text-bravio-lilac">
                Vai substituir a versão {initial.currentFile.version}, que continua guardada no histórico.
              </p>
            )}
            <p className="mt-3 text-sm text-white/60">O calendário fica disponível na área pública assim que você confirmar.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button autoFocus onClick={() => submit(true)} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold">
                Publicar agora
              </button>
              <button onClick={() => setConfirming(false)} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold">
                Voltar e revisar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-semibold text-bravio-lilac">
        {n}. {title}
      </legend>
      {children}
    </fieldset>
  );
}

function FilePreview({ url, isPdf }: { url: string; isPdf: boolean }) {
  return isPdf ? (
    <iframe src={url} title="Prévia do arquivo" className="h-[32rem] w-full rounded-2xl border border-white/10 bg-white" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="Prévia do arquivo enviado" className="w-full rounded-2xl border border-white/10" />
  );
}
