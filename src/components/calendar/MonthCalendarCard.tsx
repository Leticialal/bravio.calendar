import { BravioLogo } from "@/components/brand/BravioLogo";
import {
  buildMonthGrid,
  formatDayMonth,
  monthName,
  obligationsByDay,
  WEEKDAYS_FULL,
  WEEKDAYS_SHORT,
  type CalendarData,
} from "@/lib/calendar";

type Props = {
  calendar: CalendarData;
  className?: string;
};

/**
 * Calendário mensal no padrão visual da Bravio.
 * Desktop: duas colunas (logo + obrigações | título + grade), como a peça original.
 * Mobile: empilhado — título, grade e lista de vencimentos.
 * Só os dias com obrigação cadastrada recebem o círculo roxo.
 */
export function MonthCalendarCard({ calendar, className = "" }: Props) {
  const { regimeTitle, year, month, obligations } = calendar;
  const weeks = buildMonthGrid(year, month);
  const byDay = obligationsByDay(obligations);
  const sorted = [...byDay.entries()];
  const label = `${monthName(month)} ${year}`;

  return (
    <article
      aria-label={`${regimeTitle} — ${label}`}
      className={`bg-bravio-card overflow-hidden rounded-[var(--radius-card-sm)] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)] md:rounded-[var(--radius-card)] ${className}`}
    >
      <div className="grid md:grid-cols-[minmax(0,0.88fr)_minmax(0,1fr)]">
        {/* Coluna esquerda: logo + lista de obrigações */}
        <div className="order-2 flex flex-col md:order-1 md:py-14">
          <div className="hidden px-10 lg:px-14 md:block">
            <BravioLogo className="h-auto w-[78%] max-w-[17rem] text-white" />
          </div>

          <h3 className="px-6 pt-2 pb-3 text-xs font-semibold tracking-[0.14em] text-bravio-gray uppercase md:sr-only">
            Vencimentos do mês
          </h3>

          {sorted.length > 0 ? (
            <ul className="mt-auto pb-6 md:pb-0">
              {sorted.map(([day, items], i) => (
                <li
                  key={day}
                  className={`grid grid-cols-[4.5rem_1fr] items-center gap-x-4 px-6 py-3.5 text-[0.95rem] leading-snug uppercase md:grid-cols-[5.5rem_1fr] md:px-10 md:py-3 md:text-[1.05rem] lg:px-14 ${
                    i % 2 === 1 ? "bg-white/[0.06]" : ""
                  }`}
                >
                  <span className="font-normal tabular-nums text-white/95">
                    {formatDayMonth(items[0].dueDate)}
                  </span>
                  <span className="font-medium tracking-wide text-white">
                    {items.map((o) => o.name).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-auto px-6 pb-8 text-sm text-bravio-gray md:px-14">
              Nenhum vencimento cadastrado para este mês.
            </p>
          )}
        </div>

        {/* Coluna direita: título + grade */}
        <div className="order-1 px-6 pt-7 pb-6 md:order-2 md:border-l md:border-white/80 md:my-12 md:px-10 md:py-2 lg:px-14">
          <BravioLogo className="mb-6 h-6 w-auto text-white md:hidden" />
          <h2 className="text-[1.65rem] leading-[1.15] font-medium tracking-tight text-white md:text-[2.1rem] lg:text-[2.5rem]">
            {regimeTitle}
          </h2>
          <p className="mt-3 text-sm font-semibold tracking-[0.02em] text-bravio-lilac uppercase md:mt-5 md:text-xl">
            {label}
          </p>

          <table className="mt-6 w-full table-fixed border-collapse md:mt-10">
            <caption className="sr-only">{`Calendário de ${label}`}</caption>
            <thead>
              <tr>
                {WEEKDAYS_SHORT.map((d, i) => (
                  <th
                    key={i}
                    scope="col"
                    abbr={WEEKDAYS_FULL[i]}
                    className="pb-3 text-center text-sm font-semibold text-white md:pb-6 md:text-lg"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, wi) => (
                <tr key={wi}>
                  {week.map((cell, ci) => {
                    if (!cell) return <td key={ci} />;
                    const due = byDay.get(cell.day);
                    const weekend = cell.weekday === 0 || cell.weekday === 6;
                    return (
                      <td key={ci} className="p-[3px] text-center md:p-1">
                        <span
                          title={due?.map((o) => o.name).join(", ")}
                          className={`mx-auto flex aspect-square w-full max-w-[3.6rem] items-center justify-center rounded-full text-[0.95rem] font-bold tabular-nums transition-transform duration-300 md:text-xl ${
                            due
                              ? "bg-bravio-violet text-white shadow-[0_6px_20px_-6px_rgb(113_55_200/0.9)] hover:scale-105"
                              : weekend
                                ? "text-bravio-gray/70"
                                : "text-white"
                          }`}
                        >
                          {cell.day}
                          {due && (
                            <span className="sr-only">
                              {` — vencimento: ${due.map((o) => o.name).join(", ")}`}
                            </span>
                          )}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}
