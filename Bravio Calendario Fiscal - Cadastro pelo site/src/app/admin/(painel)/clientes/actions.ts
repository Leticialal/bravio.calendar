"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { EMAIL_RE, normalizeWhatsapp, REGIME_SLUGS, type RegimeSlug } from "@/lib/clients";

type Db = Awaited<ReturnType<typeof requireStaff>>["supabase"];

const ClientSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Informe o nome do cliente.").max(160),
  company: z.string().trim().max(200).optional(),
  email: z.string().trim().toLowerCase().regex(EMAIL_RE, "Informe um e-mail válido.").max(254),
  whatsapp: z.string().trim().max(40).optional(),
  regimes: z.array(z.enum(REGIME_SLUGS)).min(1, "Escolha ao menos um regime tributário."),
  active: z.boolean(),
  whatsappOptOut: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional(),
});

export type ClientInput = z.input<typeof ClientSchema>;
export type ClientResult = { ok: true; id: string } | { ok: false; error: string; existingId?: string };

/** Mapa slug do regime → id do grupo de envio daquele regime. */
async function groupsByRegime(db: Db) {
  const { data } = await db.from("distribution_groups").select("id, active, tax_regimes(slug)").eq("active", true);
  const map = new Map<RegimeSlug, string>();
  for (const g of data ?? []) {
    const slug = (g.tax_regimes as unknown as { slug: RegimeSlug }).slug;
    if (!map.has(slug)) map.set(slug, g.id);
  }
  return map;
}

/** Deixa o cliente exatamente nos grupos dos regimes escolhidos. */
async function setRegimes(db: Db, clientId: string, regimes: RegimeSlug[], groups: Map<RegimeSlug, string>) {
  const wanted = regimes.map((r) => groups.get(r)).filter(Boolean) as string[];
  const all = [...groups.values()];
  const remove = all.filter((g) => !wanted.includes(g));
  if (remove.length) await db.from("client_group_members").delete().eq("client_id", clientId).in("group_id", remove);
  if (wanted.length) {
    await db
      .from("client_group_members")
      .upsert(wanted.map((group_id) => ({ client_id: clientId, group_id })), { onConflict: "client_id,group_id", ignoreDuplicates: true });
  }
}

export async function saveClient(input: ClientInput): Promise<ClientResult> {
  const { supabase, staff } = await requireStaff();
  const parsed = ClientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const whatsapp = normalizeWhatsapp(d.whatsapp ?? "");
  if (whatsapp === "invalid") return { ok: false, error: "WhatsApp inválido. Use DDD + número, ex.: (11) 98888-7777." };

  const { data: same } = await supabase.from("clients").select("id").eq("email", d.email).maybeSingle();
  if (same && same.id !== d.id) {
    return { ok: false, error: "Já existe um cliente com esse e-mail.", existingId: same.id };
  }

  const row = {
    contact_name: d.name,
    company_name: d.company || null,
    email: d.email,
    whatsapp,
    status: d.active ? ("active" as const) : ("inactive" as const),
    whatsapp_opt_out: d.whatsappOptOut,
    notes: d.notes || null,
  };

  let id = d.id;
  if (id) {
    const { error } = await supabase.from("clients").update(row).eq("id", id);
    if (error) return { ok: false, error: "Não foi possível salvar o cliente." };
  } else {
    const { data, error } = await supabase.from("clients").insert(row).select("id").single();
    if (error || !data) return { ok: false, error: "Não foi possível cadastrar o cliente." };
    id = data.id;
  }

  await setRegimes(supabase, id!, d.regimes, await groupsByRegime(supabase));
  await supabase.from("audit_log").insert({
    entity: "client",
    entity_id: id,
    action: d.id ? "updated" : "created",
    actor: staff.id,
    data: { regimes: d.regimes, status: row.status },
  });
  return { ok: true, id: id! };
}

export async function setClientStatus(id: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Cliente inválido." };
  const { error } = await supabase.from("clients").update({ status: active ? "active" : "inactive" }).eq("id", id);
  if (error) return { ok: false, error: "Não foi possível alterar o status." };
  await supabase.from("audit_log").insert({ entity: "client", entity_id: id, action: active ? "activated" : "deactivated", actor: staff.id, data: {} });
  return { ok: true };
}

const ImportSchema = z.object({
  fileName: z.string().max(200),
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        company: z.string().trim().max(200),
        email: z.string().trim().toLowerCase().regex(EMAIL_RE).max(254),
        whatsapp: z.string().regex(/^\d{12,13}$/).nullable(),
        regimes: z.array(z.enum(REGIME_SLUGS)).min(1),
      }),
    )
    .min(1, "Nenhuma linha válida para importar.")
    .max(5000, "Importe no máximo 5.000 clientes por vez."),
  skipped: z.number().int().min(0),
  errors: z.array(z.object({ line: z.number(), message: z.string() })).max(5000),
});

export type ImportInput = z.input<typeof ImportSchema>;
export type ImportResult = { ok: true; inserted: number; updated: number; skipped: number } | { ok: false; error: string };

/**
 * Importa clientes em lote. E-mail já cadastrado → atualiza os dados e ADICIONA os regimes da planilha
 * (não remove regimes que o cliente já tinha). Status de quem já existe não muda.
 */
export async function importClients(input: ImportInput): Promise<ImportResult> {
  const { supabase, staff } = await requireStaff();
  const parsed = ImportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { rows, fileName, skipped, errors } = parsed.data;

  // Remove e-mails repetidos (fica a primeira ocorrência)
  const unique = [...new Map(rows.map((r) => [r.email, r])).values()];
  const emails = unique.map((r) => r.email);

  const existing = new Set<string>();
  for (let i = 0; i < emails.length; i += 500) {
    const { data } = await supabase.from("clients").select("email").in("email", emails.slice(i, i + 500));
    data?.forEach((c) => existing.add(String(c.email).toLowerCase()));
  }

  const groups = await groupsByRegime(supabase);
  const idByEmail = new Map<string, string>();
  for (let i = 0; i < unique.length; i += 500) {
    const chunk = unique.slice(i, i + 500).map((r) => ({
      contact_name: r.name,
      company_name: r.company || null,
      email: r.email,
      whatsapp: r.whatsapp,
    }));
    const { data, error } = await supabase.from("clients").upsert(chunk, { onConflict: "email" }).select("id, email");
    if (error) return { ok: false, error: `Erro ao gravar os clientes (lote ${i / 500 + 1}). Nada além dos lotes anteriores foi salvo.` };
    data?.forEach((c) => idByEmail.set(String(c.email).toLowerCase(), c.id));
  }

  // Marca a origem só dos clientes novos (os que já existiam mantêm a deles)
  const newIds = unique.filter((r) => !existing.has(r.email)).map((r) => idByEmail.get(r.email)).filter(Boolean) as string[];
  for (let i = 0; i < newIds.length; i += 500) await supabase.from("clients").update({ source: "importacao" }).in("id", newIds.slice(i, i + 500));

  const members = unique.flatMap((r) =>
    r.regimes.map((slug) => ({ client_id: idByEmail.get(r.email)!, group_id: groups.get(slug)! })).filter((m) => m.client_id && m.group_id),
  );
  for (let i = 0; i < members.length; i += 1000) {
    await supabase.from("client_group_members").upsert(members.slice(i, i + 1000), { onConflict: "client_id,group_id", ignoreDuplicates: true });
  }

  const updated = unique.filter((r) => existing.has(r.email)).length;
  const inserted = unique.length - updated;
  const totalSkipped = skipped + (rows.length - unique.length);

  await supabase.from("import_jobs").insert({
    file_name: fileName,
    total_rows: rows.length + skipped,
    inserted,
    updated,
    skipped: totalSkipped,
    errors,
    created_by: staff.id,
  });
  await supabase.from("audit_log").insert({ entity: "client", action: "imported", actor: staff.id, data: { fileName, inserted, updated, skipped: totalSkipped } });

  return { ok: true, inserted, updated, skipped: totalSkipped };
}

/** Exclui o cliente de vez. O histórico de envios fica, sem o vínculo com o cliente. */
export async function deleteClient(id: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Cliente inválido." };
  const { data: c } = await supabase.from("clients").select("contact_name, company_name, email").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Cliente não encontrado." };
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return { ok: false, error: "Não foi possível excluir o cliente." };
  await supabase.from("audit_log").insert({ entity: "client", entity_id: id, action: "deleted", actor: staff.id, data: { name: c.contact_name, company: c.company_name } });
  return { ok: true };
}
