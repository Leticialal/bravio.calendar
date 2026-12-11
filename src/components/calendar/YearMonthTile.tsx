import Link from "next/link";
import {
  buildMonthGrid,
  monthName,
  obligationsByDay,
  WEEKDAYS_SHORT,
  type Obligation,
} from "@/lib/calendar";

type Props = {
  year: number;
  month: number;
  /** `null` = mês ainda não publicado. */
  obligations: Obligation[] | null;
  href?: string;
};

/** Mini-calendário usado na visão anual. Clicável quando o mês está publicado. */
export function YearMonthTile({ year, month, obligations, href }: Props) {
  const published = obligations !== null;
  const byDay = obligationsByDay(obligations ?? []);
  const weeks = buildMonthGrid(year, month);
  // Conta cada imposto: um mesmo dia pode ter mais de um vencimento
  const count = obligations?.length ?? 0;

  const body = (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-white">{monthName(month)}</h3>
        <span className="text-xs text-bravio-gray">
          {published
            ? `${count} ${count === 1 ? "vencimento" : "vencimentos"}`
            : "Em breve"}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-[0.7rem] tabular-nums">
        {WEEKDAYS_SHORT.map((d, i) => (
          <span key={i} className="pb-1 font-semibold text-bravio-gray">
            {d}
          </span>
        ))}
        {weeks.flat().map((cell, i) =>
          cell ? (
            <span
              key={i}
              className={`mx-auto flex size-6 items-center justify-center rounded-full ${
                byDay.has(cell.day)
                  ? "bg-bravio-violet font-bold text-white"
                  : published
                    ? "text-white/70"
                    : "text-white/25"
              }`}
            >
              {cell.day}
            </span>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
    </>
  );

  const base =
    "block rounded-3xl border p-5 transition duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bravio-lilac";

  if (published && href) {
    return (
      <Link
        href={href}
        className={`${base} bg-bravio-card border-white/10 hover:-translate-y-0.5 hover:border-bravio-lilac/50`}
      >
        {body}
      </Link>
    );
  }
  return <div className={`${base} border-white/5 bg-white/[0.02]`}>{body}</div>;
}
