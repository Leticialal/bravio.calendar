"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { brasiliaToIso } from "@/lib/email/config";
import { clearReminder, setReminder } from "@/lib/reminders";

const Schema = z.object({
  calendarId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  remove: z.boolean().default(false),
});

/** Programa, troca ou remove o lembrete de envio do calendário pelo WhatsApp. */
export async function saveCalendarReminder(input: z.input<typeof Schema>): Promise<{ ok: true } | { ok: false; error: string }> {
  const { supabase, staff } = await requireStaff();
  const p = Schema.safeParse(input);
  if (!p.success) return { ok: false, error: "Data ou horário inválido." };
  const { calendarId, date, time, remove } = p.data;

  if (remove) {
    await clearReminder(supabase, "calendar", calendarId);
    return { ok: true };
  }
  if (!date || !time) return { ok: false, error: "Escolha a data e o horário." };
  const iso = brasiliaToIso(date, time);
  if (new Date(iso) <= new Date()) return { ok: false, error: "Escolha uma data e horário no futuro." };
  const ok = await setReminder(supabase, "calendar", calendarId, iso, staff.id);
  if (!ok) return { ok: false, error: "Não foi possível salvar o lembrete." };
  return { ok: true };
}
