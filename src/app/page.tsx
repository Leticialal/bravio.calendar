import { Suspense } from "react";
import { MonthCalendarCard } from "@/components/calendar/MonthCalendarCard";
import { Filters, type FilterValues } from "@/components/public/Filters";
import { MonthStepper } from "@/components/public/MonthStepper";
import { ResultCard } from "@/components/public/ResultCard";
import { SignupForm } from "@/components/public/SignupForm";
import { EmptyState, LoadingBlock, UnavailableState } from "@/components/public/States";
import { YearGrid } from "@/components/public/YearGrid";
import { PageShell } from "@/components/site/SiteChrome";
import { getCalendar, getPublishedPeriods, getRegimes, getSignupRegimes, getYear } from "@/lib/data";
import { formatDateBR, jpgHref, monthHref, parseIntIn, pdfHref, periodLabel, todayInBrazil } from "@/lib/routes";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <PageShell>
      <section className="animate-fade-up pt-8 pb-10 md:pt-16 md:pb-14">
        <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">Calendários Fiscais</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-white/70 md:text-lg">
          Consulte as principais datas de vencimento das obrigações fiscais da sua empresa.
        </p>
      </section>
      <Suspense
        fallback={
          <div className="space-y-6">
            <LoadingBlock height="h-20" />
            <LoadingBlock height="h-[28rem]" />
          </div>
        }
      >
        <HomeContent searchParams={searchParams} />
      </Suspense>
      <Suspense>
        <Signup />
      </Suspense>
    </PageShell>
  );
}

async function Signup() {
  const regimes = await getSignupRegimes().catch(() => []);
  if (!regimes.length) return null;
  return <SignupForm regimes={regimes} />;
}

async function HomeContent({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const today = todayInBrazil();

  let regimes;
  try {
    regimes = await getRegimes();
  } catch {
    return <UnavailableState />;
  }
  if (regimes.length === 0) return <UnavailableState />;

  const regime = regimes.find((r) => r.slug === sp.regime) ?? regimes[0];
  const year = parseIntIn(sp.ano, 2000, 2100) ?? today.year;
  const month = parseIntIn(sp.mes, 1, 12) ?? today.month;
  const view: FilterValues["view"] = sp.visao === "anual" ? "anual" : "mensal";

  let periods;
  try {
    periods = await getPublishedPeriods(regime.slug);
  } catch {
    return <UnavailableState />;
  }
  const years = [...new Set([...periods.map((p) => p.year), today.year, today.year + 1, year])].sort();
  const latest = periods.at(-1);
  const latestAction = latest
    ? { href: monthHref(regime.slug, latest.year, latest.month), label: `Ver ${periodLabel(latest.year, latest.month)}` }
    : undefined;

  const filters = (
    <Filters
      regimes={regimes.map((r) => ({ slug: r.slug, name: r.name }))}
      years={years}
      value={{ regime: regime.slug, year, month, view }}
    />
  );

  if (view === "anual") {
    const calendars = await getYear(regime.slug, year).catch(() => null);
    if (!calendars) return <>{filters}<div className="mt-6"><UnavailableState /></div></>;
    return (
      <>
        {filters}
        {calendars.length > 0 ? (
          <>
            <ResultCard
              badge={`${calendars.length} de 12 meses publicados`}
              title={regime.name}
              subtitle={`Ano completo de ${year}`}
            />
            <section className="mt-10">
              <YearGrid regime={regime.slug} year={year} calendars={calendars} />
            </section>
          </>
        ) : (
          <div className="mt-6">
            <EmptyState
              title={`Ainda não há calendários de ${year} para o ${regime.name}`}
              text="Assim que a equipe Bravio publicar os meses desse ano, eles aparecem aqui."
              action={latestAction}
            />
          </div>
        )}
      </>
    );
  }

  const calendar = await getCalendar(regime.slug, year, month).catch(() => undefined);
  if (calendar === undefined) return <>{filters}<div className="mt-6"><UnavailableState /></div></>;

  return (
    <>
      {filters}
      {calendar ? (
        <>
          <ResultCard
            badge="Publicado"
            meta={`Atualizado em ${formatDateBR(calendar.updatedAt)}`}
            title={regime.name}
            subtitle={periodLabel(year, month)}
            pdfHref={calendar.hasFile ? pdfHref(regime.slug, year, month) : undefined}
            jpgHref={calendar.hasImage ? jpgHref(regime.slug, year, month) : undefined}
          />
          <MonthStepper regime={regime.slug} year={year} month={month} />
          <section className="mt-4">
            <MonthCalendarCard calendar={calendar} className="animate-fade-up" />
          </section>
        </>
      ) : (
        <div>
          <MonthStepper regime={regime.slug} year={year} month={month} />
          <div className="mt-4">
          <EmptyState
            title={`O calendário de ${periodLabel(year, month)} ainda está a caminho`}
            text={`Nossa equipe está preparando as datas do ${regime.name} para esse período. Enquanto isso, consulte outro mês ou o calendário anual.`}
            action={latestAction}
          />
          </div>
        </div>
      )}
    </>
  );
}
