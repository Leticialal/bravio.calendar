import "server-only";
import { Resend } from "resend";
import { serviceClient } from "@/lib/supabase/public";
import { loadSettings } from "./config";
export { accessEmail } from "./access-template";

/** Envia um e-mail avulso (convite, recuperação de senha) pelo Resend, com o remetente configurado. */
export async function sendSystemEmail(msg: { to: string; subject: string; html: string; text: string }) {
  const key = process.env.RESEND_API_KEY;
  const db = serviceClient();
  if (!key || !db) return { ok: false as const, error: "Envio de e-mail não configurado (Resend)." };
  const { email } = await loadSettings(db);
  const { error } = await new Resend(key).emails.send({
    from: `${email.from_name || "Bravio"} <${email.from_address}>`,
    to: [msg.to],
    replyTo: email.reply_to || undefined,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
  });
  if (error) return { ok: false as const, error: "Não foi possível enviar o e-mail. Confira a configuração do Resend." };
  return { ok: true as const };
}
