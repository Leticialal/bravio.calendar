import Link from "next/link";
import { ButtonLink, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { ACTION_LABELS, adminCalendars, adminRegimes, CAMPAIGN_STATUS, dateTimeBR } from "@/lib/admin-data";
import { formatDayMonth, monthName } from "@/lib/calendar";
import { todayInBrazil } from "@/lib/routes";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { supabase, staff } = await requireStaff();
  const today = todayInBrazil();
  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const next = today.month === 12 ? { year: today.year + 1, month: 1 } : { year: today.year, month: today.month + 1 };

  const [regimes, calendars, { data: upcoming }, { data: recent }, { count: clients }, { data: campaigns }] = await Promise.all([
    adminRegimes(supabase),
    adminCalendars(supabase),
    supabase
      .from("calendar_obligations")
      .select("due_date, name, calendars!inner(status, tax_regimes(name))")
      .eq("calendars.status", "published")
      .gte("due_date", todayIso)
      .order("due_date")
      .limit(8),
    supabase.from("audit_log").select("id, action, entity_id, created_at").eq("entity", "calendar").order("created_at", { ascending: false }).limit(6),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("campaigns").select("id, name, status, scheduled_for, created_at, sent_count, total_recipients").order("created_at", { ascending: false }).limit(5),
  ]);

  const published = calendars.filter((c) => c.status === "published").length;
  const drafts = calendars.filter((c) => c.status !== "published").length;
  const byId = new Map(calendars.map((c) => [c.id, c]));

  // Aguardando atualização: mês atual e próximo sem calendário publicado, por regime
  const waiting = regimes.flatMap((r) =>
    [today, next]
      .filter((p) => !calendars.some((c) => c.regimeId === r.id && c.year === p.year && c.month === p.month && c.status === "published"))
      .map((p) => ({ regime: r.name, ...p, existing: calendars.find((c) => c.regimeId === r.id && c.year === p.year && c.month === p.month) })),
  );

  const dt = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  return (
    <>
      <PageHeader
        title={`Olá, ${staff.fullName.split(" ")[0]}`}
        text="Visão geral dos calendários fiscais publicados para os clientes."
        action={<ButtonLink href="/admin/calendarios/novo">+ Novo calendário</ButtonLink>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Calendários publicados" value={published} href="/admin/calendarios?status=published" />
        <Stat label="Aguardando atualização" value={waiting.length} tone={waiting.length ? "warn" : "ok"} />
        <Stat label="Rascunhos e despublicados" value={drafts} href="/admin/calendarios?status=draft" />
        <Stat label="Clientes ativos" value={clients ?? 0} href="/admin/clientes" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Aguardando atualização</h2>
          {waiting.length === 0 ? (
            <p className="text-sm text-white/60">Tudo em dia: os calendários deste mês e do próximo estão publicados.</p>
          ) : (
            <ul className="space-y-2">
              {waiting.map((w) => (
                <li key={`${w.regime}-${w.year}-${w.month}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
                  <span>
                    <span className="font-medium">{w.regime}</span> — {monthName(w.month)} {w.year}
                    {w.existing && <span className="ml-2 text-xs text-amber-200">rascunho</span>}
                  </span>
                  <Link href={w.existing ? `/admin/calendarios/${w.existing.id}` : "/admin/calendarios/novo"} className="font-semibold text-bravio-lilac">
                    {w.existing ? "Revisar" : "Cadastrar"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Próximos vencimentos</h2>
          {upcoming?.length ? (
            <ul className="divide-y divide-white/5 text-sm">
              {upcoming.map((o, i) => {
                const reg = (o.calendars as unknown as { tax_regimes: { name: string } }).tax_regimes.name;
                return (
                  <li key={i} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-2.5">
                    <span className="font-semibold tabular-nums text-bravio-lilac">{formatDayMonth(o.due_date)}</span>
                    <span>
                      <span className="uppercase">{o.name}</span>
                      <span className="block text-xs text-bravio-gray">{reg}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhum vencimento futuro publicado.</p>
          )}
        </Panel>

        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Últimas atualizações</h2>
          {recent?.length ? (
            <ul className="space-y-2 text-sm">
              {recent.map((r) => {
                const c = byId.get(r.entity_id ?? "");
                return (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2">
                    <span>
                      {ACTION_LABELS[r.action] ?? r.action}
                      {c && (
                        <Link href={`/admin/calendarios/${c.id}`} className="text-white/60 hover:text-white">
                          {" "}
                          · {c.regimeName} {monthName(c.month)}/{c.year}
                        </Link>
                      )}
                    </span>
                    <span className="text-xs text-bravio-gray">{dt(r.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhuma atualização registrada ainda.</p>
          )}
        </Panel>

        <Panel>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Últimos envios</h2>
            <Link href="/admin/automacao" className="text-sm font-semibold text-bravio-lilac">Ver todos</Link>
          </div>
          {campaigns?.length ? (
            <ul className="space-y-2 text-sm">
              {campaigns.map((c) => {
                const st = CAMPAIGN_STATUS[c.status] ?? CAMPAIGN_STATUS.draft;
                return (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/admin/automacao/${c.id}`} className="hover:text-bravio-lilac">{c.name}</Link>
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-bravio-gray">{c.sent_count}/{c.total_recipients} · {dateTimeBR(c.scheduled_for ?? c.created_at)}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhum envio ainda. <Link href="/admin/automacao/nova" className="font-semibold text-bravio-lilac">Faça um envio de teste</Link>.</p>
          )}
        </Panel>
      </div>
    </>
  );
}

function Stat({ label, value, href, note, tone }: { label: string; value: number; href?: string; note?: string; tone?: "ok" | "warn" }) {
  const body = (
    <>
      <p className="text-sm text-white/60">{label}</p>
      <p className={`mt-2 text-4xl font-semibold tabular-nums ${tone === "warn" ? "text-amber-200" : ""}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-bravio-gray">{note}</p>}
    </>
  );
  const cls = "block rounded-[1.5rem] border border-white/10 bg-gradient-to-br from-bravio-plum/35 to-bravio-night/50 p-5";
  return href ? (
    <Link href={href} className={`${cls} transition hover:border-bravio-lilac/50`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
