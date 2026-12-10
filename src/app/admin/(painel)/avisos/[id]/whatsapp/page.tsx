import Link from "next/link";
import { notFound } from "next/navigation";
import { ManualWhatsAppList } from "@/components/admin/ManualWhatsAppList";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { loadSettings, siteUrl } from "@/lib/email/config";
import { listWhatsAppClients, manualSends, regimeWhatsAppClients, targetWhatsAppClients } from "@/lib/manual-data";
import { noticeWhatsAppText } from "@/lib/whatsapp-manual";

export const metadata = { title: "Enviar aviso pelo WhatsApp" };

export default async function AvisoWhatsAppPage({ params }: PageProps<"/admin/avisos/[id]/whatsapp">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { data: n } = await supabase.from("notices").select("id, title, message, due_date, audience, regime_id, list_id, status, test_whatsapps").eq("id", id).maybeSingle();
  if (!n) notFound();
  const isTest = n.audience === "test";

  const [clients, sends, { email }] = await Promise.all([
    isTest
      ? Promise.resolve(((n.test_whatsapps ?? []) as string[]).map((phone, i) => ({ id: `teste-${i}`, name: "Teste", company: null as string | null, phone })))
      : n.audience === "regime" ? regimeWhatsAppClients(supabase, n.regime_id!) : n.audience === "list" ? listWhatsAppClients(supabase, n.list_id!) : targetWhatsAppClients(supabase, n.id),
    manualSends(supabase, "notice_id", n.id),
    loadSettings(supabase),
  ]);
  const due = n.due_date ? n.due_date.split("-").reverse().join("/") : null;
  const url = `${siteUrl()}/avisos/${n.id}`;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/admin/avisos/${n.id}`} className="text-bravio-gray hover:text-white">‹ {n.title}</Link></p>
      <PageHeader
        title="Enviar pelo WhatsApp"
        text={`${isTest ? "Teste · " : ""}${n.title}${due ? ` · vence ${due}` : ""}. A mensagem leva um link do aviso; o WhatsApp mostra a arte como prévia.`}
      />
      <ManualWhatsAppList
        target="notice"
        targetId={n.id}
        track={!isTest}
        items={clients.map((c) => ({
          clientId: c.id,
          name: c.name,
          company: c.company,
          phone: c.phone,
          text: noticeWhatsAppText({ name: c.name, title: n.title, due, message: n.message, url, signature: email.signature }),
          sentAt: sends.get(c.id)?.sentAt ?? null,
          sentBy: sends.get(c.id)?.by ?? null,
        }))}
      />
    </>
  );
}
