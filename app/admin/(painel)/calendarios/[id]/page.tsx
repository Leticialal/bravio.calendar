import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarForm } from "@/components/admin/CalendarForm";
import { StatusToggle } from "@/components/admin/StatusToggle";
import { Notice, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { ACTION_LABELS, adminRegimes, knownObligationNames } from "@/lib/admin-data";
import { monthName } from "@/lib/calendar";
import { monthHref } from "@/lib/routes";

export const metadata = { title: "Editar calendário" };

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

export default async function EditarCalendarioPage({ params, searchParams }: PageProps<"/admin/calendarios/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();

  const { data: cal } = await supabase
    .from("calendars")
    .select("id, regime_id, year, month, title, description, status, current_version_id, tax_regimes(name, slug), calendar_obligations(due_date, name, sort_order)")
    .eq("id", id)
    .maybeSingle();
  if (!cal) notFound();

  const [regimes, { data: versions }, { data: history }] = await Promise.all([
    adminRegimes(supabase),
    supabase
      .from("calendar_versions")
      .select("id, version_number, original_name, mime_type, file_path, preview_path, size_bytes, note, created_at")
      .eq("calendar_id", id)
      .order("version_number", { ascending: false }),
    supabase
      .from("audit_log")
      .select("id, action, data, created_at, actor")
      .eq("entity", "calendar")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const knownNames = await knownObligationNames(supabase);
  const current = versions?.find((v) => v.id === cal.current_version_id) ?? null;
  let currentUrl: string | null = null;
  if (current) {
    const { data } = await supabase.storage.from("calendars").createSignedUrl(current.preview_path ?? current.file_path, 60 * 30);
    currentUrl = data?.signedUrl ?? null;
  }

  const regime = cal.tax_regimes as unknown as { name: string; slug: string };
  const label = `${monthName(cal.month)} de ${cal.year}`;
  const obligations = [...(cal.calendar_obligations ?? [])]
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.sort_order - b.sort_order)
    .map((o) => ({ dueDate: o.due_date, name: o.name }));

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/calendarios" className="text-bravio-gray hover:text-white">
          ‹ Calendários
        </Link>
      </p>
      <PageHeader
        title={`${regime.name} — ${label}`}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={cal.status} />
            {cal.status === "published" && (
              <Link href={monthHref(regime.slug, cal.year, cal.month)} target="_blank" className="text-sm text-bravio-gray hover:text-white">
                Ver na área pública ↗
              </Link>
            )}
            {cal.status === "published" && (
              <Link href={`/admin/automacao/nova?calendario=${cal.id}`} className="flex min-h-11 items-center rounded-full border border-white/15 px-5 text-sm font-semibold hover:border-white/40">
                Enviar para clientes
              </Link>
            )}
            {cal.status === "published" && (
              <Link href={`/admin/calendarios/${cal.id}/whatsapp`} className="flex min-h-11 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#0b2e1a]">
                Enviar pelo WhatsApp
              </Link>
            )}
            <StatusToggle id={cal.id} published={cal.status === "published"} />
          </div>
        }
      />

      {sp.ok === "publicado" && <Notice>Calendário publicado. Ele já está disponível na área pública.</Notice>}
      {sp.ok === "salvo" && <Notice>Alterações salvas.</Notice>}

      <CalendarForm
        knownNames={knownNames}
        regimes={regimes}
        periods={[]}
        years={[cal.year]}
        defaults={{ year: cal.year, month: cal.month }}
        initial={{
          id: cal.id,
          regimeId: cal.regime_id,
          year: cal.year,
          month: cal.month,
          title: cal.title ?? "",
          description: cal.description ?? "",
          status: cal.status,
          obligations,
          currentFile: current
            ? {
                name: current.original_name ?? `versão ${current.version_number}`,
                isPdf: !current.preview_path && current.mime_type === "application/pdf",
                url: currentUrl,
                version: current.version_number,
              }
            : null,
        }}
      />

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Versões do arquivo</h2>
          {versions?.length ? (
            <ol className="space-y-3 text-sm">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/5 pb-3 last:border-0">
                  <span>
                    <span className="font-semibold">v{v.version_number}</span> · {v.original_name ?? "arquivo"}
                    {v.id === cal.current_version_id && <span className="ml-2 text-xs text-emerald-300">atual</span>}
                    {v.note && <span className="block text-xs text-bravio-gray">{v.note}</span>}
                  </span>
                  <span className="text-xs text-bravio-gray">
                    {(v.size_bytes / 1024 / 1024).toFixed(1)} MB · {dateTime(v.created_at)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-white/60">Nenhum arquivo enviado ainda.</p>
          )}
        </Panel>
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Histórico de atualizações</h2>
          {history?.length ? (
            <ol className="space-y-3 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/5 pb-3 last:border-0">
                  <span>{ACTION_LABELS[h.action] ?? h.action}</span>
                  <span className="text-xs text-bravio-gray">{dateTime(h.created_at)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-white/60">Sem registros ainda.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
