import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { monthName } from "./calendar";
import { brasiliaToIso, loadSettings } from "./email/config";
import { setReminder } from "./reminders";

export type NewCampaign = {
  calendarId: string;
  mode: "manual" | "scheduled" | "test" | "auto_on_publish";
  scheduledFor?: string; // ISO; ausente = agora
  attachPdf: boolean;
  isCorrection?: boolean;
  testRecipients?: string[];
  createdBy: string;
};

export type CreateResult = { ok: true; id: string; dueNow: boolean } | { ok: false; error: string; existingId?: string };

/**
 * Cria uma campanha para um calendário PUBLICADO.
 * Campanha principal: uma por calendário (chave única) — evita disparo duplicado por engano.
 * Correção e teste: podem ser várias.
 */
export async function createCampaign(db: SupabaseClient, c: NewCampaign): Promise<CreateResult> {
  const { data: cal } = await db
    .from("calendars")
    .select("id, year, month, status, regime_id, current_version_id, tax_regimes(name)")
    .eq("id", c.calendarId)
    .single();
  if (!cal) return { ok: false, error: "Calendário não encontrado." };
  if (cal.status !== "published" && c.mode !== "test") return { ok: false, error: "Publique o calendário antes de enviar para os clientes." };

  const { data: group } = await db.from("distribution_groups").select("id").eq("regime_id", cal.regime_id).eq("active", true).limit(1).maybeSingle();
  if (!group && c.mode !== "test") return { ok: false, error: "Não há grupo de envio para este regime." };

  const regime = (cal.tax_regimes as unknown as { name: string }).name;
  const label = `${monthName(cal.month)} ${cal.year} — ${regime}`;
  const stamp = Date.now();
  const key =
    c.mode === "test" ? `teste:${cal.id}:${stamp}` : c.isCorrection ? `correcao:${cal.id}:${stamp}` : `principal:${cal.id}`;

  const when = c.scheduledFor ?? new Date().toISOString();
  const { data, error } = await db
    .from("campaigns")
    .insert({
      name: c.mode === "test" ? `Teste · ${label}` : c.isCorrection ? `Correção · ${label}` : label,
      calendar_id: cal.id,
      calendar_version_id: cal.current_version_id,
      group_id: c.mode === "test" ? null : group!.id,
      mode: c.mode,
      status: "scheduled",
      scheduled_for: when,
      attach_pdf: c.attachPdf,
      is_correction: Boolean(c.isCorrection),
      test_recipients: c.mode === "test" ? c.testRecipients : null,
      idempotency_key: key,
      created_by: c.createdBy,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      const { data: existing } = await db.from("campaigns").select("id").eq("idempotency_key", key).maybeSingle();
      return {
        ok: false,
        error: "Este calendário já tem uma campanha de envio. Para mandar de novo, marque “reenvio por correção”.",
        existingId: existing?.id,
      };
    }
    return { ok: false, error: "Não foi possível criar a campanha." };
  }
  const dueNow = new Date(when).getTime() <= Date.now() + 1000;
  // Envio programado do calendário: programa junto o lembrete do WhatsApp manual para a equipe
  if (!dueNow && c.mode !== "test" && !c.isCorrection) await setReminder(db, "calendar", cal.id, when, c.createdBy);
  return { ok: true, id: data.id, dueNow };
}

/** Ao publicar: cria a campanha automática conforme a configuração (se ainda não existir). */
export async function autoCampaignOnPublish(db: SupabaseClient, calendarId: string, userId: string) {
  const { automation } = await loadSettings(db);
  if (automation.default_mode === "manual") return null;

  const { data: cal } = await db.from("calendars").select("year, month").eq("id", calendarId).single();
  if (!cal) return null;

  let scheduledFor: string | undefined;
  if (automation.default_mode === "scheduled") {
    const day = String(Math.min(28, Math.max(1, automation.default_day))).padStart(2, "0");
    const iso = brasiliaToIso(`${cal.year}-${String(cal.month).padStart(2, "0")}-${day}`, automation.default_time);
    scheduledFor = new Date(iso) > new Date() ? iso : undefined; // data já passou → envia agora
  }
  const res = await createCampaign(db, {
    calendarId,
    mode: automation.default_mode === "auto_on_publish" ? "auto_on_publish" : "scheduled",
    scheduledFor,
    attachPdf: automation.attach_pdf,
    createdBy: userId,
  });
  return res.ok ? res : null;
}
