import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignActions } from "@/components/admin/CampaignActions";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Notice, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { CAMPAIGN_STATUS, dateTimeBR, DELIVERY_STATUS, MODE_LABEL } from "@/lib/admin-data";

export const metadata = { title: "Envio" };

export default async function CampanhaPage({ params, searchParams }: PageProps<"/admin/automacao/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();

  const [{ data: c }, { data: deliveries }] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, name, mode, status, scheduled_for, started_at, finished_at, attach_pdf, is_correction, total_recipients, sent_count, failed_count, test_recipients, created_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("campaign_deliveries")
      .select("id, email, status, attempts, last_error, sent_at, updated_at, clients(contact_name, company_name)")
      .eq("campaign_id", id)
      .order("email")
      .limit(1000),
  ]);
  if (!c) notFound();

  const rows = deliveries ?? [];
  const n = (s: string[]) => rows.filter((d) => s.includes(d.status)).length;
  const stats = [
    { label: "Destinatários", value: rows.length },
    { label: "Enviados", value: n(["sent", "delivered"]) },
    { label: "Pendentes", value: n(["pending", "sending"]) },
    { label: "Com falha", value: n(["failed", "bounced", "complained"]), bad: true },
  ];
  const st = CAMPAIGN_STATUS[c.status] ?? CAMPAIGN_STATUS.draft;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/automacao" className="text-bravio-gray hover:text-white">‹ Automação</Link>
      </p>
      <PageHeader
        title={c.name}
        text={[
          MODE_LABEL[c.mode] ?? c.mode,
          c.scheduled_for ? `programado para ${dateTimeBR(c.scheduled_for)}` : null,
          c.attach_pdf ? "com PDF anexo" : "sem anexo",
          c.is_correction ? "reenvio por correção" : null,
        ].filter(Boolean).join(" · ")}
        action={
          <div className="flex flex-col items-end gap-3">
            <span className="flex items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-sm ${st.cls}`}>{st.label}</span>
              {c.status !== "processing" && <DeleteButton kind="campaign" id={c.id} name={c.name} redirectTo="/admin/automacao" />}
            </span>
            <CampaignActions id={c.id} status={c.status} failed={n(["failed"])} />
          </div>
        }
      />
      {sp.nova && c.status !== "scheduled" && <Notice>Envio criado. Os e-mails estão saindo agora; atualize a página para acompanhar.</Notice>}
      {sp.nova && c.status === "scheduled" && c.scheduled_for && new Date(c.scheduled_for) > new Date() && (
        <Notice>Envio agendado para {dateTimeBR(c.scheduled_for)}.</Notice>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5">
            <p className="text-sm text-white/60">{s.label}</p>
            <p className={`mt-1 text-3xl font-semibold tabular-nums ${s.bad && s.value ? "text-red-300" : ""}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <Panel className="p-0 md:p-0">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-white/60">
            {c.status === "scheduled" ? "A lista de destinatários é montada na hora do envio." : "Nenhum destinatário: não há clientes ativos neste regime, ou todos já receberam este calendário."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs text-bravio-gray">
                <tr>
                  <th className="px-5 py-3 font-medium">Destinatário</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Tentativas</th>
                  <th className="px-5 py-3 font-medium">Quando</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const ds = DELIVERY_STATUS[d.status] ?? DELIVERY_STATUS.pending;
                  const cl = d.clients as unknown as { contact_name: string; company_name: string | null } | null;
                  return (
                    <tr key={d.id} className="border-t border-white/5 align-top">
                      <td className="px-5 py-3">
                        {cl ? <span className="font-medium">{cl.contact_name}</span> : <span className="text-bravio-gray">Teste</span>}
                        <span className="block text-xs text-white/60">{d.email}</span>
                      </td>
                      <td className="px-5 py-3">
                        <span className={ds.cls}>{ds.label}</span>
                        {d.last_error && <span className="block max-w-sm text-xs text-red-300">{d.last_error}</span>}
                      </td>
                      <td className="px-5 py-3 tabular-nums">{d.attempts}</td>
                      <td className="px-5 py-3 whitespace-nowrap text-white/70">{dateTimeBR(d.sent_at ?? d.updated_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
