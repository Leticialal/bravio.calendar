import Link from "next/link";
import { StatusToggle } from "@/components/admin/StatusToggle";
import { ButtonLink, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminCalendars, adminRegimes } from "@/lib/admin-data";
import { monthName } from "@/lib/calendar";
import { formatDateBR, monthHref } from "@/lib/routes";

export const metadata = { title: "Calendários" };

export default async function CalendariosPage({ searchParams }: PageProps<"/admin/calendarios">) {
  const sp = await searchParams;
  const { supabase } = await requireStaff();
  const [regimes, all] = await Promise.all([adminRegimes(supabase), adminCalendars(supabase)]);

  const regime = typeof sp.regime === "string" ? sp.regime : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const rows = all.filter((c) => (!regime || c.regimeSlug === regime) && (!status || c.status === status));

  const chip = (label: string, params: Record<string, string>, on: boolean) => {
    const qs = new URLSearchParams({ regime, status, ...params });
    [...qs.entries()].forEach(([k, v]) => !v && qs.delete(k));
    return (
      <Link
        key={label}
        href={`/admin/calendarios${qs.size ? `?${qs}` : ""}`}
        className={`flex min-h-10 items-center rounded-full px-4 text-sm font-medium ${on ? "bg-white text-bravio-night" : "border border-white/10 text-white/70 hover:text-white"}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <PageHeader
        title="Calendários"
        text="Todos os calendários por regime, mês e ano. Só os publicados aparecem para os clientes."
        action={<ButtonLink href="/admin/calendarios/novo">+ Novo calendário</ButtonLink>}
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {chip("Todos os regimes", { regime: "" }, !regime)}
        {regimes.map((r) => chip(r.name, { regime: r.slug }, regime === r.slug))}
        <span className="mx-1 hidden w-px bg-white/10 sm:block" />
        {chip("Todos", { status: "" }, !status)}
        {chip("Publicados", { status: "published" }, status === "published")}
        {chip("Rascunhos", { status: "draft" }, status === "draft")}
        {chip("Despublicados", { status: "unpublished" }, status === "unpublished")}
      </div>

      <Panel className="p-0 md:p-0">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-white/60">
            Nenhum calendário com esses filtros.{" "}
            <Link href="/admin/calendarios/novo" className="font-semibold text-bravio-lilac">
              Cadastrar um novo
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
                <div className="min-w-48 flex-1">
                  <Link href={`/admin/calendarios/${c.id}`} className="font-semibold hover:text-bravio-lilac">
                    {monthName(c.month)} de {c.year}
                  </Link>
                  <p className="text-sm text-white/60">{c.regimeName}</p>
                </div>
                <div className="flex min-w-56 flex-wrap items-center gap-3 text-sm text-bravio-gray">
                  <StatusBadge status={c.status} />
                  <span>{c.obligations} venc.</span>
                  <span>{c.hasFile ? `v${c.versions}` : <span className="text-amber-200">sem arquivo</span>}</span>
                  <span className="hidden lg:inline">atualizado {formatDateBR(c.updatedAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  {c.status === "published" && (
                    <Link href={monthHref(c.regimeSlug, c.year, c.month)} className="text-sm text-bravio-gray hover:text-white" target="_blank">
                      Ver ↗
                    </Link>
                  )}
                  <Link href={`/admin/calendarios/${c.id}`} className="flex min-h-10 items-center rounded-full border border-white/15 px-4 text-sm font-semibold hover:border-white/40">
                    Editar
                  </Link>
                  <StatusToggle id={c.id} published={c.status === "published"} compact />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
