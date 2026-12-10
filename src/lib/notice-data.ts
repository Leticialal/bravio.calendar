import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PickerClient } from "@/components/admin/ClientPicker";

/** Clientes ativos para os seletores de empresas. */
export async function pickerClients(db: SupabaseClient): Promise<PickerClient[]> {
  const { data } = await db
    .from("clients")
    .select("id, contact_name, company_name, whatsapp, client_group_members(distribution_groups(tax_regimes(name)))")
    .eq("status", "active")
    .order("company_name", { nullsFirst: false })
    .limit(5000);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.contact_name,
    company: c.company_name,
    hasWhatsapp: Boolean(c.whatsapp),
    regimes: (c.client_group_members as unknown as { distribution_groups: { tax_regimes: { name: string } | null } | null }[])
      .map((m) => m.distribution_groups?.tax_regimes?.name)
      .filter(Boolean) as string[],
  }));
}

export async function clientLists(db: SupabaseClient) {
  const { data } = await db.from("client_lists").select("id, name, client_list_members(count)").order("name");
  return (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    count: (l.client_list_members as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}
