"use server";

import { after } from "next/server";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { cleanLabel } from "@/lib/notice-art";
import { clearReminder, setReminder } from "@/lib/reminders";
import { EMAIL_RE, normalizeWhatsapp } from "@/lib/clients";
import { brasiliaToIso } from "@/lib/email/config";
import { runDispatch } from "@/lib/email/dispatch";
import { compressImage, MAX_FILE_BYTES, sniff } from "@/lib/files";
import { serviceClient } from "@/lib/supabase/public";
import { loadWhatsApp, whatsappReady } from "@/lib/whatsapp";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NoticeSchema = z.object({
  title: z.string().trim().min(2, "Informe o título do aviso.").max(120),
  message: z.string().trim().min(2, "Escreva a mensagem do aviso.").max(900),
  label: z.string().max(40).optional(),
  dueDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  sendLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Informe a data e o horário do envio."),
  channels: z.array(z.enum(["email", "whatsapp"])),
  manualWhatsapp: z.boolean().default(false),
  audience: z.enum(["regime", "clients", "list", "test"]),
  regimeId: z.number().int().positive().optional(),
  listId: z.uuid().optional(),
  clientIds: z.array(z.uuid()).max(5000).optional(),
  saveListName: z.string().trim().max(80).optional(),
  testEmails: z.string().max(500).optional(),
  testWhatsapps: z.string().max(200).optional(),
  imageUploadPath: z.string().max(300).optional(),
});
export type NoticeInput = z.input<typeof NoticeSchema>;

export async function createNotice(input: NoticeInput): Promise<Result<{ id: string; manualOnly: boolean }>> {
  const { supabase, staff } = await requireStaff();
  const p = NoticeSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const manual = d.manualWhatsapp;
  if (d.channels.length === 0 && !manual) return { ok: false, error: "Escolha ao menos um canal (e-mail, WhatsApp ou WhatsApp manual)." };

  const [date, time] = d.sendLocal.split("T");
  const sendAt = brasiliaToIso(date, time);
  if (new Date(sendAt) < new Date(Date.now() - 5 * 60_000)) return { ok: false, error: "O horário de envio já passou. Escolha agora ou um horário futuro." };

  if (d.channels.includes("whatsapp") && d.audience !== "test") {
    const wa = await loadWhatsApp(supabase);
    if (!whatsappReady(wa)) return { ok: false, error: "O WhatsApp ainda não está configurado (Configurações → WhatsApp). Desmarque o WhatsApp ou configure antes." };
  }

  let testEmails: string[] | null = null;
  let testWhatsapps: string[] | null = null;
  if (d.audience === "test") {
    testEmails = [...new Set((d.testEmails ?? "").split(/[\s,;]+/).map((e) => e.toLowerCase()).filter(Boolean))];
    const badE = testEmails.find((e) => !EMAIL_RE.test(e));
    if (badE) return { ok: false, error: `E-mail de teste inválido: ${badE}` };
    testWhatsapps = (d.testWhatsapps ?? "")
      .split(/[,;\n]+/)
      .map((w) => w.trim())
      .filter(Boolean)
      .map((w) => normalizeWhatsapp(w))
      .filter((w): w is string => typeof w === "string" && w !== "invalid");
    if (d.channels.includes("email") && testEmails.length === 0) return { ok: false, error: "Informe um e-mail para o teste." };
    if (manual && d.channels.length === 0 && testWhatsapps.length === 0) return { ok: false, error: "Informe o WhatsApp de teste, com DDD." };
    if (d.channels.includes("whatsapp") && testWhatsapps.length === 0) return { ok: false, error: "Informe um WhatsApp válido para o teste, com DDD." };
    if (testEmails.length > 5 || testWhatsapps.length > 5) return { ok: false, error: "Use no máximo 5 destinatários de teste por canal." };
  }

  let listId = d.listId ?? null;
  if (d.audience === "clients") {
    if (!d.clientIds?.length) return { ok: false, error: "Escolha ao menos uma empresa." };
    if (d.saveListName) {
      const { data: list, error } = await supabase.from("client_lists").insert({ name: d.saveListName, created_by: staff.id }).select("id").single();
      if (error) return { ok: false, error: error.code === "23505" ? "Já existe uma lista com esse nome." : "Não foi possível salvar a lista." };
      await supabase.from("client_list_members").insert(d.clientIds.map((client_id) => ({ list_id: list.id, client_id })));
      listId = list.id;
    }
  }
  if (d.audience === "regime" && !d.regimeId) return { ok: false, error: "Escolha o regime." };
  if (d.audience === "list" && !listId) return { ok: false, error: "Escolha a lista." };

  const { data: notice, error } = await supabase
    .from("notices")
    .insert({
      title: d.title,
      message: d.message,
      due_date: d.dueDate || null,
      label: cleanLabel(d.label),
      send_at: sendAt,
      channels: d.channels,
      manual_whatsapp: manual,
      audience: listId && d.audience === "clients" ? "list" : d.audience,
      regime_id: d.audience === "regime" ? d.regimeId : null,
      list_id: listId,
      test_emails: testEmails,
      test_whatsapps: testWhatsapps,
      status: "draft",
      created_by: staff.id,
    })
    .select("id")
    .single();
  if (error || !notice) return { ok: false, error: "Não foi possível criar o aviso." };

  if (d.audience === "clients" && !listId && d.clientIds?.length) {
    await supabase.from("notice_targets").insert(d.clientIds.map((client_id) => ({ notice_id: notice.id, client_id })));
  }

  // Arte do aviso: valida, comprime para JPG e guarda com o id do aviso
  if (d.imageUploadPath) {
    if (!d.imageUploadPath.startsWith("avisos/tmp/") || d.imageUploadPath.includes("..")) return { ok: false, error: "Arquivo de imagem inválido." };
    const { data: blob } = await supabase.storage.from("calendars").download(d.imageUploadPath);
    if (!blob || blob.size > MAX_FILE_BYTES) return { ok: false, error: "Não foi possível ler a imagem enviada." };
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind || kind.ext === "pdf") return { ok: false, error: "A arte precisa ser PNG ou JPG." };
    const jpeg = await compressImage(bytes);
    const path = `avisos/${notice.id}.jpg`;
    const { error: upErr } = await supabase.storage.from("calendars").upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
    if (upErr) return { ok: false, error: "Não foi possível salvar a imagem." };
    await supabase.from("notices").update({ image_path: path }).eq("id", notice.id);
  }

  await supabase.from("notices").update({ status: "scheduled" }).eq("id", notice.id);
  await supabase.from("audit_log").insert({ entity: "notice", entity_id: notice.id, action: "created", actor: staff.id, data: { audience: d.audience, channels: d.channels } });
  // WhatsApp manual programado: lembrete por e-mail para a equipe no horário do envio
  const later = new Date(sendAt) > new Date(Date.now() + 2 * 60_000);
  if (manual && d.audience !== "test" && later) await setReminder(supabase, "notice", notice.id, sendAt, staff.id);
  if (new Date(sendAt) <= new Date(Date.now() + 60_000)) after(() => runDispatch(50_000).then(() => undefined));
  return { ok: true, id: notice.id, manualOnly: manual && d.channels.length === 0 && !later };
}

export async function cancelNotice(id: string): Promise<Result> {
  const { supabase, staff } = await requireStaff();
  const { error, data } = await supabase.from("notices").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", id).eq("status", "scheduled").select("id");
  if (error || !data?.length) return { ok: false, error: "Só dá para cancelar avisos que ainda não começaram a sair." };
  await clearReminder(supabase, "notice", id);
  await supabase.from("audit_log").insert({ entity: "notice", entity_id: id, action: "cancelled", actor: staff.id, data: {} });
  return { ok: true };
}

export async function retryNoticeFailures(id: string): Promise<Result<{ count: number }>> {
  const { staff } = await requireStaff();
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };
  const { data } = await db
    .from("notice_deliveries")
    .update({ status: "pending", attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null })
    .eq("notice_id", id)
    .eq("status", "failed")
    .select("id");
  const count = data?.length ?? 0;
  if (!count) return { ok: false, error: "Nenhum envio com falha." };
  await db.from("notices").update({ status: "processing", finished_at: null }).eq("id", id);
  await db.from("audit_log").insert({ entity: "notice", entity_id: id, action: "retry_failed", actor: staff.id, data: { count } });
  after(() => runDispatch(50_000).then(() => undefined));
  return { ok: true, count };
}

// ---------------- Listas de empresas ----------------

export async function saveList(input: { id?: string; name: string; clientIds: string[] }): Promise<Result<{ id: string }>> {
  const { supabase, staff } = await requireStaff();
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Informe um nome para a lista." };
  if (!z.array(z.uuid()).max(5000).safeParse(input.clientIds).success) return { ok: false, error: "Seleção inválida." };

  let id = input.id;
  if (id) {
    const { error } = await supabase.from("client_lists").update({ name }).eq("id", id);
    if (error) return { ok: false, error: error.code === "23505" ? "Já existe uma lista com esse nome." : "Não foi possível salvar." };
    await supabase.from("client_list_members").delete().eq("list_id", id);
  } else {
    const { data, error } = await supabase.from("client_lists").insert({ name, created_by: staff.id }).select("id").single();
    if (error || !data) return { ok: false, error: error?.code === "23505" ? "Já existe uma lista com esse nome." : "Não foi possível criar." };
    id = data.id;
  }
  if (input.clientIds.length) {
    await supabase.from("client_list_members").insert(input.clientIds.map((client_id) => ({ list_id: id!, client_id })));
  }
  return { ok: true, id: id! };
}

export async function deleteList(id: string): Promise<Result> {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("client_lists").delete().eq("id", id);
  return error ? { ok: false, error: "Não foi possível apagar a lista." } : { ok: true };
}

// ---------------- Configuração do WhatsApp ----------------

const WaSchema = z.object({
  enabled: z.boolean(),
  phoneNumberId: z.union([z.literal(""), z.string().regex(/^\d{8,20}$/, "O ID do número tem só dígitos (copie do painel da Meta).")]),
  displayNumber: z.string().trim().max(30),
  templateName: z.string().trim().regex(/^[a-z0-9_]{1,512}$/, "Nome do modelo: só letras minúsculas, números e _ (como está na Meta)."),
  templateLanguage: z.string().trim().regex(/^[a-z]{2}(_[A-Z]{2})?$/, "Idioma no formato pt_BR."),
});

export async function saveWhatsApp(input: z.input<typeof WaSchema>): Promise<Result> {
  const { supabase, staff } = await requireAdmin();
  const p = WaSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  if (d.enabled && !d.phoneNumberId) return { ok: false, error: "Informe o ID do número para ativar." };
  const { error } = await supabase.from("settings").upsert({
    key: "whatsapp",
    value: {
      enabled: d.enabled,
      phone_number_id: d.phoneNumberId || null,
      display_number: d.displayNumber || null,
      template_name: d.templateName,
      template_language: d.templateLanguage,
    },
    updated_by: staff.id,
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "Não foi possível salvar." };
  await supabase.from("audit_log").insert({ entity: "settings", action: "whatsapp_updated", actor: staff.id, data: { enabled: d.enabled, display: d.displayNumber } });
  return { ok: true };
}

/** Exclui um aviso, com destinatários, envios, marcações do WhatsApp manual, lembrete e arte. */
export async function deleteNotice(id: string): Promise<Result> {
  const { staff } = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Aviso inválido." };
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };
  const { data: n } = await db.from("notices").select("status, title, image_path").eq("id", id).maybeSingle();
  if (!n) return { ok: false, error: "Aviso não encontrado." };
  if (n.status === "processing") return { ok: false, error: "Este aviso está saindo agora. Espere terminar para excluir." };
  const { error } = await db.from("notices").delete().eq("id", id).neq("status", "processing");
  if (error) return { ok: false, error: "Não foi possível excluir." };
  if (n.image_path) await db.storage.from("calendars").remove([n.image_path]);
  await db.from("audit_log").insert({ entity: "notice", entity_id: id, action: "deleted", actor: staff.id, data: { title: n.title } });
  return { ok: true };
}
