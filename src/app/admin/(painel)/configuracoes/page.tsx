import Link from "next/link";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { CompanyForm, EmailTextsForm } from "@/components/admin/SettingsForms";
import { PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { formatWhatsapp, normalizeWhatsapp } from "@/lib/clients";
import { loadSettings, siteUrl } from "@/lib/email/config";
import { WhatsAppSettingsForm } from "@/components/admin/WhatsAppSettingsForm";
import { loadWhatsApp } from "@/lib/whatsapp";

export const metadata = { title: "Configurações" };

const PALETTE = [
  ["Roxo escuro", "#171329"],
  ["Roxo intermediário", "#35235F"],
  ["Roxo vibrante", "#7137C8"],
  ["Lilás", "#B98AEF"],
  ["Branco", "#FFFFFF"],
  ["Preto", "#0B0B0D"],
  ["Cinza", "#92909C"],
];

export default async function ConfiguracoesPage() {
  const { supabase, staff } = await requireStaff();
  const [{ email, company }, waCfg] = await Promise.all([loadSettings(supabase), loadWhatsApp(supabase)]);
  const isAdmin = staff.role === "admin";
  const webhookReady = Boolean(process.env.RESEND_WEBHOOK_SECRET);
  const wa = company.whatsapp ? normalizeWhatsapp(company.whatsapp) : null;

  return (
    <>
      <PageHeader title="Configurações" text={isAdmin ? undefined : "Só administradores alteram estas configurações."} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Dados da Bravio</h2>
          <CompanyForm
            canEdit={isAdmin}
            initial={{
              name: company.name,
              site: company.site ?? "",
              email: company.email ?? "",
              whatsapp: wa && wa !== "invalid" ? formatWhatsapp(wa) : (company.whatsapp ?? ""),
            }}
          />
        </Panel>

        <Panel>
          <h2 className="mb-4 text-lg font-semibold">Textos do e-mail</h2>
          <EmailTextsForm canEdit={isAdmin} initial={{ closing: email.closing, signature: email.signature, footerNote: email.footer_note }} />
          <p className="mt-4 text-sm text-white/60">
            Remetente atual: <b className="text-white">{email.from_name} &lt;{email.from_address}&gt;</b>
            {email.reply_to && <> · respostas para {email.reply_to}</>}.{" "}
            <Link href="/admin/automacao" className="font-semibold text-bravio-lilac">Alterar em Automação</Link>
          </p>
        </Panel>

        <Panel>
          <h2 className="mb-1 text-lg font-semibold">Identidade visual</h2>
          <p className="mb-4 text-sm text-white/60">Cores, fonte (Inter) e logo seguem o guia da marca e são usados no site, no painel e nos e-mails.</p>
          <div className="bg-bravio-card mb-4 flex items-center rounded-2xl p-5">
            <BravioLogo className="h-7 w-auto text-white" />
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PALETTE.map(([name, hex]) => (
              <li key={hex} className="flex items-center gap-2 text-xs">
                <span className="size-6 shrink-0 rounded-full border border-white/20" style={{ background: hex }} />
                <span>
                  {name}
                  <span className="block font-mono text-bravio-gray">{hex}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <h2 className="mb-1 text-lg font-semibold">Usuários e permissões</h2>
          <p className="mb-4 text-sm text-white/60">Convide pessoas da equipe, defina quem é administrador ou editor e desative acessos.</p>
          {isAdmin ? (
            <Link href="/admin/configuracoes/usuarios" className="inline-flex min-h-11 items-center rounded-full bg-bravio-violet px-5 text-sm font-semibold">
              Gerenciar usuários
            </Link>
          ) : (
            <p className="text-xs text-bravio-gray">Disponível para administradores.</p>
          )}
        </Panel>

        <Panel className="xl:col-span-2">
          <h2 id="whatsapp" className="mb-1 scroll-mt-24 text-lg font-semibold">WhatsApp</h2>
          <p className="mb-4 text-sm text-white/60">Envio de avisos pela API oficial do WhatsApp (Meta).</p>
          <div className="grid gap-8 lg:grid-cols-2">
            <WhatsAppSettingsForm
              canEdit={isAdmin}
              tokenReady={Boolean(process.env.WHATSAPP_ACCESS_TOKEN)}
              initial={{
                enabled: waCfg.enabled,
                phoneNumberId: waCfg.phone_number_id ?? "",
                displayNumber: waCfg.display_number ?? "",
                templateName: waCfg.template_name,
                templateLanguage: waCfg.template_language,
              }}
            />
            <div className="text-sm text-white/75">
              <p className="mb-2 font-semibold text-white">Como configurar (uma vez)</p>
              <ol className="list-inside list-decimal space-y-1.5">
                <li>Crie a conta em <b>business.facebook.com</b> e verifique a empresa.</li>
                <li>No <b>WhatsApp Manager</b>, adicione o número que vai enviar os avisos. Ele não pode estar em uso no app do WhatsApp.</li>
                <li>
                  Crie o modelo <code className="rounded bg-black/40 px-1">{waCfg.template_name}</code>, categoria <b>Utilidade</b>, idioma <b>Português (BR)</b>, cabeçalho <b>Imagem</b> e corpo:
                  <span className="mt-1 block rounded-lg bg-black/40 p-2 font-mono text-xs">Olá, {"{{1}}"}! {"{{2}}"} Vencimento: {"{{3}}"}.</span>
                </li>
                <li>Gere um <b>token permanente</b> (usuário do sistema) e adicione na Vercel como <code className="rounded bg-black/40 px-1">WHATSAPP_ACCESS_TOKEN</code> (Sensitive). Depois, faça um novo deploy.</li>
                <li>Copie o <b>Phone number ID</b> para o campo ao lado, ative e salve.</li>
              </ol>
              <p className="mt-3 text-xs text-bravio-gray">A Meta cobra por mensagem enviada. Envie só para clientes que aceitaram receber avisos por WhatsApp; no cadastro de cada cliente dá para desligar o WhatsApp.</p>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-2">
          <h2 className="mb-1 text-lg font-semibold">Confirmação de entrega (opcional)</h2>
          <p className="text-sm text-white/60">
            Com isto ligado, o histórico de envios mostra quando o e-mail foi <b>entregue</b>, <b>devolvido</b> ou <b>marcado como spam</b>. Quem marca como spam é descadastrado automaticamente.
          </p>
          <p className={`mt-3 text-sm font-semibold ${webhookReady ? "text-emerald-300" : "text-amber-200"}`}>
            {webhookReady ? "Ligado." : "Ainda não configurado."}
          </p>
          {!webhookReady && (
            <ol className="mt-3 list-inside list-decimal space-y-1 text-sm text-white/75">
              <li>No Resend, abra <b>Webhooks → Add Webhook</b>.</li>
              <li>
                Endpoint: <code className="rounded bg-black/40 px-1.5 py-0.5">{siteUrl()}/api/webhooks/resend</code>
              </li>
              <li>Eventos: <b>email.delivered</b>, <b>email.bounced</b>, <b>email.complained</b> e <b>email.failed</b>.</li>
              <li>Copie o <b>Signing Secret</b> e adicione na Vercel como <code className="rounded bg-black/40 px-1.5 py-0.5">RESEND_WEBHOOK_SECRET</code> (tipo Sensitive). Depois, faça um novo deploy.</li>
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
