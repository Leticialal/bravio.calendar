import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "./supabase/public";
import type { CalendarData, Obligation } from "./calendar";

/** Tag usada para atualizar a área pública assim que algo é publicado no painel. */
export const CALENDARS_TAG = "calendars";
export const COMPANY_TAG = "company";

export type Regime = { id: number; slug: string; name: string; cardTitle: string };

export type PublishedCalendar = CalendarData & {
  id: string;
  regimeName: string;
  title: string | null;
  description: string | null;
  updatedAt: string;
  hasFile: boolean;
  /** Há versão JPG para download (calendários enviados como imagem). */
  hasImage: boolean;
};

export type Period = { year: number; month: number };

export class DataUnavailableError extends Error {}

function db() {
  const client = publicClient();
  if (!client) throw new DataUnavailableError("Supabase não configurado");
  return client;
}

type Row = {
  id: string;
  year: number;
  month: number;
  title: string | null;
  description: string | null;
  updated_at: string;
  current_version_id: string | null;
  current: { image_path: string | null } | null;
  tax_regimes: { slug: string; name: string; card_title: string };
  calendar_obligations: { due_date: string; name: string; description: string | null; sort_order: number }[];
};

const SELECT =
  "id, year, month, title, description, updated_at, current_version_id, current:calendar_versions!calendars_current_version_fk(image_path), tax_regimes!inner(slug, name, card_title), calendar_obligations(due_date, name, description, sort_order)";

function toCalendar(r: Row): PublishedCalendar {
  const obligations: Obligation[] = [...r.calendar_obligations]
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.sort_order - b.sort_order)
    .map((o) => ({ dueDate: o.due_date, name: o.name, description: o.description }));
  return {
    id: r.id,
    regimeSlug: r.tax_regimes.slug,
    regimeName: r.tax_regimes.name,
    regimeTitle: r.tax_regimes.card_title,
    year: r.year,
    month: r.month,
    title: r.title,
    description: r.description,
    updatedAt: r.updated_at,
    hasFile: Boolean(r.current_version_id),
    hasImage: Boolean(r.current?.image_path),
    obligations,
  };
}

export async function getRegimes(): Promise<Regime[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CALENDARS_TAG);
  const { data, error } = await db()
    .from("tax_regimes")
    .select("id, slug, name, card_title, calendars!inner(id)")
    .eq("active", true)
    .eq("calendars.status", "published")
    .limit(1, { referencedTable: "calendars" })
    .order("sort_order");
  if (error) throw error;
  // Só aparecem no site os regimes que já têm calendário publicado (ex.: MEI aparece quando houver o primeiro)
  return (data ?? []).map((r) => ({ id: r.id, slug: r.slug, name: r.name, cardTitle: r.card_title }));
}

export async function getCalendar(
  regimeSlug: string,
  year: number,
  month: number,
): Promise<PublishedCalendar | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CALENDARS_TAG);
  const { data, error } = await db()
    .from("calendars")
    .select(SELECT)
    .eq("status", "published")
    .eq("tax_regimes.slug", regimeSlug)
    .eq("year", year)
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data ? toCalendar(data as unknown as Row) : null;
}

export async function getYear(regimeSlug: string, year: number): Promise<PublishedCalendar[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CALENDARS_TAG);
  const { data, error } = await db()
    .from("calendars")
    .select(SELECT)
    .eq("status", "published")
    .eq("tax_regimes.slug", regimeSlug)
    .eq("year", year)
    .order("month");
  if (error) throw error;
  return (data ?? []).map((r) => toCalendar(r as unknown as Row));
}

/** Todos os períodos publicados de um regime, em ordem cronológica. */
export async function getPublishedPeriods(regimeSlug: string): Promise<Period[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CALENDARS_TAG);
  const { data, error } = await db()
    .from("calendars")
    .select("year, month, tax_regimes!inner(slug)")
    .eq("status", "published")
    .eq("tax_regimes.slug", regimeSlug)
    .order("year")
    .order("month");
  if (error) throw error;
  return (data ?? []).map((r) => ({ year: r.year, month: r.month }));
}

export type PublicCompany = { name: string; site: string | null; email: string | null; whatsapp: string | null };

/** Dados públicos da Bravio (rodapé do site). */
export async function getCompany(): Promise<PublicCompany> {
  "use cache";
  cacheLife("hours");
  cacheTag(COMPANY_TAG);
  const fallback = { name: "Bravio", site: null, email: null, whatsapp: null };
  const client = publicClient();
  if (!client) return fallback;
  const { data } = await client.from("settings").select("value").eq("key", "company").maybeSingle();
  return { ...fallback, ...((data?.value as Partial<PublicCompany>) ?? {}) };
}

/** Regimes que o visitante pode escolher no cadastro por e-mail (todos os ativos, inclusive sem calendário publicado). */
export async function getSignupRegimes(): Promise<{ slug: string; name: string }[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CALENDARS_TAG);
  const client = publicClient();
  if (!client) return [];
  const { data, error } = await client.from("tax_regimes").select("slug, name").eq("active", true).order("sort_order");
  if (error) throw error;
  return data ?? [];
}
