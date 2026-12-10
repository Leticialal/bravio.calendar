import Link from "next/link";
import { notFound } from "next/navigation";
import { ManualWhatsAppList } from "@/components/admin/ManualWhatsAppList";
import { Notice, PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { monthName } from "@/lib/calendar";
import { loadSettings, siteUrl } from "@/lib/email/config";
import { manualSends, regimeWhatsAppClients } from "@/lib/manual-data";
import { monthHref } from "@/lib/routes";
import { calendarWhatsAppText } from "@/lib/whatsapp-manual";

export const metadata = { title: "Enviar calendário pelo WhatsApp" };

export default async function CalendarioWhatsAppPage({ params }: PageProps<"/admin/calendarios/[id]/whatsapp">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { data: cal } = await supabase.from("calendars").select("id, year, month, status, regime_id, tax_regimes(name, slug)").eq("id", id).maybeSingle();
  if (!cal) notFound();
  const reg = cal.tax_regimes as unknown as { name: string; slug: string };
  const [clients, sends, { email }] = await Promise.all([
    regimeWhatsAppClients(supabase, cal.regime_id),
    manualSends(supabase, "calendar_id", cal.id),
    loadSettings(supabase),
  ]);
  const url = `${siteUrl()}${monthHref(reg.slug, cal.year, cal.month)}`;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/admin/calendarios/${cal.id}`} className="text-bravio-gray hover:text-white">‹ {reg.name} — {monthName(cal.month)} de {cal.year}</Link></p>
      <PageHeader title="Enviar calendário pelo WhatsApp" text="A mensagem leva o link do calendário; o WhatsApp mostra a imagem do calendário como prévia." />
      {cal.status !== "published" && <Notice tone="warn">Este calendário não está publicado: o link não vai abrir para o cliente. Publique antes de enviar.</Notice>}
      <ManualWhatsAppList
        target="calendar"
        targetId={cal.id}
        items={clients.map((c) => ({
          clientId: c.id,
          name: c.name,
          company: c.company,
          phone: c.phone,
          text: calendarWhatsAppText({ name: c.name, month: monthName(cal.month), year: cal.year, regime: reg.name, url, signature: email.signature }),
          sentAt: sends.get(c.id)?.sentAt ?? null,
          sentBy: sends.get(c.id)?.by ?? null,
        }))}
      />
    </>
  );
}
