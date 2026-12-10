import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ManualClient = { id: string; name: string; company: string | null; phone: string };

const COLS = "id, contact_name, company_name, whatsapp";
const mapRows = (data: { id: string; contact_name: string; company_name: string | null; whatsapp: string | null }[] | null): ManualClient[] =>
  (data ?? []).filter((c) => c.whatsapp).map((c) => ({ id: c.id, name: c.contact_name, company: c.company_name, phone: c.whatsapp! }));

/** Clientes ativos, com WhatsApp e que aceitam avisos, de um regime. */
export async function regimeWhatsAppClients(db: SupabaseClient, regimeId: number) {
  const { data } = await db
    .from("clients")
    .select(`${COLS}, client_group_members!inner(distribution_groups!inner(regime_id))`)
    .eq("status", "active")
    .eq("whatsapp_opt_out", false)
    .not("whatsapp", "is", null)
    .eq("client_group_members.distribution_groups.regime_id", regimeId)
    .order("company_name", { nullsFirst: false })
    .limit(5000);
  return mapRows(data);
}

export async function listWhatsAppClients(db: SupabaseClient, listId: string) {
  const { data } = await db
    .from("clients")
    .select(`${COLS}, client_list_members!inner(list_id)`)
    .eq("status", "active")
    .eq("whatsapp_opt_out", false)
    .not("whatsapp", "is", null)
    .eq("client_list_members.list_id", listId)
    .order("company_name", { nullsFirst: false });
  return mapRows(data);
}

export async function targetWhatsAppClients(db: SupabaseClient, noticeId: string) {
  const { data } = await db
    .from("clients")
    .select(`${COLS}, notice_targets!inner(notice_id)`)
    .eq("status", "active")
    .eq("whatsapp_opt_out", false)
    .not("whatsapp", "is", null)
    .eq("notice_targets.notice_id", noticeId)
    .order("company_name", { nullsFirst: false });
  return mapRows(data);
}

/** Envios manuais já registrados: cliente → quando e quem. */
export async function manualSends(db: SupabaseClient, col: "notice_id" | "calendar_id", id: string) {
  const { data } = await db.from("whatsapp_manual_sends").select("client_id, sent_at, sent_by").eq(col, id);
  const ids = [...new Set((data ?? []).map((s) => s.sent_by).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from("admin_profiles").select("user_id, full_name").in("user_id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.user_id, p.full_name.split(" ")[0]]));
  return new Map((data ?? []).map((s) => [s.client_id, { sentAt: s.sent_at as string, by: s.sent_by ? (names.get(s.sent_by) ?? null) : null }]));
}
