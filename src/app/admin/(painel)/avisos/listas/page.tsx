import Link from "next/link";
import { ListManager } from "@/components/admin/ListManager";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { pickerClients } from "@/lib/notice-data";

export const metadata = { title: "Listas de empresas" };

export default async function ListasPage() {
  const { supabase } = await requireStaff();
  const [{ data }, clients] = await Promise.all([
    supabase.from("client_lists").select("id, name, client_list_members(client_id)").order("name"),
    pickerClients(supabase),
  ]);
  const lists = (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    clientIds: (l.client_list_members as unknown as { client_id: string }[]).map((m) => m.client_id),
  }));
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/avisos" className="text-bravio-gray hover:text-white">‹ Avisos</Link></p>
      <PageHeader title="Listas de empresas" text="Grupos de empresas para avisos que não valem para o regime inteiro (ex.: FEEF/FAIN)." />
      <ListManager lists={lists} clients={clients} />
    </>
  );
}
