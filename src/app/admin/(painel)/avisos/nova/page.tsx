import Link from "next/link";
import { NoticeForm, type UpcomingObligation } from "@/components/admin/NoticeForm";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminRegimes } from "@/lib/admin-data";
import { clientLists, pickerClients } from "@/lib/notice-data";
import { loadWhatsApp, whatsappReady } from "@/lib/whatsapp";

export const metadata = { title: "Novo aviso" };

export default async function NovoAvisoPage() {
  const { supabase, staff } = await requireStaff();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const [regimes, lists, clients, wa, { data: obs }, { data: groups }] = await Promise.all([
    adminRegimes(supabase),
    clientLists(supabase),
    pickerClients(supabase),
    loadWhatsApp(supabase),
    supabase
      .from("calendar_obligations")
      .select("id, due_date, name, calendars!inner(status, regime_id, tax_regimes(name))")
      .eq("calendars.status", "published")
      .gte("due_date", today)
      .order("due_date")
      .limit(60),
    supabase.from("distribution_groups").select("id, regime_id").eq("active", true),
  ]);

  const regimeCounts: Record<number, number> = {};
  for (const g of groups ?? []) {
    const { count } = await supabase
      .from("client_group_members")
      .select("client_id, clients!inner(status)", { count: "exact", head: true })
      .eq("group_id", g.id)
      .eq("clients.status", "active");
    regimeCounts[g.regime_id] = (regimeCounts[g.regime_id] ?? 0) + (count ?? 0);
  }

  const obligations: UpcomingObligation[] = (obs ?? []).map((o) => {
    const cal = o.calendars as unknown as { regime_id: number; tax_regimes: { name: string } };
    return {
      key: o.id,
      name: o.name,
      dueDate: o.due_date,
      regimeId: cal.regime_id,
      label: `${o.due_date.split("-").reverse().slice(0, 2).join("/")} — ${o.name} (${cal.tax_regimes.name})`,
    };
  });

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/avisos" className="text-bravio-gray hover:text-white">‹ Avisos</Link></p>
      <PageHeader title="Novo aviso" text="Comece com um envio de teste para conferir como chega no e-mail e no WhatsApp." />
      <NoticeForm
        regimes={regimes.map((r) => ({ id: r.id, name: r.name }))}
        lists={lists}
        clients={clients}
        obligations={obligations}
        whatsappReady={whatsappReady(wa)}
        staffEmail={staff.email}
        regimeCounts={regimeCounts}
      />
    </>
  );
}
