import { BravioLogo } from "@/components/brand/BravioLogo";
import { MonthCalendarCard } from "@/components/calendar/MonthCalendarCard";
import { YearMonthTile } from "@/components/calendar/YearMonthTile";
import { monthName } from "@/lib/calendar";
import { SAMPLE_DEC_2026_SIMPLES } from "@/lib/sample-data";

/*
 * Etapa 0 — prévia visual da página inicial com dados de exemplo.
 * Filtros e cards ainda não consultam o banco (isso entra na Etapa 1).
 */
export default function Home() {
  const cal = SAMPLE_DEC_2026_SIMPLES;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-24 md:px-8">
      <header className="flex items-center justify-between py-6 md:py-8">
        <BravioLogo className="h-7 w-auto text-white md:h-8" />
        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-bravio-gray">
          Calendário Fiscal
        </span>
      </header>

      {/* Hero */}
      <section className="animate-fade-up pt-8 pb-10 md:pt-16 md:pb-14">
        <p className="text-sm font-semibold tracking-[0.14em] text-bravio-lilac uppercase">
          {`${monthName(cal.month)} ${cal.year}`}
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-6xl">
          Calendários Fiscais
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-white/70 md:text-lg">
          Consulte as principais datas de vencimento das obrigações fiscais da sua empresa.
        </p>
      </section>

      {/* Filtros (visual) */}
      <section
        aria-label="Filtros"
        className="grid gap-3 rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-3 backdrop-blur md:grid-cols-[1.4fr_1fr_0.8fr_auto] md:items-center"
      >
        <div className="flex rounded-2xl bg-black/30 p-1 text-sm">
          <span className="flex-1 rounded-xl bg-bravio-violet px-3 py-2.5 text-center font-medium">
            Simples Nacional
          </span>
          <span className="flex-1 px-3 py-2.5 text-center text-white/60">
            Lucro Real e Presumido
          </span>
        </div>
        <FakeSelect label="Mês" value="Dezembro" />
        <FakeSelect label="Ano" value="2026" />
        <div className="flex rounded-2xl bg-black/30 p-1 text-sm">
          <span className="rounded-xl bg-white/10 px-4 py-2.5 font-medium">Mensal</span>
          <span className="px-4 py-2.5 text-white/60">Anual</span>
        </div>
      </section>

      {/* Card de resultado */}
      <section className="mt-6 flex flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-bravio-plum/40 to-bravio-night/60 p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              Publicado
            </span>
            <span className="text-xs text-bravio-gray">Atualizado em 01/12/2026</span>
          </div>
          <h2 className="mt-2 text-lg font-semibold">Simples Nacional</h2>
          <p className="text-sm text-white/60">{`${monthName(cal.month)} de ${cal.year}`}</p>
        </div>
        <div className="flex gap-2">
          <a className="flex-1 rounded-full bg-white px-5 py-3 text-center text-sm font-semibold text-bravio-night md:flex-none">
            Visualizar calendário
          </a>
          <a className="flex-1 rounded-full border border-white/20 px-5 py-3 text-center text-sm font-semibold md:flex-none">
            Baixar PDF
          </a>
        </div>
      </section>

      {/* Visualização mensal */}
      <section className="mt-14">
        <SectionTitle eyebrow="Visualização mensal" title="Como o cliente vê o mês" />
        <MonthCalendarCard calendar={cal} className="animate-fade-up mt-6" />
      </section>

      {/* Visualização anual */}
      <section className="mt-20">
        <SectionTitle eyebrow="Visualização anual" title="Simples Nacional — 2026" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <YearMonthTile
              key={m}
              year={2026}
              month={m}
              obligations={m === 12 ? cal.obligations : null}
              href={m === 12 ? "#" : undefined}
            />
          ))}
        </div>
      </section>

      {/* Estado vazio */}
      <section className="mt-20">
        <SectionTitle eyebrow="Estado vazio" title="Período sem calendário publicado" />
        <div className="mt-6 flex flex-col items-center rounded-[1.75rem] border border-dashed border-white/15 px-6 py-14 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-bravio-violet/20 text-bravio-lilac">
            <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
              <rect x="3.5" y="5" width="17" height="15" rx="3.5" />
              <path d="M3.5 10h17M8 3v4M16 3v4" />
              <circle cx="15.5" cy="15" r="1.6" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold">
            O calendário de Janeiro de 2027 ainda está a caminho
          </h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-white/60">
            Nossa equipe está preparando as datas desse período. Enquanto isso, você pode
            consultar o mês atual ou o calendário anual.
          </p>
          <span className="mt-6 rounded-full bg-white px-5 py-3 text-sm font-semibold text-bravio-night">
            Ver Dezembro de 2026
          </span>
        </div>
      </section>

      <footer className="mt-24 border-t border-white/10 pt-8 text-sm text-bravio-gray">
        © {cal.year} Bravio. Os calendários são elaborados pela equipe Bravio.
      </footer>
    </div>
  );
}

function FakeSelect({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-black/30 px-4 py-2.5 text-sm">
      <span className="text-bravio-gray">{label}</span>
      <span className="flex items-center gap-2 font-medium">
        {value}
        <svg viewBox="0 0 20 20" className="size-4 text-bravio-gray" fill="currentColor" aria-hidden>
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </span>
    </div>
  );
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.14em] text-bravio-lilac uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-1.5 text-2xl font-semibold tracking-tight">{title}</h2>
    </div>
  );
}
