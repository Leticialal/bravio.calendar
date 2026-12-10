import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type EmailSettings = {
  from_name: string;
  from_address: string | null;
  reply_to: string | null;
  /** Textos editáveis do e-mail do calendário */
  closing: string;
  signature: string;
  footer_note: string;
};
export type CompanySettings = { name: string; site: string | null; email: string | null; whatsapp: string | null };
export const DEFAULT_COMPANY: CompanySettings = { name: "Bravio", site: null, email: null, whatsapp: null };
export type AutomationSettings = {
  default_mode: "manual" | "auto_on_publish" | "scheduled";
  default_day: number;
  default_time: string; // "09:00", horário de Brasília
  attach_pdf: boolean;
};

export const DEFAULT_EMAIL: EmailSettings = {
  from_name: "Bravio",
  from_address: "creative@braviofintech.com",
  reply_to: null,
  closing: "Conte com a Bravio para simplificar sua rotina.",
  signature: "Equipe Bravio.",
  footer_note: "Você recebe este e-mail por ser cliente Bravio.",
};
export const DEFAULT_AUTOMATION: AutomationSettings = { default_mode: "manual", default_day: 1, default_time: "09:00", attach_pdf: true };

export async function loadSettings(db: SupabaseClient) {
  const { data } = await db.from("settings").select("key, value").in("key", ["email", "automation", "company"]);
  const get = (k: string) => (data?.find((r) => r.key === k)?.value ?? {}) as Record<string, unknown>;
  const email = { ...DEFAULT_EMAIL, ...get("email") } as EmailSettings;
  if (!email.from_address) email.from_address = DEFAULT_EMAIL.from_address;
  for (const k of ["closing", "signature", "footer_note"] as const) if (!email[k]) email[k] = DEFAULT_EMAIL[k];
  return {
    email,
    company: { ...DEFAULT_COMPANY, ...get("company") } as CompanySettings,
    automation: { ...DEFAULT_AUTOMATION, ...get("automation") } as AutomationSettings,
  };
}

export { siteUrl } from "./site-url";

/** "2026-12-01" + "09:00" no horário de Brasília (UTC−3, sem horário de verão) → ISO UTC */
export function brasiliaToIso(date: string, time: string) {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}
