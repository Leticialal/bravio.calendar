import Link from "next/link";
import { NewCampaignForm } from "@/components/admin/NewCampaignForm";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminCalendars } from "@/lib/admin-data";
import { monthName } from "@/lib/calendar";
import { loadSettings } from "@/lib/email/config";

export const metadata = { title: "Novo envio" };

export default async function NovaCampanhaPage({ searchParams }: PageProps<"/admin/automacao/nova">) {
  const sp = await searchParams;
  const { supabase, staff } = await requireStaff();
  const [calendars, { data: groups }, { data: principal }, { automation }] = await Promise.all([
    adminCalendars(supabase),
    supabase.from("distribution_groups").select("id, regime_id").eq("active", true),
    supabase.from("campaigns").select("calendar_id").like("idempotency_key", "principal:%"),
    loadSettings(supabase),
  ]);

  // Clientes ativos e não descadastrados por regime
  const counts = new Map<number, number>();
  for (const g of groups ?? []) {
    const { count } = await supabase
      .from("client_group_members")
      .select("client_id, clients!inner(status, unsubscribed_at)", { count: "exact", head: true })
      .eq("group_id", g.id)
      .eq("clients.status", "active")
      .is("clients.unsubscribed_at", null);
    counts.set(g.regime_id, (counts.get(g.regime_id) ?? 0) + (count ?? 0));
  }
  const sent = new Set((principal ?? []).map((p) => p.calendar_id));
  const calendarId = typeof sp.calendario === "string" ? sp.calendario : undefined;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/automacao" className="text-bravio-gray hover:text-white">‹ Automação</Link>
      </p>
      <PageHeader title="Novo envio" text="Comece com um teste para conferir o e-mail antes de mandar para os clientes." />
      <NewCampaignForm
        staffEmail={staff.email}
        attachDefault={automation.attach_pdf}
        resendReady={Boolean(process.env.RESEND_API_KEY)}
        defaultCalendarId={calendarId}
        calendars={calendars.map((c) => ({
          id: c.id,
          label: `${monthName(c.month)} ${c.year} — ${c.regimeName}`,
          published: c.status === "published",
          recipients: counts.get(c.regimeId) ?? 0,
          alreadySent: sent.has(c.id),
          hasFile: c.hasFile,
        }))}
      />
    </>
  );
}
