import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingBlock, UnavailableState } from "@/components/public/States";
import { YearGrid } from "@/components/public/YearGrid";
import { PageShell } from "@/components/site/SiteChrome";
import { getRegimes, getYear } from "@/lib/data";
import { parseIntIn, yearHref } from "@/lib/routes";

type Params = PageProps<"/calendarios/[regime]/[ano]">["params"];

export default function YearPage({ params }: { params: Params }) {
  return (
    <PageShell>
      <Suspense fallback={<div className="mt-6"><LoadingBlock height="h-[40rem]" /></div>}>
        <YearContent params={params} />
      </Suspense>
    </PageShell>
  );
}

async function YearContent({ params }: { params: Params }) {
  const p = await params;
  const year = parseIntIn(p.ano, 2000, 2100);
  if (!year) notFound();

  const regimes = await getRegimes().catch(() => null);
  if (!regimes) return <div className="mt-6"><UnavailableState /></div>;
  const regime = regimes.find((r) => r.slug === p.regime);
  if (!regime) notFound();
  const calendars = await getYear(regime.slug, year).catch(() => null);
  if (!calendars) return <div className="mt-6"><UnavailableState /></div>;

  return (
    <>
      <nav className="mt-2 flex flex-wrap items-center justify-between gap-3" aria-label="Navegação">
        <Link
          href={`/?regime=${regime.slug}&ano=${year}&visao=anual`}
          className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold transition hover:border-white/40"
        >
          ‹ Todos os calendários
        </Link>
        <div role="group" aria-label="Regime" className="flex gap-1 rounded-2xl bg-black/30 p-1 text-sm">
          {regimes.map((r) => (
            <Link
              key={r.slug}
              href={yearHref(r.slug, year)}
              aria-current={r.slug === regime.slug ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-xl px-3 font-medium ${
                r.slug === regime.slug ? "bg-bravio-violet text-white" : "text-white/60 hover:text-white"
              }`}
            >
              {r.name}
            </Link>
          ))}
        </div>
      </nav>

      <header className="mt-8 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-bravio-lilac">Calendário anual</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight md:text-5xl">
            {regime.name} — {year}
          </h1>
          <p className="mt-2 text-sm text-bravio-gray">
            {calendars.length} de 12 meses publicados. Toque num mês para abrir o calendário detalhado.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={yearHref(regime.slug, year - 1)} aria-label={`Ano ${year - 1}`} className="flex size-11 items-center justify-center rounded-full border border-white/15 text-xl hover:border-bravio-lilac/60">‹</Link>
          <span className="w-14 text-center font-semibold">{year}</span>
          <Link href={yearHref(regime.slug, year + 1)} aria-label={`Ano ${year + 1}`} className="flex size-11 items-center justify-center rounded-full border border-white/15 text-xl hover:border-bravio-lilac/60">›</Link>
        </div>
      </header>

      <YearGrid regime={regime.slug} year={year} calendars={calendars} />
    </>
  );
}
