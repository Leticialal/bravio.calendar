import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { normalizeWhatsapp } from "./clients";
import { sendSystemEmail } from "./email/sender";
import { signupEmail } from "./email/signup-template";
import { siteUrl } from "./email/site-url";
import { serviceClient } from "./supabase/public";

export const SignupSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(120),
  company: z.string().trim().max(160).optional(),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  whatsapp: z.string().trim().max(30).optional(),
  regimes: z.array(z.string().regex(/^[a-z-]{2,40}$/)).min(1, "Escolha pelo menos um regime.").max(5),
  consent: z.literal(true, { error: "É preciso concordar em receber os e-mails." }),
  /** Campo escondido: robôs costumam preencher. */
  website: z.string().max(0).optional(),
});
export type SignupInput = z.input<typeof SignupSchema>;
export type SignupResult = { ok: true } | { ok: false; error: string };

const hashIp = (ip: string) => createHash("sha256").update(`bravio-cadastro:${ip}`).digest("hex").slice(0, 32);

/** Regimes que o visitante pode escolher no formulário (todos os ativos, MEI incluso). */
export async function signupRegimes() {
  const db = serviceClient();
  if (!db) return [];
  const { data } = await db.from("tax_regimes").select("slug, name").eq("active", true).order("sort_order");
  return (data ?? []) as { slug: string; name: string }[];
}

/** Grava o pedido e envia o e-mail de confirmação. Nada é cadastrado antes da confirmação. */
export async function requestSignup(input: SignupInput, ip: string): Promise<SignupResult> {
  const p = SignupSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  if (d.website) return { ok: true }; // robô: finge que deu certo e não grava nada

  let whatsapp: string | null = null;
  if (d.whatsapp) {
    const w = normalizeWhatsapp(d.whatsapp);
    if (w === "invalid") return { ok: false, error: "Confira o celular: use DDD e número, como (83) 99999-9999." };
    whatsapp = w;
  }

  const db = serviceClient();
  if (!db) return { ok: false, error: "Cadastro indisponível no momento. Tente mais tarde." };

  const regimes = await signupRegimes();
  const valid = d.regimes.filter((r) => regimes.some((x) => x.slug === r));
  if (!valid.length) return { ok: false, error: "Escolha pelo menos um regime." };

  // Limites contra abuso: por IP (hora) e por e-mail (dia)
  const ipHash = hashIp(ip || "desconhecido");
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [{ count: byIp }, { count: byEmail }] = await Promise.all([
    db.from("signup_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", hourAgo),
    db.from("signup_requests").select("id", { count: "exact", head: true }).eq("email", d.email).gte("created_at", dayAgo),
  ]);
  if ((byIp ?? 0) >= 5) return { ok: false, error: "Muitos cadastros em pouco tempo. Tente de novo mais tarde." };
  if ((byEmail ?? 0) >= 3) return { ok: true }; // já enviamos confirmações hoje: não manda outra

  const { data: req, error } = await db
    .from("signup_requests")
    .insert({ name: d.name, company: d.company || null, email: d.email, whatsapp, regimes: valid, ip_hash: ipHash })
    .select("token")
    .single();
  if (error || !req) return { ok: false, error: "Não foi possível registrar o cadastro. Tente de novo." };

  const msg = signupEmail(d.name, `${siteUrl()}/cadastro/confirmar/${req.token}`);
  const sent = await sendSystemEmail({ to: d.email, ...msg });
  if (!sent.ok) return { ok: false, error: "Não conseguimos enviar o e-mail de confirmação. Tente de novo mais tarde." };
  return { ok: true };
}

/** Status de um link de confirmação. */
export async function signupStatus(token: string) {
  if (!z.uuid().safeParse(token).success) return "invalid" as const;
  const db = serviceClient();
  if (!db) return "invalid" as const;
  const { data } = await db.from("signup_requests").select("created_at, confirmed_at").eq("token", token).maybeSingle();
  if (!data) return "invalid" as const;
  if (data.confirmed_at) return "done" as const;
  if (Date.now() - new Date(data.created_at).getTime() > 7 * 86_400_000) return "expired" as const;
  return "pending" as const;
}

/**
 * Confirma o cadastro: cria o cliente (origem "site") ou, se o e-mail já é cliente,
 * reativa o recebimento e soma os regimes escolhidos, sem trocar nome, empresa e regimes que já existiam.
 */
export async function confirmSignup(token: string) {
  if ((await signupStatus(token)) !== "pending") return false;
  const db = serviceClient()!;
  const { data: claimed } = await db
    .from("signup_requests")
    .update({ confirmed_at: new Date().toISOString() })
    .eq("token", token)
    .is("confirmed_at", null)
    .select("id, name, company, email, whatsapp, regimes")
    .maybeSingle();
  if (!claimed) return false;

  const { data: existing } = await db.from("clients").select("id, whatsapp").eq("email", claimed.email).maybeSingle();
  let clientId = existing?.id as string | undefined;
  if (existing) {
    await db
      .from("clients")
      .update({ status: "active", unsubscribed_at: null, ...(existing.whatsapp || !claimed.whatsapp ? {} : { whatsapp: claimed.whatsapp }) })
      .eq("id", existing.id);
  } else {
    const { data: created } = await db
      .from("clients")
      .insert({ contact_name: claimed.name, company_name: claimed.company, email: claimed.email, whatsapp: claimed.whatsapp, source: "site" })
      .select("id")
      .single();
    clientId = created?.id;
  }
  if (!clientId) return false;

  const { data: groups } = await db.from("distribution_groups").select("id, tax_regimes!inner(slug)").eq("active", true).in("tax_regimes.slug", claimed.regimes);
  const members = (groups ?? []).map((g) => ({ client_id: clientId!, group_id: g.id as string }));
  if (members.length) await db.from("client_group_members").upsert(members, { onConflict: "client_id,group_id", ignoreDuplicates: true });

  await db.from("signup_requests").update({ client_id: clientId }).eq("id", claimed.id);
  await db.from("audit_log").insert({ entity: "client", entity_id: clientId, action: existing ? "resubscribed_site" : "signup_site", data: { name: claimed.name } });
  return true;
}
