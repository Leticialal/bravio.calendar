import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Envio pela API oficial do WhatsApp (WhatsApp Business Platform / Cloud API da Meta).
 * - O NÚMERO é configurado no painel (Configurações → WhatsApp): trocar de número é só
 *   trocar o "ID do número" lá. Nada no código muda.
 * - O TOKEN de acesso fica na Vercel (WHATSAPP_ACCESS_TOKEN), nunca no banco.
 * - Mensagens iniciadas pela empresa precisam de um MODELO aprovado pela Meta.
 *   Modelo esperado (categoria Utilidade, português):
 *     Cabeçalho: imagem
 *     Corpo: "Olá, {{1}}! {{2}} Vencimento: {{3}}."
 */

export type WhatsAppSettings = {
  enabled: boolean;
  phone_number_id: string | null;
  display_number: string | null;
  template_name: string;
  template_language: string;
};

export const DEFAULT_WHATSAPP: WhatsAppSettings = {
  enabled: false,
  phone_number_id: null,
  display_number: null,
  template_name: "aviso_vencimento",
  template_language: "pt_BR",
};

const API_VERSION = process.env.WHATSAPP_API_VERSION || "v23.0";

export async function loadWhatsApp(db: SupabaseClient): Promise<WhatsAppSettings> {
  const { data } = await db.from("settings").select("value").eq("key", "whatsapp").maybeSingle();
  return { ...DEFAULT_WHATSAPP, ...((data?.value as Partial<WhatsAppSettings>) ?? {}) };
}

export function whatsappReady(s: WhatsAppSettings) {
  return Boolean(s.enabled && s.phone_number_id && process.env.WHATSAPP_ACCESS_TOKEN);
}

/** A Meta não aceita quebras de linha, tabs nem 4+ espaços seguidos nas variáveis do modelo. */
const clean = (s: string, max = 900) =>
  s.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, max) || "-";

export async function sendWhatsAppNotice(
  s: WhatsAppSettings,
  to: string,
  p: { name: string; message: string; due: string; imageUrl: string },
): Promise<{ ok: true; id: string } | { ok: false; error: string; permanent: boolean }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!whatsappReady(s) || !token) return { ok: false, error: "WhatsApp não configurado.", permanent: false };

  const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${s.phone_number_id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template: {
        name: s.template_name,
        language: { code: s.template_language },
        components: [
          { type: "header", parameters: [{ type: "image", image: { link: p.imageUrl } }] },
          {
            type: "body",
            parameters: [
              { type: "text", text: clean(p.name, 60) },
              { type: "text", text: clean(p.message) },
              { type: "text", text: clean(p.due, 40) },
            ],
          },
        ],
      },
    }),
  }).catch(() => null);

  if (!res) return { ok: false, error: "Sem resposta da Meta (WhatsApp).", permanent: false };
  const body = (await res.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number; error_data?: { details?: string } };
  };
  if (res.ok && body.messages?.[0]?.id) return { ok: true, id: body.messages[0].id };
  return translate(body.error);
}

function translate(e?: { message?: string; code?: number; error_data?: { details?: string } }) {
  const code = e?.code ?? 0;
  const detail = e?.error_data?.details ?? e?.message ?? "Erro desconhecido";
  // Códigos documentados pela Meta para a Cloud API
  if (code === 190) return { ok: false as const, error: "Token do WhatsApp inválido ou expirado.", permanent: false };
  if (code === 132001) return { ok: false as const, error: "Modelo de mensagem não encontrado ou ainda não aprovado pela Meta.", permanent: false };
  if (code === 132000) return { ok: false as const, error: "O modelo aprovado não tem as mesmas variáveis ({{1}}, {{2}}, {{3}}).", permanent: false };
  if (code === 131026) return { ok: false as const, error: "Este número não recebe mensagens (não tem WhatsApp ou não aceitou os termos).", permanent: true };
  if (code === 131047 || code === 131049) return { ok: false as const, error: "A Meta não entregou para este número agora.", permanent: false };
  if (code === 130429 || code === 131056) return { ok: false as const, error: "Limite de envios do WhatsApp atingido; nova tentativa em seguida.", permanent: false };
  if (code === 133010) return { ok: false as const, error: "O número de envio ainda não está registrado na Meta.", permanent: false };
  return { ok: false as const, error: `WhatsApp: ${detail}`.slice(0, 300), permanent: false };
}
