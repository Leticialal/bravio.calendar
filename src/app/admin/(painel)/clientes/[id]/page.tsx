import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientForm } from "@/components/admin/ClientForm";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Notice, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminRegimes } from "@/lib/admin-data";
import { formatWhatsapp, type RegimeSlug } from "@/lib/clients";
import { monthName } from "@/lib/calendar";

export const metadata = { title: "Cliente" };

const STATUS_PT: Record<string, string> = {
  pending: "Pendente",
  sending: "Enviando",
  sent: "Enviado",
  delivered: "Entregue",
  bounced: "Devolvido",
  complained: "Marcado como spam",
  failed: "Falhou",
  skipped: "Ignorado",
};

export default async function ClientePage({ params, searchParams }: PageProps<"/admin/clientes/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();

  const [{ data: c }, regimes, { data: sends }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, contact_name, company_name, email, whatsapp, whatsapp_opt_out, status, notes, unsubscribed_at, created_at, client_group_members(distribution_groups(tax_regimes(slug)))")
      .eq("id", id)
      .maybeSingle(),
    adminRegimes(supabase),
    supabase
      .from("campaign_deliveries")
      .select("id, status, sent_at, updated_at, last_error, campaigns(name), calendars(year, month, tax_regimes(name))")
      .eq("client_id", id)
      .order("updated_at", { ascending: false })
      .limit(50),
  ]);
  if (!c) notFound();

  const current = (c.client_group_members as unknown as { distribution_groups: { tax_regimes: { slug: RegimeSlug } } }[]).map(
    (m) => m.distribution_groups.tax_regimes.slug,
  );
  const dt = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/clientes" className="text-bravio-gray hover:text-white">
          ‹ Clientes
        </Link>
      </p>
      <PageHeader
        title={c.contact_name}
        text={[c.company_name, c.email, formatWhatsapp(c.whatsapp)].filter(Boolean).join(" · ")}
        action={
          <span className="flex items-center gap-2 text-sm text-bravio-gray">
            Excluir cliente
            <DeleteButton kind="client" id={c.id} name={c.company_name ? `${c.contact_name} (${c.company_name})` : c.contact_name} redirectTo="/admin/clientes" />
          </span>
        }
      />
      {sp.ok && <Notice>Cliente salvo.</Notice>}
      {c.unsubscribed_at && (
        <Notice tone="warn">Este cliente pediu para não receber mais os e-mails em {dt(c.unsubscribed_at)}. Ele não entra nos envios automáticos.</Notice>
      )}

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <ClientForm
          regimes={regimes.map((r) => ({ slug: r.slug as RegimeSlug, name: r.name }))}
          initial={{
            id: c.id,
            name: c.contact_name,
            company: c.company_name ?? "",
            email: c.email,
            whatsapp: formatWhatsapp(c.whatsapp),
            regimes: current,
            active: c.status === "active",
            whatsappOptOut: c.whatsapp_opt_out,
            notes: c.notes ?? "",
          }}
        />
        <Panel className="self-start">
          <h2 className="mb-4 text-lg font-semibold">Histórico de envios</h2>
          {sends?.length ? (
            <ul className="space-y-3 text-sm">
              {sends.map((s) => {
                const cal = s.calendars as unknown as { year: number; month: number; tax_regimes: { name: string } } | null;
                return (
                  <li key={s.id} className="border-b border-white/5 pb-3 last:border-0">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">{cal ? `${monthName(cal.month)} ${cal.year} — ${cal.tax_regimes.name}` : "Calendário"}</span>
                      <span className={s.status === "failed" || s.status === "bounced" ? "text-red-300" : "text-emerald-300"}>{STATUS_PT[s.status] ?? s.status}</span>
                    </div>
                    <p className="text-xs text-bravio-gray">{dt(s.sent_at ?? s.updated_at)}</p>
                    {s.last_error && <p className="text-xs text-red-300">{s.last_error}</p>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhum envio ainda. Os envios aparecem aqui quando a automação de e-mail (Etapa 4) estiver ativa.</p>
          )}
          <p className="mt-4 text-xs text-bravio-gray">Cadastrado em {dt(c.created_at)}</p>
        </Panel>
      </div>
    </>
  );
}
