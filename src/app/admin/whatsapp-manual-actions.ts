"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/auth";

const Schema = z.object({
  target: z.enum(["notice", "calendar"]),
  targetId: z.uuid(),
  clientId: z.uuid(),
  sent: z.boolean(),
});

/** Registra (ou desfaz) que a mensagem manual foi enviada a um cliente. */
export async function markManualWhatsApp(input: z.input<typeof Schema>): Promise<{ ok: boolean; sentAt?: string; by?: string }> {
  const { supabase, staff } = await requireStaff();
  const p = Schema.safeParse(input);
  if (!p.success) return { ok: false };
  const col = p.data.target === "notice" ? "notice_id" : "calendar_id";
  if (!p.data.sent) {
    await supabase.from("whatsapp_manual_sends").delete().eq(col, p.data.targetId).eq("client_id", p.data.clientId);
    return { ok: true };
  }
  // Um registro por cliente: substitui o anterior, se houver
  await supabase.from("whatsapp_manual_sends").delete().eq(col, p.data.targetId).eq("client_id", p.data.clientId);
  const { data, error } = await supabase
    .from("whatsapp_manual_sends")
    .insert({ [col]: p.data.targetId, client_id: p.data.clientId, sent_by: staff.id })
    .select("sent_at")
    .single();
  if (error) return { ok: false };
  return { ok: true, sentAt: data?.sent_at, by: staff.fullName };
}
