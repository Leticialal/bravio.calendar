import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarStatus } from "@/components/admin/ui";

export type AdminRegime = { id: number; slug: string; name: string; cardTitle: string };

export async function adminRegimes(db: SupabaseClient): Promise<AdminRegime[]> {
  const { data } = await db.from("tax_regimes").select("id, slug, name, card_title").eq("active", true).order("sort_order");
  return (data ?? []).map((r) => ({ id: r.id, slug: r.slug, name: r.name, cardTitle: r.card_title }));
}

export type AdminCalendarRow = {
  id: string;
  regimeId: number;
  regimeName: string;
  regimeSlug: string;
  year: number;
  month: number;
  status: CalendarStatus;
  updatedAt: string;
  obligations: number;
  versions: number;
  hasFile: boolean;
};

export async function adminCalendars(db: SupabaseClient): Promise<AdminCalendarRow[]> {
  const { data } = await db
    .from("calendars")
    .select(
      "id, regime_id, year, month, status, updated_at, current_version_id, tax_regimes(name, slug), calendar_obligations(count), calendar_versions!calendar_versions_calendar_id_fkey(count)",
    )
    .order("year", { ascending: false })
    .order("month", { ascending: false });
  return (data ?? []).map((r) => {
    const reg = r.tax_regimes as unknown as { name: string; slug: string };
    return {
      id: r.id,
      regimeId: r.regime_id,
      regimeName: reg.name,
      regimeSlug: reg.slug,
      year: r.year,
      month: r.month,
      status: r.status,
      updatedAt: r.updated_at,
      obligations: (r.calendar_obligations as unknown as { count: number }[])[0]?.count ?? 0,
      versions: (r.calendar_versions as unknown as { count: number }[])[0]?.count ?? 0,
      hasFile: Boolean(r.current_version_id),
    };
  });
}

export const ACTION_LABELS: Record<string, string> = {
  created: "Rascunho criado",
  updated: "Informações atualizadas",
  published: "Publicado",
  unpublished: "Despublicado",
  file_uploaded: "Arquivo enviado",
  file_replaced: "Arquivo substituído",
};

/** Nomes de obrigações já cadastrados (para corrigir a leitura automática). */
export async function knownObligationNames(db: SupabaseClient): Promise<string[]> {
  const { data } = await db.from("calendar_obligations").select("name").order("created_at", { ascending: false }).limit(1000);
  return [...new Set((data ?? []).map((o) => String(o.name).toUpperCase()))];
}
