import { Resend } from "resend";
import { serviceClient } from "@/lib/supabase/public";

/**
 * Recebe do Resend a confirmação de entrega, devolução (bounce) e marcação como spam.
 * Configuração opcional: precisa de RESEND_WEBHOOK_SECRET.
 */
const STATUS: Record<string, "delivered" | "bounced" | "complained" | "failed"> = {
  "email.delivered": "delivered",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
};

export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const db = serviceClient();
  if (!secret || !db) return new Response("Webhook não configurado", { status: 503 });

  const payload = await req.text();
  let event: { type: string; data?: { email_id?: string } };
  try {
    event = new Resend(process.env.RESEND_API_KEY ?? "re_unused").webhooks.verify({
      payload,
      headers: {
        // O Resend assina pelo padrão Svix / Standard Webhooks: aceita os dois nomes de cabeçalho
        id: req.headers.get("svix-id") ?? req.headers.get("webhook-id") ?? "",
        timestamp: req.headers.get("svix-timestamp") ?? req.headers.get("webhook-timestamp") ?? "",
        signature: req.headers.get("svix-signature") ?? req.headers.get("webhook-signature") ?? "",
      },
      webhookSecret: secret,
    }) as typeof event;
  } catch {
    return new Response("Assinatura inválida", { status: 401 });
  }

  const messageId = event.data?.email_id ?? null;
  const { data: delivery } = messageId
    ? await db.from("campaign_deliveries").select("id, client_id, status").eq("provider_message_id", messageId).maybeSingle()
    : { data: null };

  await db.from("email_events").insert({
    delivery_id: delivery?.id ?? null,
    provider_message_id: messageId,
    event_type: event.type,
    payload: JSON.parse(payload),
  });

  const next = STATUS[event.type];
  if (delivery && next && !(next === "delivered" && delivery.status !== "sent")) {
    await db.from("campaign_deliveries").update({ status: next, last_error: next === "delivered" ? null : `Resend: ${event.type}` }).eq("id", delivery.id);
    // Marcou como spam → não envia mais para esse cliente
    if (next === "complained" && delivery.client_id) {
      await db.from("clients").update({ unsubscribed_at: new Date().toISOString() }).eq("id", delivery.client_id).is("unsubscribed_at", null);
    }
    await db.rpc("finalize_campaigns");
  }
  return new Response("ok");
}
