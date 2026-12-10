import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MonthCalendarCard } from "@/components/calendar/MonthCalendarCard";
import { EmptyState, LoadingBlock, UnavailableState } from "@/components/public/States";
import { PageShell } from "@/components/site/SiteChrome";
import { getCalendar, getPublishedPeriods, getRegimes } from "@/lib/data";
import { jpgHref, monthHref, parseIntIn, pdfHref, periodLabel, yearHref } from "@/lib/routes";

type Params = PageProps<"/calendarios/[regime]/[ano]/[mes]">["params"];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await params;
  const year = parseIntIn(p.ano, 2000, 2100);
  const month = parseIntIn(p.mes, 1, 12);
  if (!year || !month) return {};
  const cal = await getCalendar(p.regime, year, month).catch(() => null);
  if (!cal) return { title: `Calendário Fiscal — ${periodLabel(year, month)}` };
  const title = `Calendário Fiscal ${periodLabel(year, month)} — ${cal.regimeName}`;
  const description = `Datas de vencimento das obrigações fiscais de ${periodLabel(year, month)} para empresas do ${cal.regimeName}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: cal.hasImage ? [{ url: `${jpgHref(p.regime, year, month)}?inline=1` }] : undefined,
    },
  };
}

export default function MonthPage({ params }: { params: Params }) {
  return (
    <PageShell>
      <Suspense fallback={<div className="mt-6"><LoadingBlock height="h-[32rem]" /></div>}>
        <MonthContent params={params} />
      </Suspense>
    </PageShell>
  );
}

async function MonthContent({ params }: { params: Params }) {
  const p = await params;
  const year = parseIntIn(p.ano, 2000, 2100);
  const month = parseIntIn(p.mes, 1, 12);
  if (!year || !month) notFound();

  const regimes = await getRegimes().catch(() => null);
  if (!regimes) return <div className="mt-6"><UnavailableState /></div>;
  const regime = regimes.find((r) => r.slug === p.regime);
  if (!regime) notFound();

  const loaded = await Promise.all([
    getCalendar(regime.slug, year, month),
    getPublishedPeriods(regime.slug),
  ]).catch(() => null);
  if (!loaded) return <div className="mt-6"><UnavailableState /></div>;
  const [calendar, periods] = loaded;

  const key = year * 12 + month;
  const idx = periods.map((x) => x.year * 12 + x.month);
  const prev = periods.filter((_, i) => idx[i] < key).at(-1);
  const next = periods.find((_, i) => idx[i] > key);
  const latest = periods.at(-1);

  return (
    <>
      <nav className="mt-2 mb-6 flex flex-wrap items-center justify-between gap-3" aria-label="Navegação do calendário">
        <Link
          href={`/?regime=${regime.slug}&ano=${year}&mes=${month}&visao=mensal`}
          className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold transition hover:border-white/40"
        >
          ‹ Todos os calendários
        </Link>
        <div className="flex items-center gap-2">
          <NavArrow href={prev && monthHref(regime.slug, prev.year, prev.month)} label="Mês anterior" dir="‹" />
          <span className="min-w-36 text-center text-sm font-semibold">{periodLabel(year, month)}</span>
          <NavArrow href={next && monthHref(regime.slug, next.year, next.month)} label="Próximo mês" dir="›" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={yearHref(regime.slug, year)}
            className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold transition hover:border-white/40"
          >
            Ver ano
          </Link>
          {calendar?.hasFile && (
            <a
              href={pdfHref(regime.slug, year, month)}
              className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-bravio-night"
            >
              Baixar PDF
            </a>
          )}
          {calendar?.hasImage && (
            <a
              href={jpgHref(regime.slug, year, month)}
              className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold transition hover:border-white/40"
            >
              Baixar JPG
            </a>
          )}
        </div>
      </nav>

      {calendar ? (
        <MonthCalendarCard calendar={calendar} className="animate-fade-up" />
      ) : (
        <EmptyState
          title={`O calendário de ${periodLabel(year, month)} ainda está a caminho`}
          text={`Ainda não há calendário publicado do ${regime.name} para esse mês.`}
          action={
            latest
              ? { href: monthHref(regime.slug, latest.year, latest.month), label: `Ver ${periodLabel(latest.year, latest.month)}` }
              : undefined
          }
        />
      )}
    </>
  );
}

function NavArrow({ href, label, dir }: { href?: string; label: string; dir: string }) {
  const cls =
    "flex size-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-xl transition";
  return href ? (
    <Link href={href} aria-label={label} className={`${cls} hover:border-bravio-lilac/60`}>
      {dir}
    </Link>
  ) : (
    <span aria-hidden className={`${cls} opacity-30`}>
      {dir}
    </span>
  );
}
