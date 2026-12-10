import "server-only";
import { serviceClient } from "./supabase/public";

/** Marca o cliente como descadastrado (não recebe mais os envios automáticos). */
export async function unsubscribeByToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { ok: false as const };
  const db = serviceClient();
  if (!db) return { ok: false as const };
  const { data } = await db
    .from("clients")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("unsubscribe_token", token)
    .is("unsubscribed_at", null)
    .select("id")
    .maybeSingle();
  if (data) {
    await db.from("audit_log").insert({ entity: "client", entity_id: data.id, action: "unsubscribed", data: { via: "link" } });
  }
  return { ok: true as const };
}
