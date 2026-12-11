import Link from "next/link";
import { periodLabel } from "@/lib/routes";

const href = (regime: string, year: number, month: number) => `/?regime=${regime}&ano=${year}&mes=${month}&visao=mensal`;

/** Setas para ir ao mês anterior ou ao próximo na página inicial. */
export function MonthStepper({ regime, year, month }: { regime: string; year: number; month: number }) {
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  const arrow =
    "flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-xl transition hover:border-bravio-lilac/60 hover:bg-white/[0.08]";

  return (
    <nav className="mt-8 flex items-center justify-between gap-3" aria-label="Navegar entre os meses">
      <Link href={href(regime, prev.y, prev.m)} scroll={false} aria-label={`Mês anterior: ${periodLabel(prev.y, prev.m)}`} className={arrow}>
        ‹
      </Link>
      <span className="text-center text-base font-semibold">{periodLabel(year, month)}</span>
      <Link href={href(regime, next.y, next.m)} scroll={false} aria-label={`Próximo mês: ${periodLabel(next.y, next.m)}`} className={arrow}>
        ›
      </Link>
    </nav>
  );
}
