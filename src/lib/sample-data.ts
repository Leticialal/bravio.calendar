import type { CalendarData } from "./calendar";

/**
 * SOMENTE PARA A PRÉVIA DA ETAPA 0.
 * Transcrição do calendário oficial "Dezembro 2026 — Simples Nacional" enviado pela Bravio.
 * A partir da Etapa 1 os dados vêm do banco (cadastrados pela equipe no painel).
 */
export const SAMPLE_DEC_2026_SIMPLES: CalendarData = {
  regimeSlug: "simples-nacional",
  regimeTitle: "Empresas do Simples Nacional",
  year: 2026,
  month: 12,
  obligations: [
    { dueDate: "2026-12-09", name: "ICMS ST Entrada" },
    { dueDate: "2026-12-15", name: "ICMS Fronteira" },
    { dueDate: "2026-12-18", name: "INSS e FGTS" },
    { dueDate: "2026-12-21", name: "Simples Nacional" },
    { dueDate: "2026-12-31", name: "Parcelamentos Federais" },
  ],
};
