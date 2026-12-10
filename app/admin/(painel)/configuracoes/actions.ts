"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { COMPANY_TAG } from "@/lib/data";

const url = z.union([z.literal(""), z.url("Site inválido. Use o endereço completo, com https://")]);
const CompanySchema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(80),
  site: url,
  email: z.union([z.literal(""), z.email("E-mail inválido.")]),
  whatsapp: z.string().trim().max(40),
});

export async function saveCompany(input: z.input<typeof CompanySchema>): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireAdmin();
  const p = CompanySchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const { error } = await supabase.from("settings").upsert({
    key: "company",
    value: { name: d.name, site: d.site || null, email: d.email || null, whatsapp: d.whatsapp || null },
    updated_by: staff.id,
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "Não foi possível salvar." };
  updateTag(COMPANY_TAG);
  return { ok: true };
}

const TextsSchema = z.object({
  closing: z.string().trim().min(1, "Preencha a frase de encerramento.").max(200),
  signature: z.string().trim().min(1, "Preencha a assinatura.").max(80),
  footerNote: z.string().trim().min(1, "Preencha o texto do rodapé.").max(200),
});

export async function saveEmailTexts(input: z.input<typeof TextsSchema>): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireAdmin();
  const p = TextsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { data: cur } = await supabase.from("settings").select("value").eq("key", "email").maybeSingle();
  const { error } = await supabase.from("settings").upsert({
    key: "email",
    value: { ...((cur?.value as object) ?? {}), closing: p.data.closing, signature: p.data.signature, footer_note: p.data.footerNote },
    updated_by: staff.id,
    updated_at: new Date().toISOString(),
  });
  return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true };
}
