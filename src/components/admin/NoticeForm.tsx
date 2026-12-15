"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { createNotice } from "@/app/admin/(painel)/avisos/actions";
import { browserClient } from "@/lib/supabase/browser";
import { ClientPicker, type PickerClient } from "./ClientPicker";

export type UpcomingObligation = { key: string; label: string; name: string; dueDate: string; regimeId: number };

type Audience = "regime" | "clients" | "list" | "test";

const DEFAULT_MESSAGE = "Fique atento ao prazo para evitar multas e juros. Qualquer dúvida, fale com a equipe Bravio.";
const br = (iso: string) => iso.split("-").reverse().join("/");

export function NoticeForm({
  regimes,
  lists,
  clients,
  obligations,
  whatsappReady,
  staffEmail,
  regimeCounts,
}: {
  regimes: { id: number; name: string }[];
  lists: { id: string; name: string; count: number }[];
  clients: PickerClient[];
  obligations: UpcomingObligation[];
  whatsappReady: boolean;
  staffEmail: string;
  regimeCounts: Record<number, number>;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"vencimento" | "comunicado" | "outro">("vencimento");
  const [customLabel, setCustomLabel] = useState("");
  const label = kind === "vencimento" ? "Aviso de vencimento" : kind === "comunicado" ? "Comunicado" : customLabel.trim() || "Comunicado";
  const artLabel = useDeferredValue(label);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [dueDate, setDueDate] = useState("");
  const [sendLocal, setSendLocal] = useState("");
  const [channels, setChannels] = useState<("email" | "whatsapp")[]>(["email"]);
  const [manualWhatsapp, setManualWhatsapp] = useState(false);
  const [audience, setAudience] = useState<Audience>("regime");
  const [regimeId, setRegimeId] = useState(regimes[0]?.id);
  const [listId, setListId] = useState(lists[0]?.id ?? "");
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [saveList, setSaveList] = useState(false);
  const [listName, setListName] = useState("");
  const [testEmails, setTestEmails] = useState(staffEmail);
  const [testWhatsapps, setTestWhatsapps] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => void (fileUrl && URL.revokeObjectURL(fileUrl)), [fileUrl]);

  function applyObligation(key: string) {
    const o = obligations.find((x) => x.key === key);
    if (!o) return;
    setTitle(o.name);
    setDueDate(o.dueDate);
    setSendLocal(`${o.dueDate}T08:00`);
    setAudience("regime");
    setRegimeId(o.regimeId);
  }

  function pick(f?: File) {
    setError(null);
    if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type)) return setError("A arte precisa ser PNG ou JPG.");
    if (f.size > 20 * 1024 * 1024) return setError("A imagem precisa ter até 20 MB.");
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFile(f);
    setFileUrl(URL.createObjectURL(f));
  }

  const toggleChannel = (c: "email" | "whatsapp") => setChannels((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  const reach =
    audience === "regime"
      ? (regimeCounts[regimeId ?? 0] ?? 0)
      : audience === "list"
        ? (lists.find((l) => l.id === listId)?.count ?? 0)
        : audience === "clients"
          ? clientIds.length
          : 0;

  function review(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !message.trim()) return setError("Preencha o título e a mensagem.");
    if (!sendLocal) return setError("Escolha a data e o horário do envio.");
    if (channels.length === 0 && !manualWhatsapp) return setError("Escolha ao menos um canal.");
    if (audience === "clients" && clientIds.length === 0) return setError("Escolha ao menos uma empresa.");
    if (audience === "clients" && saveList && !listName.trim()) return setError("Dê um nome para a lista.");
    if (audience === "list" && !listId) return setError("Escolha uma lista.");
    if (audience === "test") void submit();
    else setConfirming(true);
  }

  async function submit() {
    setConfirming(false);
    setBusy(true);
    setError(null);
    try {
      let imageUploadPath: string | undefined;
      if (file) {
        const ext = file.type === "image/png" ? "png" : "jpg";
        imageUploadPath = `avisos/tmp/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await browserClient().storage.from("calendars").upload(imageUploadPath, file, { contentType: file.type });
        if (upErr) throw new Error("Não foi possível enviar a imagem.");
      }
      const r = await createNotice({
        title,
        label,
        message,
        dueDate,
        sendLocal,
        channels,
        manualWhatsapp,
        audience,
        regimeId,
        listId: audience === "list" ? listId : undefined,
        clientIds: audience === "clients" ? clientIds : undefined,
        saveListName: audience === "clients" && saveList ? listName : undefined,
        testEmails,
        testWhatsapps,
        imageUploadPath,
      });
      if (!r.ok) return setError(r.error);
      router.push(r.manualOnly ? `/admin/avisos/${r.id}/whatsapp` : `/admin/avisos/${r.id}?novo=1`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo deu errado.");
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1.5 block min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base outline-none focus:border-bravio-lilac";
  const radio = (v: Audience, label: string, text: string) => (
    <label className={`cursor-pointer rounded-2xl border p-4 transition ${audience === v ? "border-bravio-violet bg-bravio-violet/15" : "border-white/10 hover:border-white/30"}`}>
      <span className="flex items-center gap-2 font-medium">
        <input type="radio" name="audience" className="accent-[#7137C8]" checked={audience === v} onChange={() => setAudience(v)} />
        {label}
      </span>
      <span className="mt-1 block text-xs text-white/60">{text}</span>
    </label>
  );
  const firstName = "Maria";

  return (
    <form onSubmit={review} className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-7">
        {obligations.length > 0 && (
          <label className="block rounded-2xl border border-bravio-violet/40 bg-bravio-violet/10 p-4">
            <span className="text-sm font-semibold">Usar um vencimento do calendário (opcional)</span>
            <select className={input} defaultValue="" onChange={(e) => applyObligation(e.target.value)}>
              <option value="" className="bg-bravio-night">Escolher…</option>
              {obligations.map((o) => (
                <option key={o.key} value={o.key} className="bg-bravio-night">{o.label}</option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-white/60">Preenche título, data, horário (8h do dia) e o regime. Você pode ajustar tudo.</span>
          </label>
        )}

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-bravio-lilac">1. Conteúdo</legend>
          <div>
            <span className="text-sm text-bravio-gray">Tipo de aviso (texto que aparece na arte e no e-mail)</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {([["vencimento", "Aviso de vencimento"], ["comunicado", "Comunicado"], ["outro", "Outro texto"]] as const).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setKind(k);
                    // A mensagem padrão fala de prazo: só faz sentido no aviso de vencimento
                    if (k !== "vencimento" && message === DEFAULT_MESSAGE) setMessage("");
                    if (k === "vencimento" && !message.trim()) setMessage(DEFAULT_MESSAGE);
                  }}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${kind === k ? "border-bravio-violet bg-bravio-violet/20" : "border-white/10 hover:border-white/30"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {kind === "outro" && (
              <input className={input} value={customLabel} maxLength={40} onChange={(e) => setCustomLabel(e.target.value)} placeholder="Ex.: Recesso de fim de ano" />
            )}
          </div>
          <label className="block">
            <span className="text-sm text-bravio-gray">{kind === "vencimento" ? "Título (obrigação)" : "Título"}</span>
            <input className={input} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "vencimento" ? "Ex.: FEEF / FAIN" : "Ex.: Horário de atendimento no feriado"} />
          </label>
          <label className="block">
            <span className="text-sm text-bravio-gray">Mensagem</span>
            <textarea className={`${input} min-h-28 py-3`} value={message} maxLength={900} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="text-sm text-bravio-gray">Data do vencimento{kind === "vencimento" ? "" : " (opcional)"}</span>
              <input className={input} type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); if (!sendLocal && e.target.value) setSendLocal(`${e.target.value}T08:00`); }} />
            </label>
            <label>
              <span className="text-sm text-bravio-gray">Enviar em (horário de Brasília)</span>
              <input className={input} type="datetime-local" value={sendLocal} onChange={(e) => setSendLocal(e.target.value)} />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-white/20 p-4 hover:border-bravio-lilac/60">
            {fileUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl} alt="" className="h-14 w-24 rounded-lg object-cover" />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-xl bg-bravio-violet/25 text-xl text-bravio-lilac">↑</span>
            )}
            <span>
              <span className="block font-medium">{file ? file.name : "Arte do aviso (opcional)"}</span>
              <span className="block text-xs text-bravio-gray">{file ? "Clique para trocar a arte." : `PNG ou JPG. Sem arte, usamos a imagem padrão da Bravio com o texto “${label}”.`}</span>
            </span>
            <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {file && (
            <button
              type="button"
              onClick={() => {
                if (fileUrl) URL.revokeObjectURL(fileUrl);
                setFile(null);
                setFileUrl(null);
              }}
              className="min-h-10 text-sm font-semibold text-bravio-lilac hover:underline"
            >
              Remover arte (usar a imagem padrão da Bravio)
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-bravio-lilac">2. Canais</legend>
          <div className="flex flex-wrap gap-2">
            <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 ${channels.includes("email") ? "border-bravio-violet bg-bravio-violet/15" : "border-white/10"}`}>
              <input type="checkbox" className="size-4 accent-[#7137C8]" checked={channels.includes("email")} onChange={() => toggleChannel("email")} />
              E-mail
            </label>
            <label className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 ${whatsappReady ? "cursor-pointer" : "opacity-50"} ${channels.includes("whatsapp") ? "border-bravio-violet bg-bravio-violet/15" : "border-white/10"}`}>
              <input type="checkbox" disabled={!whatsappReady} className="size-4 accent-[#7137C8]" checked={channels.includes("whatsapp")} onChange={() => toggleChannel("whatsapp")} />
              WhatsApp automático
            </label>
          </div>
          <label className={`mt-2 flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 ${manualWhatsapp ? "border-[#25D366] bg-[#25D366]/10" : "border-white/10"}`}>
            <input type="checkbox" className="mt-1 size-4 accent-[#25D366]" checked={manualWhatsapp} onChange={(e) => setManualWhatsapp(e.target.checked)} />
            <span>
              <span className="block">WhatsApp manual</span>
              <span className="block text-xs text-white/60">Abre uma lista com um botão por cliente que abre o seu WhatsApp com a mensagem pronta. Se o envio for programado, a equipe recebe um e-mail de lembrete no dia e hora escolhidos. Não precisa da Meta.</span>
            </span>
          </label>
          {!whatsappReady && (
            <p className="mt-2 text-xs text-bravio-gray">
              O WhatsApp automático (API oficial) ainda não está configurado. <Link href="/admin/configuracoes#whatsapp" className="font-semibold text-bravio-lilac">Configurar</Link>
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-bravio-lilac">3. Quem recebe</legend>
          <div className="grid gap-2 md:grid-cols-2">
            {radio("regime", "Todos de um regime", "Todos os clientes ativos do regime escolhido.")}
            {radio("clients", "Empresas escolhidas", "Marque as empresas uma a uma (e salve como lista, se quiser).")}
            {radio("list", "Lista salva", lists.length ? "Uma lista criada antes, como “FEEF/FAIN”." : "Nenhuma lista salva ainda.")}
            {radio("test", "Só teste", "Envia só para você, para conferir antes.")}
          </div>

          <div className="mt-4">
            {audience === "regime" && (
              <select className={input} value={regimeId} onChange={(e) => setRegimeId(Number(e.target.value))} aria-label="Regime">
                {regimes.map((r) => (
                  <option key={r.id} value={r.id} className="bg-bravio-night">{r.name} ({regimeCounts[r.id] ?? 0} clientes ativos)</option>
                ))}
              </select>
            )}
            {audience === "list" &&
              (lists.length ? (
                <select className={input} value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Lista">
                  {lists.map((l) => (
                    <option key={l.id} value={l.id} className="bg-bravio-night">{l.name} ({l.count} empresas)</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-white/60">
                  Nenhuma lista ainda. Use “Empresas escolhidas” e marque “salvar como lista”, ou <Link href="/admin/avisos/listas" className="font-semibold text-bravio-lilac">crie uma lista</Link>.
                </p>
              ))}
            {audience === "clients" && (
              <div className="space-y-3">
                <ClientPicker clients={clients} selected={clientIds} onChange={setClientIds} />
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-4 accent-[#7137C8]" checked={saveList} onChange={(e) => setSaveList(e.target.checked)} />
                  Salvar esta seleção como lista para os próximos avisos
                </label>
                {saveList && <input className={input} placeholder="Nome da lista, ex.: FEEF/FAIN" value={listName} maxLength={80} onChange={(e) => setListName(e.target.value)} />}
              </div>
            )}
            {audience === "test" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="text-sm text-bravio-gray">E-mails de teste</span>
                  <input className={input} value={testEmails} onChange={(e) => setTestEmails(e.target.value)} />
                </label>
                <label>
                  <span className="text-sm text-bravio-gray">WhatsApp de teste (com DDD)</span>
                  <input className={input} type="tel" value={testWhatsapps} placeholder="(83) 99999-0000" onChange={(e) => setTestWhatsapps(e.target.value)} disabled={!channels.includes("whatsapp") && !manualWhatsapp} />
                </label>
              </div>
            )}
          </div>
        </fieldset>

        {error && <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}
        <button disabled={busy} className="min-h-12 rounded-full bg-bravio-violet px-6 font-semibold transition hover:-translate-y-0.5 disabled:opacity-50">
          {busy ? "Salvando…" : audience === "test" ? "Enviar teste" : "Revisar e agendar"}
        </button>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-8 xl:self-start">
        <p className="text-sm font-semibold text-bravio-lilac">Prévia</p>
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white text-bravio-night">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl ?? `/admin/avisos-arte?texto=${encodeURIComponent(artLabel)}`} alt="" className="aspect-[16/9] w-full bg-bravio-night object-cover" />
          <div className="p-4">
            <p className="text-xs font-bold tracking-wider text-bravio-violet uppercase">{label}</p>
            <p className="mt-1 text-lg font-semibold">{title || "Título do aviso"}</p>
            {dueDate && <p className="mt-2 inline-block rounded-lg bg-bravio-night px-3 py-1 font-bold text-white">{br(dueDate)}</p>}
            <p className="mt-3 text-sm whitespace-pre-line">{message}</p>
          </div>
        </div>
        {channels.includes("whatsapp") && (
          <div className="rounded-2xl bg-[#0b3d2e] p-4 text-sm text-white">
            <p className="mb-1 text-xs text-emerald-200">WhatsApp</p>
            Olá, {firstName}! {title || "Título"}. {message.replace(/\s+/g, " ")} Vencimento: {dueDate ? br(dueDate) : "consulte o calendário"}.
          </div>
        )}
      </aside>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-notice">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-bravio-night p-7">
            <h2 id="confirm-notice" className="text-xl font-semibold">Agendar aviso?</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              {title}
              {dueDate ? ` — vence ${br(dueDate)}` : ""}
              <br />
              Envio: {sendLocal.replace("T", " às ").split(" às ").map((p, i) => (i === 0 ? br(p) : p)).join(" às ")}
              <br />
              Canais: {[...channels.map((c) => (c === "email" ? "e-mail" : "WhatsApp automático")), ...(manualWhatsapp ? ["WhatsApp manual"] : [])].join(" e ")} · até {reach} {reach === 1 ? "empresa" : "empresas"}
            </p>
            <p className="mt-3 text-sm text-white/60">Inativos, descadastrados e quem não tem WhatsApp ficam de fora automaticamente.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" autoFocus onClick={submit} className="min-h-11 rounded-full bg-bravio-violet px-5 font-semibold">Agendar</button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold">Voltar</button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
