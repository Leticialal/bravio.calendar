import Link from "next/link";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { ButtonLink, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { CAMPAIGN_STATUS, dateTimeBR } from "@/lib/admin-data";

export const metadata = { title: "Avisos" };

const AUD: Record<string, string> = { regime: "Regime", clients: "Empresas escolhidas", list: "Lista", test: "Teste" };

export default async function AvisosPage() {
  const { supabase } = await requireStaff();
  const { data } = await supabase
    .from("notices")
    .select("id, title, due_date, send_at, channels, manual_whatsapp, audience, status, total_recipients, sent_count, failed_count, tax_regimes(name), client_lists(name)")
    .neq("status", "draft")
    .order("send_at", { ascending: false })
    .limit(100);
  const rows = data ?? [];
  const upcoming = rows.filter((n) => n.status === "scheduled").reverse();
  const history = rows.filter((n) => n.status !== "scheduled");
  const who = (n: (typeof rows)[number]) =>
    n.audience === "regime"
      ? (n.tax_regimes as unknown as { name: string } | null)?.name
      : n.audience === "list"
        ? `Lista ${(n.client_lists as unknown as { name: string } | null)?.name ?? ""}`
        : AUD[n.audience];
  const ch = (c: string[], manual?: boolean) => [...c.map((x) => (x === "email" ? "E-mail" : "WhatsApp")), ...(manual ? ["WhatsApp manual"] : [])].join(" + ");

  return (
    <>
      <PageHeader
        title="Avisos de vencimento"
        text="Lembretes avulsos no dia do vencimento, por e-mail e WhatsApp, para um regime inteiro ou só para algumas empresas."
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/avisos/listas" variant="ghost">Listas de empresas</ButtonLink>
            <ButtonLink href="/admin/avisos/nova">+ Novo aviso</ButtonLink>
          </div>
        }
      />

      <Panel className="mb-6">
        <h2 className="mb-4 text-lg font-semibold">Próximos avisos</h2>
        {upcoming.length ? (
          <ul className="space-y-2 text-sm">
            {upcoming.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-4 py-3">
                <Link href={`/admin/avisos/${n.id}`} className="font-medium hover:text-bravio-lilac">
                  {n.title} {n.due_date && <span className="text-white/60">· vence {n.due_date.split("-").reverse().join("/")}</span>}
                </Link>
                <span className="flex items-center gap-2 text-bravio-gray">
                  {dateTimeBR(n.send_at)} · {ch(n.channels, n.manual_whatsapp)} · {who(n)}
                  <DeleteButton kind="notice" id={n.id} name={n.title} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/60">Nenhum aviso agendado. <Link href="/admin/avisos/nova" className="font-semibold text-bravio-lilac">Criar aviso</Link></p>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-4 text-lg font-semibold">Histórico</h2>
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs text-bravio-gray">
                <tr>
                  <th className="pb-2 font-medium">Aviso</th>
                  <th className="pb-2 font-medium">Enviado em</th>
                  <th className="pb-2 font-medium">Canais</th>
                  <th className="pb-2 font-medium">Para</th>
                  <th className="pb-2 text-right font-medium">Enviados</th>
                  <th className="pb-2 text-right font-medium">Falhas</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2"><span className="sr-only">Excluir</span></th>
                </tr>
              </thead>
              <tbody>
                {history.map((n) => {
                  const st = CAMPAIGN_STATUS[n.status] ?? CAMPAIGN_STATUS.draft;
                  return (
                    <tr key={n.id} className="border-t border-white/5">
                      <td className="py-3 pr-3"><Link href={`/admin/avisos/${n.id}`} className="font-medium hover:text-bravio-lilac">{n.title}</Link></td>
                      <td className="py-3 pr-3 whitespace-nowrap text-white/70">{dateTimeBR(n.send_at)}</td>
                      <td className="py-3 pr-3 text-white/70">{ch(n.channels, n.manual_whatsapp)}</td>
                      <td className="py-3 pr-3 text-white/70">{who(n)}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">{n.sent_count}/{n.total_recipients}</td>
                      <td className={`py-3 pr-3 text-right tabular-nums ${n.failed_count ? "text-red-300" : ""}`}>{n.failed_count}</td>
                      <td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs ${st.cls}`}>{st.label}</span></td>
                      <td className="py-1 text-right">{n.status !== "processing" && <DeleteButton kind="notice" id={n.id} name={n.title} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-white/60">Nenhum aviso enviado ainda.</p>
        )}
      </Panel>
    </>
  );
}
