import Link from "next/link";
import { notFound } from "next/navigation";
import { ManualWhatsAppList } from "@/components/admin/ManualWhatsAppList";
import { ReminderForm } from "@/components/admin/ReminderForm";
import { Notice, PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { monthName } from "@/lib/calendar";
import { loadSettings, siteUrl } from "@/lib/email/config";
import { manualSends, regimeWhatsAppClients } from "@/lib/manual-data";
import { pendingReminder } from "@/lib/reminders";
import { dateTimeBR } from "@/lib/admin-data";
import { monthHref } from "@/lib/routes";
import { calendarWhatsAppText } from "@/lib/whatsapp-manual";

export const metadata = { title: "Enviar calendário pelo WhatsApp" };

/** Sugestão: o dia do envio programado (Automação) no mês do calendário; se já passou, amanhã. */
function suggestDate(year: number, month: number, defaultDay: number) {
  const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
  const day = String(Math.min(28, Math.max(1, defaultDay || 1))).padStart(2, "0");
  const s = `${year}-${String(month).padStart(2, "0")}-${day}`;
  return s <= ymd(new Date()) ? ymd(new Date(Date.now() + 86_400_000)) : s;
}

export default async function CalendarioWhatsAppPage({ params }: PageProps<"/admin/calendarios/[id]/whatsapp">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { data: cal } = await supabase.from("calendars").select("id, year, month, status, regime_id, tax_regimes(name, slug)").eq("id", id).maybeSingle();
  if (!cal) notFound();
  const reg = cal.tax_regimes as unknown as { name: string; slug: string };
  const [clients, sends, { email, automation }, reminder] = await Promise.all([
    regimeWhatsAppClients(supabase, cal.regime_id),
    manualSends(supabase, "calendar_id", cal.id),
    loadSettings(supabase),
    pendingReminder(supabase, "calendar", cal.id),
  ]);
  const suggestion = suggestDate(cal.year, cal.month, automation.default_day);
  const current = reminder
    ? (() => {
        const [d, t] = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(reminder.remind_at)).split(" ");
        return { date: d, time: t, label: dateTimeBR(reminder.remind_at) };
      })()
    : null;
  const url = `${siteUrl()}${monthHref(reg.slug, cal.year, cal.month)}`;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/admin/calendarios/${cal.id}`} className="text-bravio-gray hover:text-white">‹ {reg.name} — {monthName(cal.month)} de {cal.year}</Link></p>
      <PageHeader title="Enviar calendário pelo WhatsApp" text="A mensagem leva o link do calendário; o WhatsApp mostra a imagem do calendário como prévia." />
      {cal.status !== "published" && <Notice tone="warn">Este calendário não está publicado: o link não vai abrir para o cliente. Publique antes de enviar.</Notice>}
      <ReminderForm calendarId={cal.id} current={current} suggestion={suggestion} />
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
