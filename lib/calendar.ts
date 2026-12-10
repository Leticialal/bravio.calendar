export type Obligation = {
  /** Data no formato ISO `YYYY-MM-DD`, informada pela equipe Bravio. */
  dueDate: string;
  name: string;
  description?: string | null;
};

export type CalendarData = {
  regimeSlug: string;
  regimeTitle: string; // ex.: "Empresas do Simples Nacional"
  year: number;
  month: number; // 1–12
  obligations: Obligation[];
};

export const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export const WEEKDAYS_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"] as const;
export const WEEKDAYS_FULL = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export function monthName(month: number) {
  return MONTHS_PT[month - 1];
}

export type DayCell = { day: number; weekday: number } | null;

/** Semanas do mês (domingo a sábado), com `null` nas posições vazias. */
export function buildMonthGrid(year: number, month: number): DayCell[][] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: DayCell[] = Array.from({ length: first }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, weekday: (first + d - 1) % 7 });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: DayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function dayOf(iso: string) {
  return Number(iso.slice(8, 10));
}

/** "09/12" */
export function formatDayMonth(iso: string) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Agrupa obrigações por dia do mês, em ordem. */
export function obligationsByDay(obligations: Obligation[]) {
  const map = new Map<number, Obligation[]>();
  for (const o of [...obligations].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    const d = dayOf(o.dueDate);
    map.set(d, [...(map.get(d) ?? []), o]);
  }
  return map;
}
