import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { NoticeActions } from "@/components/admin/NoticeActions";
import { NoticeManualList } from "@/components/admin/NoticeManualList";
import { Notice, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { CAMPAIGN_STATUS, dateTimeBR, DELIVERY_STATUS } from "@/lib/admin-data";
import { formatWhatsapp } from "@/lib/clients";
import { pendingReminder } from "@/lib/reminders";

export const metadata = { title: "Aviso" };

export default async function AvisoPage({ params, searchParams }: PageProps<"/admin/avisos/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();
  const [{ data: n }, { data: deliveries }] = await Promise.all([
    supabase
      .from("notices")
      .select("id, title, label, message, due_date, send_at, channels, manual_whatsapp, audience, test_whatsapps, regime_id, list_id, status, image_path, tax_regimes(name), client_lists(name), notice_targets(count)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("notice_deliveries")
      .select("id, channel, address, status, attempts, last_error, sent_at, updated_at, clients(contact_name, company_name)")
      .eq("notice_id", id)
      .order("channel")
      .order("address")
      .limit(2000),
  ]);
  if (!n) notFound();
  const reminder = n.manual_whatsapp ? await pendingReminder(supabase, "notice", n.id) : null;
  const canManual = n.audience !== "test" || (n.test_whatsapps ?? []).length > 0;
  const showManual = n.manual_whatsapp && canManual && n.status !== "cancelled";
  const hasAuto = n.channels.length > 0;

  const rows = deliveries ?? [];
  const count = (s: string[], ch?: string) => rows.filter((d) => s.includes(d.status) && (!ch || d.channel === ch)).length;
  const st = CAMPAIGN_STATUS[n.status] ?? CAMPAIGN_STATUS.draft;
  const who =
    n.audience === "regime"
      ? `Todos do ${(n.tax_regimes as unknown as { name: string } | null)?.name}`
      : n.audience === "list"
        ? `Lista ${(n.client_lists as unknown as { name: string } | null)?.name ?? "(apagada)"}`
        : n.audience === "clients"
          ? `${(n.notice_targets as unknown as { count: number }[])[0]?.count ?? 0} empresas escolhidas`
          : "Teste";

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/avisos" className="text-bravio-gray hover:text-white">‹ Avisos</Link></p>
      <PageHeader
        title={n.title}
        text={[
          n.label || "Aviso de vencimento",
          n.due_date ? `vence ${n.due_date.split("-").reverse().join("/")}` : null,
          `envio ${dateTimeBR(n.send_at)}`,
          [...n.channels.map((c: string) => (c === "email" ? "e-mail" : "WhatsApp")), ...(n.manual_whatsapp ? ["WhatsApp manual"] : [])].join(" + "),
          who,
        ].filter(Boolean).join(" · ")}
        action={
          <div className="flex flex-col items-end gap-3">
            <span className="flex items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-sm ${st.cls}`}>{st.label}</span>
              {n.status !== "processing" && <DeleteButton kind="notice" id={n.id} name={n.title} redirectTo="/admin/avisos" />}
            </span>
            {canManual && !showManual && n.status !== "cancelled" && (
              <Link href={`/admin/avisos/${n.id}/whatsapp`} className="inline-flex min-h-11 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#0b2e1a]">
                Enviar pelo WhatsApp (manual)
              </Link>
            )}
            <NoticeActions id={n.id} status={n.status} failed={count(["failed"])} />
          </div>
        }
      />
      {sp.novo && n.status === "scheduled" && new Date(n.send_at) > new Date() && <Notice>Aviso agendado para {dateTimeBR(n.send_at)}.</Notice>}
      {reminder && n.status !== "cancelled" && (
        <Notice>Lembrete do WhatsApp manual programado: no dia {dateTimeBR(reminder.remind_at)} a equipe recebe um e-mail com o botão para a lista de envio.</Notice>
      )}
      {sp.novo && n.status !== "scheduled" && hasAuto && <Notice>Aviso criado. Os envios estão saindo; atualize a página para acompanhar.</Notice>}

      {showManual && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-semibold">WhatsApp manual: clientes deste aviso</h2>
          <NoticeManualList supabase={supabase} n={n} />
        </section>
      )}

      {hasAuto && <h2 className="mb-3 text-xl font-semibold">Envios automáticos ({n.channels.map((c: string) => (c === "email" ? "e-mail" : "WhatsApp")).join(" e ")})</h2>}
      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {hasAuto ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Destinatários", value: rows.length },
            { label: "Enviados", value: count(["sent", "delivered"]) },
            { label: "Na fila", value: count(["pending", "sending"]) },
            { label: "Com falha", value: count(["failed", "bounced", "complained"]), bad: true },
          ].map((s) => (
            <div key={s.label} className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5">
              <p className="text-sm text-white/60">{s.label}</p>
              <p className={`mt-1 text-3xl font-semibold tabular-nums ${s.bad && s.value ? "text-red-300" : ""}`}>{s.value}</p>
            </div>
          ))}
        </div> : <div />}
        <div className="overflow-hidden rounded-2xl border border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/avisos/${n.id}/imagem`} alt="Arte do aviso" className="w-full" />
          <p className="p-3 text-xs whitespace-pre-line text-white/70">{n.message}</p>
        </div>
      </div>

      {hasAuto && <Panel className="p-0 md:p-0">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-white/60">
            {n.status === "scheduled" ? "A lista de destinatários é montada na hora do envio." : "Nenhum destinatário (sem clientes ativos com esse canal)."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs text-bravio-gray">
                <tr>
                  <th className="px-5 py-3 font-medium">Destinatário</th>
                  <th className="px-5 py-3 font-medium">Canal</th>
                  <th className="px-5 py-3 font-medium">Status</th>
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
                        {cl ? <span className="font-medium">{cl.company_name || cl.contact_name}</span> : <span className="text-bravio-gray">Teste</span>}
                        <span className="block text-xs text-white/60">{d.channel === "whatsapp" ? formatWhatsapp(d.address) : d.address}</span>
                      </td>
                      <td className="px-5 py-3">{d.channel === "email" ? "E-mail" : "WhatsApp"}</td>
                      <td className="px-5 py-3">
                        <span className={ds.cls}>{ds.label}</span>
                        {d.last_error && <span className="block max-w-sm text-xs text-red-300">{d.last_error}</span>}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-white/70">{dateTimeBR(d.sent_at ?? d.updated_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>}
    </>
  );
}
