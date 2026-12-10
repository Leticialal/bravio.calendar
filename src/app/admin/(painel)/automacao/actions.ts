"use server";

import { after } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createCampaign } from "@/lib/campaigns";
import { EMAIL_RE } from "@/lib/clients";
import { brasiliaToIso } from "@/lib/email/config";
import { runDispatch } from "@/lib/email/dispatch";
import { serviceClient } from "@/lib/supabase/public";

const SettingsSchema = z.object({
  fromName: z.string().trim().min(1, "Informe o nome do remetente.").max(80),
  fromAddress: z.string().trim().toLowerCase().regex(EMAIL_RE, "E-mail do remetente inválido."),
  replyTo: z.union([z.literal(""), z.string().trim().toLowerCase().regex(EMAIL_RE, "E-mail de resposta inválido.")]),
  mode: z.enum(["manual", "auto_on_publish", "scheduled"]),
  day: z.number().int().min(1).max(28),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido."),
  attachPdf: z.boolean(),
});
export type SettingsInput = z.input<typeof SettingsSchema>;

export async function saveAutomationSettings(input: SettingsInput): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireStaff();
  if (staff.role !== "admin") return { ok: false, error: "Só administradores alteram as configurações de envio." };
  const p = SettingsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const now = new Date().toISOString();
  const { data: cur } = await supabase.from("settings").select("value").eq("key", "email").maybeSingle();
  const { error } = await supabase.from("settings").upsert([
    {
      key: "email",
      value: { ...((cur?.value as object) ?? {}), from_name: d.fromName, from_address: d.fromAddress, reply_to: d.replyTo || null },
      updated_by: staff.id,
      updated_at: now,
    },
    {
      key: "automation",
      value: { default_mode: d.mode, default_day: d.day, default_time: d.time, timezone: "America/Sao_Paulo", attach_pdf: d.attachPdf },
      updated_by: staff.id,
      updated_at: now,
    },
  ]);
  if (error) return { ok: false, error: "Não foi possível salvar." };
  await supabase.from("audit_log").insert({ entity: "settings", action: "updated", actor: staff.id, data: { mode: d.mode } });
  return { ok: true };
}

const CampaignSchema = z.object({
  calendarId: z.uuid(),
  when: z.enum(["now", "schedule", "test"]),
  scheduledLocal: z.string().optional(), // "2026-12-05T09:00" (horário de Brasília)
  attachPdf: z.boolean(),
  isCorrection: z.boolean(),
  testRecipients: z.string().max(1000).optional(),
});
export type CampaignInput = z.input<typeof CampaignSchema>;

export async function createCampaignAction(input: CampaignInput): Promise<{ ok: true; id: string } | { ok: false; error: string; existingId?: string }> {
  const { supabase, staff } = await requireStaff();
  const p = CampaignSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Dados inválidos." };
  const d = p.data;

  let scheduledFor: string | undefined;
  if (d.when === "schedule") {
    const m = d.scheduledLocal?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
    if (!m) return { ok: false, error: "Informe a data e o horário do envio." };
    scheduledFor = brasiliaToIso(m[1], m[2]);
    if (new Date(scheduledFor) < new Date(Date.now() - 60_000)) return { ok: false, error: "Escolha uma data e horário no futuro." };
  }

  let testRecipients: string[] | undefined;
  if (d.when === "test") {
    testRecipients = [...new Set((d.testRecipients ?? "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (testRecipients.length === 0) return { ok: false, error: "Informe ao menos um e-mail para o teste." };
    if (testRecipients.length > 5) return { ok: false, error: "Use no máximo 5 e-mails de teste." };
    const bad = testRecipients.find((e) => !EMAIL_RE.test(e));
    if (bad) return { ok: false, error: `E-mail inválido: ${bad}` };
  }

  const res = await createCampaign(supabase, {
    calendarId: d.calendarId,
    mode: d.when === "test" ? "test" : d.when === "schedule" ? "scheduled" : "manual",
    scheduledFor,
    attachPdf: d.attachPdf,
    isCorrection: d.when !== "test" && d.isCorrection,
    testRecipients,
    createdBy: staff.id,
  });
  if (!res.ok) return res;

  await supabase.from("audit_log").insert({ entity: "campaign", entity_id: res.id, action: "created", actor: staff.id, data: { when: d.when } });
  if (res.dueNow) after(() => runDispatch(50_000).then(() => undefined));
  return { ok: true, id: res.id };
}

export async function cancelCampaign(id: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireStaff();
  const { data: c } = await supabase.from("campaigns").select("status, idempotency_key").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Campanha não encontrada." };
  if (c.status !== "scheduled") return { ok: false, error: "Só dá para cancelar campanhas que ainda não começaram." };
  const { error } = await supabase
    .from("campaigns")
    .update({ status: "cancelled", finished_at: new Date().toISOString(), idempotency_key: `${c.idempotency_key}:cancelada:${Date.now()}` })
    .eq("id", id)
    .eq("status", "scheduled");
  if (error) return { ok: false, error: "Não foi possível cancelar." };
  await supabase.from("audit_log").insert({ entity: "campaign", entity_id: id, action: "cancelled", actor: staff.id, data: {} });
  return { ok: true };
}

/** Recoloca na fila os envios que falharam (devolvidos e marcados como spam não são reenviados). */
export async function retryFailed(id: string): Promise<{ ok: boolean; error?: string; count?: number }> {
  const { staff } = await requireStaff();
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };
  const { data } = await db
    .from("campaign_deliveries")
    .update({ status: "pending", attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null })
    .eq("campaign_id", id)
    .eq("status", "failed")
    .select("id");
  const count = data?.length ?? 0;
  if (count === 0) return { ok: false, error: "Nenhum envio com falha para reenviar." };
  await db.from("campaigns").update({ status: "processing", finished_at: null }).eq("id", id);
  await db.from("audit_log").insert({ entity: "campaign", entity_id: id, action: "retry_failed", actor: staff.id, data: { count } });
  after(() => runDispatch(50_000).then(() => undefined));
  return { ok: true, count };
}

/** Processa a fila agora (sem esperar o agendador). */
export async function processNow(): Promise<{ ok: boolean; message: string }> {
  await requireStaff();
  const r = await runDispatch(40_000);
  if (r.error) return { ok: false, message: r.error };
  return { ok: true, message: `${r.sent} enviados, ${r.retried} para nova tentativa, ${r.failed} com falha.` };
}

/** Exclui um envio do histórico (não pode estar saindo agora). */
export async function deleteCampaign(id: string): Promise<{ ok: boolean; error?: string }> {
  const { staff } = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Envio inválido." };
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };
  const { data: c } = await db.from("campaigns").select("status, name").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Envio não encontrado." };
  if (c.status === "processing") return { ok: false, error: "Este envio está saindo agora. Espere terminar para excluir." };
  const { error } = await db.from("campaigns").delete().eq("id", id).neq("status", "processing");
  if (error) return { ok: false, error: "Não foi possível excluir." };
  await db.from("audit_log").insert({ entity: "campaign", entity_id: id, action: "deleted", actor: staff.id, data: { name: c.name } });
  return { ok: true };
}
