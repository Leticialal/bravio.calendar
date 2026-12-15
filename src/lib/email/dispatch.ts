import "server-only";
import { Resend } from "resend";
import { monthName } from "@/lib/calendar";
import { jpgHref, monthHref } from "@/lib/routes";
import { serviceClient } from "@/lib/supabase/public";
import { loadSettings, siteUrl } from "./config";
import { calendarEmailHtml, calendarEmailSubject, calendarEmailText } from "./template";
import { noticeHtml, noticeSubject, noticeText } from "./notice-template";
import { loadWhatsApp, sendWhatsAppNotice } from "@/lib/whatsapp";

/**
 * Motor de envio. Roda pelo agendador (a cada 5 min) e também logo depois de uma ação no painel.
 * 1. Recoloca na fila envios que travaram
 * 2. Pega campanhas agendadas cujo horário chegou
 * 3. Gera a lista de destinatários (sem duplicar)
 * 4. Envia em lotes, com chave de idempotência por destinatário e novas tentativas (5 min, 30 min)
 * 5. Fecha as campanhas concluídas e atualiza os totais
 */

const MAX_ATTEMPTS = 3;
const BACKOFF_MIN = [5, 30];
const SEND_GAP_MS = 550; // respeita o limite do Resend (2 envios por segundo no plano padrão)

type Delivery = { id: string; campaign_id: string; client_id: string | null; email: string; is_test: boolean; attempts: number };
type Ctx = {
  attachPdf: boolean;
  isTest: boolean;
  regimeName: string;
  regimeSlug: string;
  year: number;
  month: number;
  pdf: { filename: string; content: Buffer } | null;
  hasImage: boolean;
};

export type DispatchReport = { claimed: number; started: number; sent: number; failed: number; retried: number; finalized: number; error?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runDispatch(budgetMs = 45_000): Promise<DispatchReport> {
  const started = Date.now();
  const report: DispatchReport = { claimed: 0, started: 0, sent: 0, failed: 0, retried: 0, finalized: 0 };
  const db = serviceClient();
  if (!db) return { ...report, error: "SUPABASE_SERVICE_ROLE_KEY não configurada" };

  await db.rpc("reset_stuck_deliveries");
  const { data: due } = await db.rpc("claim_due_campaigns");
  report.claimed = due?.length ?? 0;

  const { data: toStart } = await db.from("campaigns").select("id").eq("status", "processing").is("started_at", null);
  for (const c of toStart ?? []) {
    await db.rpc("materialize_campaign", { p_campaign: c.id });
    report.started++;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    await db.rpc("finalize_campaigns");
    return { ...report, error: "RESEND_API_KEY não configurada: os envios ficam na fila até a chave ser adicionada." };
  }
  const resend = new Resend(key);
  const { email: settings, company } = await loadSettings(db);
  const from = `${settings.from_name || "Bravio"} <${settings.from_address}>`;
  const base = siteUrl();
  const ctxCache = new Map<string, Ctx | null>();

  async function context(campaignId: string): Promise<Ctx | null> {
    if (ctxCache.has(campaignId)) return ctxCache.get(campaignId)!;
    const { data: c } = await db!
      .from("campaigns")
      .select("attach_pdf, mode, calendar_version_id, calendars(year, month, current_version_id, tax_regimes(name, slug))")
      .eq("id", campaignId)
      .single();
    if (!c) {
      ctxCache.set(campaignId, null);
      return null;
    }
    const cal = c.calendars as unknown as { year: number; month: number; current_version_id: string | null; tax_regimes: { name: string; slug: string } };
    const versionId = c.calendar_version_id ?? cal.current_version_id;
    let pdf: Ctx["pdf"] = null;
    let hasImage = false;
    if (versionId) {
      const { data: v } = await db!.from("calendar_versions").select("file_path, pdf_path, image_path").eq("id", versionId).single();
      hasImage = Boolean(v?.image_path);
      const path = v?.pdf_path ?? (v?.file_path?.endsWith(".pdf") ? v.file_path : null);
      if (c.attach_pdf && path) {
        const { data: blob } = await db!.storage.from("calendars").download(path);
        if (blob && blob.size <= 15 * 1024 * 1024) {
          pdf = {
            filename: `Calendario Fiscal ${cal.tax_regimes.name} ${monthName(cal.month)} ${cal.year}.pdf`,
            content: Buffer.from(await blob.arrayBuffer()),
          };
        }
      }
    }
    const ctx: Ctx = {
      attachPdf: c.attach_pdf,
      isTest: c.mode === "test",
      regimeName: cal.tax_regimes.name,
      regimeSlug: cal.tax_regimes.slug,
      year: cal.year,
      month: cal.month,
      pdf,
      hasImage,
    };
    ctxCache.set(campaignId, ctx);
    return ctx;
  }

  while (Date.now() - started < budgetMs) {
    const { data: batch } = await db.rpc("claim_deliveries", { p_limit: 10 });
    const deliveries = (batch ?? []) as Delivery[];
    if (deliveries.length === 0) break;

    const clientIds = deliveries.map((d) => d.client_id).filter(Boolean) as string[];
    const { data: clients } = clientIds.length
      ? await db.from("clients").select("id, contact_name, unsubscribe_token, status, unsubscribed_at").in("id", clientIds)
      : { data: [] };
    const byId = new Map((clients ?? []).map((c) => [c.id, c]));

    for (const d of deliveries) {
      const ctx = await context(d.campaign_id);
      const client = d.client_id ? byId.get(d.client_id) : null;

      // Cliente desativado ou descadastrado depois que a campanha começou → não envia
      if (!ctx || (client && (client.status !== "active" || client.unsubscribed_at))) {
        await db.from("campaign_deliveries").update({ status: "skipped", last_error: ctx ? "Cliente inativo ou descadastrado" : "Campanha não encontrada" }).eq("id", d.id);
        continue;
      }

      const viewUrl = `${base}${monthHref(ctx.regimeSlug, ctx.year, ctx.month)}`;
      const unsubscribeUrl = client ? `${base}/descadastrar/${client.unsubscribe_token}` : null;
      const data = {
        name: client?.contact_name ?? null,
        monthLabel: monthName(ctx.month),
        year: ctx.year,
        regimeName: ctx.regimeName,
        viewUrl,
        imageUrl: ctx.hasImage ? `${base}${jpgHref(ctx.regimeSlug, ctx.year, ctx.month)}?inline=1` : null,
        logoUrl: `${base}/email/bravio-logo.png`,
        unsubscribeUrl,
        isTest: ctx.isTest,
        closing: settings.closing,
        signature: settings.signature,
        footerNote: settings.footer_note,
        companySite: company.site,
      };

      const { data: sent, error } = await resend.emails.send(
        {
          from,
          to: [d.email],
          replyTo: settings.reply_to || undefined,
          subject: calendarEmailSubject(data),
          html: calendarEmailHtml(data),
          text: calendarEmailText(data),
          attachments: ctx.pdf ? [{ filename: ctx.pdf.filename, content: ctx.pdf.content }] : undefined,
          headers: unsubscribeUrl
            ? {
                "List-Unsubscribe": `<${base}/api/descadastrar/${client!.unsubscribe_token}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              }
            : undefined,
          tags: [{ name: "campaign", value: d.campaign_id.replace(/-/g, "_") }],
        },
        { idempotencyKey: `delivery-${d.id}` },
      );

      if (sent && !error) {
        await db
          .from("campaign_deliveries")
          .update({ status: "sent", provider_message_id: sent.id, sent_at: new Date().toISOString(), last_error: null })
          .eq("id", d.id);
        report.sent++;
      } else {
        const message = translateError(error?.message ?? "Erro desconhecido");
        const final = d.attempts >= MAX_ATTEMPTS;
        const wait = BACKOFF_MIN[Math.min(d.attempts - 1, BACKOFF_MIN.length - 1)];
        await db
          .from("campaign_deliveries")
          .update({
            status: final ? "failed" : "pending",
            last_error: message,
            next_attempt_at: new Date(Date.now() + wait * 60_000).toISOString(),
          })
          .eq("id", d.id);
        if (final) report.failed++;
        else report.retried++;
      }
      await sleep(SEND_GAP_MS);
    }
  }

  const { data: n } = await db.rpc("finalize_campaigns");
  report.finalized = typeof n === "number" ? n : 0;

  // Avisos de vencimento (e-mail e WhatsApp), com o tempo que sobrar
  const notices = await runNotices(db, resend, from, settings, Math.max(5_000, budgetMs - (Date.now() - started)));
  report.sent += notices.sent;
  report.failed += notices.failed;
  report.retried += notices.retried;
  return report;
}

type NoticeDelivery = { id: string; notice_id: string; client_id: string | null; channel: "email" | "whatsapp"; address: string; attempts: number };

async function runNotices(
  db: NonNullable<ReturnType<typeof serviceClient>>,
  resend: Resend,
  from: string,
  settings: Awaited<ReturnType<typeof loadSettings>>["email"],
  budgetMs: number,
) {
  const started = Date.now();
  const out = { sent: 0, failed: 0, retried: 0 };
  await db.rpc("reset_stuck_notice_deliveries");
  await db.rpc("claim_due_notices");
  const { data: toStart } = await db.from("notices").select("id").eq("status", "processing").is("started_at", null);
  for (const n of toStart ?? []) await db.rpc("materialize_notice", { p_notice: n.id });

  const base = siteUrl();
  const wa = await loadWhatsApp(db);
  const cache = new Map<string, { title: string; label: string | null; message: string; due: string | null; isTest: boolean } | null>();
  const notice = async (id: string) => {
    if (cache.has(id)) return cache.get(id)!;
    const { data } = await db.from("notices").select("title, label, message, due_date, audience").eq("id", id).maybeSingle();
    const v = data
      ? { title: data.title, label: data.label, message: data.message, due: data.due_date ? data.due_date.split("-").reverse().join("/") : null, isTest: data.audience === "test" }
      : null;
    cache.set(id, v);
    return v;
  };

  while (Date.now() - started < budgetMs) {
    const { data: batch } = await db.rpc("claim_notice_deliveries", { p_limit: 10 });
    const items = (batch ?? []) as NoticeDelivery[];
    if (items.length === 0) break;
    const ids = items.map((d) => d.client_id).filter(Boolean) as string[];
    const { data: clients } = ids.length
      ? await db.from("clients").select("id, contact_name, unsubscribe_token, status, unsubscribed_at, whatsapp_opt_out").in("id", ids)
      : { data: [] };
    const byId = new Map((clients ?? []).map((c) => [c.id, c]));

    for (const d of items) {
      const n = await notice(d.notice_id);
      const c = d.client_id ? byId.get(d.client_id) : null;
      const blocked =
        !n ||
        (c && c.status !== "active") ||
        (c && d.channel === "email" && c.unsubscribed_at) ||
        (c && d.channel === "whatsapp" && c.whatsapp_opt_out);
      if (blocked) {
        await db.from("notice_deliveries").update({ status: "skipped", last_error: "Cliente inativo, descadastrado ou sem permissão" }).eq("id", d.id);
        continue;
      }
      const imageUrl = `${base}/avisos/${d.notice_id}/imagem`;
      let result: { ok: true; id: string } | { ok: false; error: string; permanent: boolean };

      if (d.channel === "email") {
        const data = {
          name: c?.contact_name ?? null,
          title: n!.title,
          label: n!.label,
          message: n!.message,
          dueLabel: n!.due,
          imageUrl,
          logoUrl: `${base}/email/bravio-logo.png`,
          siteUrl: base,
          unsubscribeUrl: c ? `${base}/descadastrar/${c.unsubscribe_token}` : null,
          isTest: n!.isTest,
          signature: settings.signature,
          footerNote: settings.footer_note,
        };
        const { data: sent, error } = await resend.emails.send(
          {
            from,
            to: [d.address],
            replyTo: settings.reply_to || undefined,
            subject: noticeSubject(data),
            html: noticeHtml(data),
            text: noticeText(data),
            headers: c
              ? { "List-Unsubscribe": `<${base}/api/descadastrar/${c.unsubscribe_token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
              : undefined,
          },
          { idempotencyKey: `notice-${d.id}` },
        );
        result = sent && !error ? { ok: true, id: sent.id } : { ok: false, error: translateError(error?.message ?? "Erro desconhecido"), permanent: false };
      } else {
        const first = c?.contact_name?.split(" ")[0] ?? "tudo bem";
        result = await sendWhatsAppNotice(wa, d.address, {
          name: first,
          message: `${n!.title}. ${n!.message}`,
          due: n!.due ?? "consulte o calendário",
          imageUrl,
        });
      }

      if (result.ok) {
        await db.from("notice_deliveries").update({ status: "sent", provider_message_id: result.id, sent_at: new Date().toISOString(), last_error: null }).eq("id", d.id);
        out.sent++;
      } else {
        const final = result.permanent || d.attempts >= MAX_ATTEMPTS;
        const wait = BACKOFF_MIN[Math.min(d.attempts - 1, BACKOFF_MIN.length - 1)];
        await db
          .from("notice_deliveries")
          .update({ status: final ? "failed" : "pending", last_error: result.error, next_attempt_at: new Date(Date.now() + wait * 60_000).toISOString() })
          .eq("id", d.id);
        if (final) out.failed++;
        else out.retried++;
      }
      await sleep(SEND_GAP_MS);
    }
  }
  await db.rpc("finalize_notices");
  return out;
}

function translateError(msg: string) {
  if (/domain.*not verified|verify a domain|not verified/i.test(msg))
    return "O domínio do remetente ainda não foi verificado no Resend.";
  if (/testing emails|only send testing emails|own email address/i.test(msg))
    return "Conta do Resend em modo de teste: só envia para o e-mail da própria conta até o domínio ser verificado.";
  if (/rate limit|too many requests/i.test(msg)) return "Limite de envios por segundo atingido; nova tentativa em seguida.";
  if (/daily|quota/i.test(msg)) return "Limite diário de envios do plano do Resend atingido.";
  if (/api key/i.test(msg)) return "Chave do Resend inválida.";
  return msg.slice(0, 300);
}
