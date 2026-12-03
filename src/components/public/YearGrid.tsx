import { YearMonthTile } from "@/components/calendar/YearMonthTile";
import type { PublishedCalendar } from "@/lib/data";
import { monthHref } from "@/lib/routes";

/** Os 12 meses do ano; meses publicados são clicáveis. */
export function YearGrid({
  regime,
  year,
  calendars,
}: {
  regime: string;
  year: number;
  calendars: PublishedCalendar[];
}) {
  const byMonth = new Map(calendars.map((c) => [c.month, c]));
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
        const c = byMonth.get(m);
        return (
          <YearMonthTile
            key={m}
            year={year}
            month={m}
            obligations={c ? c.obligations : null}
            href={c ? monthHref(regime, year, m) : undefined}
          />
        );
      })}
    </div>
  );
}
