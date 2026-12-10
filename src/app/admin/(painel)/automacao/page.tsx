import Link from "next/link";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { AutomationSettingsForm } from "@/components/admin/AutomationSettingsForm";
import { ButtonLink, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { CAMPAIGN_STATUS, dateTimeBR, MODE_LABEL } from "@/lib/admin-data";
import { loadSettings } from "@/lib/email/config";

export const metadata = { title: "Automação" };

export default async function AutomacaoPage() {
  const { supabase, staff } = await requireStaff();
  const [{ email, automation }, { data: campaigns }] = await Promise.all([
    loadSettings(supabase),
    supabase
      .from("campaigns")
      .select("id, name, mode, status, scheduled_for, total_recipients, sent_count, failed_count, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const upcoming = (campaigns ?? []).filter((c) => c.status === "scheduled");
  const history = (campaigns ?? []).filter((c) => c.status !== "scheduled");
  const resendReady = Boolean(process.env.RESEND_API_KEY);
  const serverReady = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  return (
    <>
      <PageHeader
        title="Automação de envios"
        text="Envio dos calendários por e-mail para os clientes de cada regime, com agendamento, teste e histórico."
        action={<ButtonLink href="/admin/automacao/nova">+ Novo envio</ButtonLink>}
      />

      {(!resendReady || !serverReady) && (
        <p className="mb-6 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {!resendReady && "Falta a chave RESEND_API_KEY na Vercel: os envios ficam na fila até ela ser adicionada. "}
          {!serverReady && "Falta a chave SUPABASE_SERVICE_ROLE_KEY na Vercel."}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Próximos envios</h2>
          {upcoming.length ? (
            <ul className="space-y-2 text-sm">
              {upcoming.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-4 py-3">
                  <Link href={`/admin/automacao/${c.id}`} className="font-medium hover:text-bravio-lilac">{c.name}</Link>
                  <span className="flex items-center gap-2 text-bravio-gray">
                    {c.scheduled_for ? dateTimeBR(c.scheduled_for) : "—"}
                    <DeleteButton kind="campaign" id={c.id} name={c.name} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhum envio agendado.</p>
          )}
        </Panel>
        <Panel>
          <h2 className="mb-1 text-lg font-semibold">Como funciona</h2>
          <ul className="list-inside list-disc space-y-1 text-sm text-white/70">
            <li>Cada cliente recebe só o calendário do regime dele.</li>
            <li>Ninguém recebe o mesmo calendário duas vezes, a não ser num reenvio por correção.</li>
            <li>Inativos e descadastrados ficam de fora automaticamente.</li>
            <li>Falhas são tentadas de novo depois de 5 e 30 minutos.</li>
            <li>O agendador roda a cada 5 minutos, mesmo com o site fechado.</li>
          </ul>
        </Panel>
      </div>

      <Panel className="mt-6">
        <h2 className="mb-4 text-lg font-semibold">Histórico de envios</h2>
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs text-bravio-gray">
                <tr>
                  <th className="pb-2 font-medium">Campanha</th>
                  <th className="pb-2 font-medium">Tipo</th>
                  <th className="pb-2 font-medium">Data</th>
                  <th className="pb-2 text-right font-medium">Destinatários</th>
                  <th className="pb-2 text-right font-medium">Enviados</th>
                  <th className="pb-2 text-right font-medium">Falhas</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2"><span className="sr-only">Excluir</span></th>
                </tr>
              </thead>
              <tbody>
                {history.map((c) => {
                  const st = CAMPAIGN_STATUS[c.status] ?? CAMPAIGN_STATUS.draft;
                  return (
                    <tr key={c.id} className="border-t border-white/5">
                      <td className="py-3 pr-3">
                        <Link href={`/admin/automacao/${c.id}`} className="font-medium hover:text-bravio-lilac">{c.name}</Link>
                      </td>
                      <td className="py-3 pr-3 text-white/70">{MODE_LABEL[c.mode] ?? c.mode}</td>
                      <td className="py-3 pr-3 whitespace-nowrap text-white/70">{dateTimeBR(c.scheduled_for ?? c.created_at)}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">{c.total_recipients}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">{c.sent_count}</td>
                      <td className={`py-3 pr-3 text-right tabular-nums ${c.failed_count ? "text-red-300" : ""}`}>{c.failed_count}</td>
                      <td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs ${st.cls}`}>{st.label}</span></td>
                      <td className="py-1 text-right">{c.status !== "processing" && <DeleteButton kind="campaign" id={c.id} name={c.name} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-white/60">Nenhum envio ainda. Comece com um envio de teste.</p>
        )}
      </Panel>

      <Panel className="mt-6">
        <h2 className="mb-4 text-lg font-semibold">Configuração de envios</h2>
        <AutomationSettingsForm
          canEdit={staff.role === "admin"}
          initial={{
            fromName: email.from_name,
            fromAddress: email.from_address ?? "",
            replyTo: email.reply_to ?? "",
            mode: automation.default_mode,
            day: automation.default_day,
            time: automation.default_time,
            attachPdf: automation.attach_pdf,
          }}
        />
      </Panel>
    </>
  );
}
