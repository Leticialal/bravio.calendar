import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { monthName } from "./calendar";
import { loadSettings } from "./email/config";
import { reminderEmail } from "./email/reminder-template";
import { siteUrl } from "./email/site-url";

type Target = "notice" | "calendar";
const col = (t: Target) => (t === "notice" ? "notice_id" : "calendar_id");

/** Lembrete pendente de um aviso ou calendário (ou null). */
export async function pendingReminder(db: SupabaseClient, target: Target, id: string) {
  const { data } = await db.from("whatsapp_reminders").select("id, remind_at").eq(col(target), id).is("sent_at", null).maybeSingle();
  return data as { id: string; remind_at: string } | null;
}

/** Programa (ou reprograma) o lembrete. Só um pendente por alvo. */
export async function setReminder(db: SupabaseClient, target: Target, id: string, remindAt: string, userId: string | null) {
  await db.from("whatsapp_reminders").delete().eq(col(target), id).is("sent_at", null);
  const { error } = await db.from("whatsapp_reminders").insert({ [col(target)]: id, remind_at: remindAt, created_by: userId });
  return !error;
}

export async function clearReminder(db: SupabaseClient, target: Target, id: string) {
  await db.from("whatsapp_reminders").delete().eq(col(target), id).is("sent_at", null);
}

/** E-mails da equipe ativa do painel. */
async function staffEmails(db: SupabaseClient) {
  const { data: profiles } = await db.from("admin_profiles").select("user_id, full_name").eq("active", true);
  const out: { email: string; name: string }[] = [];
  for (const p of profiles ?? []) {
    const { data } = await db.auth.admin.getUserById(p.user_id);
    if (data.user?.email) out.push({ email: data.user.email, name: p.full_name });
  }
  return out;
}

/**
 * Chamado pelo agendador: envia os lembretes vencidos para a equipe.
 * Marca como enviado antes de mandar (sent_at is null na condição), então
 * duas execuções ao mesmo tempo não mandam o mesmo lembrete duas vezes.
 */
export async function runReminders(db: SupabaseClient) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return 0;
  const { data: due } = await db
    .from("whatsapp_reminders")
    .select("id, notice_id, calendar_id")
    .is("sent_at", null)
    .lte("remind_at", new Date().toISOString())
    .limit(20);
  if (!due?.length) return 0;

  const team = await staffEmails(db);
  if (!team.length) return 0;
  const resend = new Resend(key);
  const { email: settings } = await loadSettings(db);
  const from = `${settings.from_name || "Bravio"} <${settings.from_address}>`;
  const base = siteUrl();
  let sent = 0;

  for (const r of due) {
    const { data: claimed } = await db.from("whatsapp_reminders").update({ sent_at: new Date().toISOString() }).eq("id", r.id).is("sent_at", null).select("id");
    if (!claimed?.length) continue;

    let what: string | null = null;
    let link = "";
    if (r.notice_id) {
      const { data: n } = await db.from("notices").select("title, due_date, status").eq("id", r.notice_id).maybeSingle();
      if (!n || n.status === "cancelled") continue;
      what = `o aviso “${n.title}”${n.due_date ? ` (vence ${n.due_date.split("-").reverse().join("/")})` : ""}`;
      link = `${base}/admin/avisos/${r.notice_id}/whatsapp`;
    } else if (r.calendar_id) {
      const { data: c } = await db.from("calendars").select("year, month, tax_regimes(name)").eq("id", r.calendar_id).maybeSingle();
      if (!c) continue;
      what = `o calendário ${(c.tax_regimes as unknown as { name: string }).name} de ${monthName(c.month)} de ${c.year}`;
      link = `${base}/admin/calendarios/${r.calendar_id}/whatsapp`;
    }
    if (!what) continue;

    const msg = reminderEmail(what, link, base);
    const { error } = await resend.emails.send({
      from,
      to: team.map((t) => t.email),
      replyTo: settings.reply_to || undefined,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    }, { idempotencyKey: `lembrete-wa:${r.id}` });
    if (error) {
      // devolve para a fila: tenta de novo na próxima rodada
      await db.from("whatsapp_reminders").update({ sent_at: null }).eq("id", r.id);
    } else sent++;
  }
  return sent;
}
