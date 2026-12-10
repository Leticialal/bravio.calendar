import { MONTHS_PT } from "./calendar";

export const monthHref = (regime: string, year: number, month: number) =>
  `/calendarios/${regime}/${year}/${month}`;

export const yearHref = (regime: string, year: number) => `/calendarios/${regime}/${year}`;

export const pdfHref = (regime: string, year: number, month: number) =>
  `${monthHref(regime, year, month)}/pdf`;

export const jpgHref = (regime: string, year: number, month: number) =>
  `${monthHref(regime, year, month)}/jpg`;

/** Hoje no fuso de São Paulo (o servidor da Vercel roda em UTC). */
export function todayInBrazil() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date());
  return {
    year: Number(parts.find((p) => p.type === "year")?.value),
    month: Number(parts.find((p) => p.type === "month")?.value),
  };
}

/** Converte texto da URL em número dentro de um intervalo; senão, null. */
export function parseIntIn(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

export function formatDateBR(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

export const periodLabel = (year: number, month: number) => `${MONTHS_PT[month - 1]} de ${year}`;
