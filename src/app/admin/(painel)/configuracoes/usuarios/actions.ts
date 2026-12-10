"use server";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { siteUrl } from "@/lib/email/config";
import { accessEmail, sendSystemEmail } from "@/lib/email/sender";
import { serviceClient } from "@/lib/supabase/public";
import { sessionClient } from "@/lib/supabase/server";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const InviteSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(120),
  email: z.email("Informe um e-mail válido.").trim().toLowerCase(),
  role: z.enum(["admin", "editor"]),
});

const confirmUrl = (hash: string, type: "invite" | "recovery") => `${siteUrl()}/admin/auth/confirmar?token_hash=${hash}&type=${type}`;

/** Convida alguém da equipe: cria o acesso e envia o e-mail para a pessoa criar a própria senha. */
export async function inviteMember(input: z.input<typeof InviteSchema>): Promise<Result> {
  const { staff } = await requireAdmin();
  const p = InviteSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };

  // Usuário novo → link de convite. Já existe (ex.: criado antes no Supabase) → link de definir senha.
  let link: string;
  let userId: string;
  const invite = await db.auth.admin.generateLink({ type: "invite", email: p.data.email, options: { data: { full_name: p.data.name } } });
  if (!invite.error && invite.data.user) {
    userId = invite.data.user.id;
    link = confirmUrl(invite.data.properties.hashed_token, "invite");
  } else {
    const rec = await db.auth.admin.generateLink({ type: "recovery", email: p.data.email });
    if (rec.error || !rec.data.user) return { ok: false, error: "Não foi possível criar o acesso para esse e-mail." };
    userId = rec.data.user.id;
    link = confirmUrl(rec.data.properties.hashed_token, "recovery");
  }

  const { error } = await db
    .from("admin_profiles")
    .upsert({ user_id: userId, full_name: p.data.name, role: p.data.role, active: true }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "Acesso criado, mas não foi possível salvar o perfil." };

  const sent = await sendSystemEmail({ to: p.data.email, ...accessEmail("invite", p.data.name, link) });
  await db.from("audit_log").insert({ entity: "user", entity_id: userId, action: "invited", actor: staff.id, data: { role: p.data.role } });
  if (!sent.ok) return { ok: false, error: `Acesso criado, mas o e-mail não foi enviado: ${sent.error}` };
  return { ok: true, message: `Convite enviado para ${p.data.email}.` };
}

/** Reenvia o e-mail de acesso (convite expirado ou senha esquecida). */
export async function resendAccess(userId: string): Promise<Result> {
  const { staff } = await requireAdmin();
  const db = serviceClient();
  if (!db || !z.uuid().safeParse(userId).success) return { ok: false, error: "Usuário inválido." };
  const { data: u } = await db.auth.admin.getUserById(userId);
  const { data: profile } = await db.from("admin_profiles").select("full_name, active").eq("user_id", userId).maybeSingle();
  if (!u.user?.email || !profile) return { ok: false, error: "Usuário não encontrado." };
  if (!profile.active) return { ok: false, error: "Ative o usuário antes de reenviar o acesso." };
  const rec = await db.auth.admin.generateLink({ type: "recovery", email: u.user.email });
  if (rec.error) return { ok: false, error: "Não foi possível gerar o link." };
  const kind = u.user.last_sign_in_at ? "recovery" : "invite";
  const sent = await sendSystemEmail({ to: u.user.email, ...accessEmail(kind, profile.full_name, confirmUrl(rec.data.properties.hashed_token, "recovery")) });
  await db.from("audit_log").insert({ entity: "user", entity_id: userId, action: "access_resent", actor: staff.id, data: {} });
  return sent.ok ? { ok: true, message: `E-mail enviado para ${u.user.email}.` } : { ok: false, error: sent.error };
}

const UpdateSchema = z.object({ userId: z.uuid(), role: z.enum(["admin", "editor"]), active: z.boolean() });

/** Muda papel ou ativa/desativa. Nunca deixa o painel sem nenhum administrador ativo. */
export async function updateMember(input: z.input<typeof UpdateSchema>): Promise<Result> {
  const { supabase, staff } = await requireAdmin();
  const p = UpdateSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Dados inválidos." };
  const d = p.data;
  if (d.userId === staff.id && !d.active) return { ok: false, error: "Você não pode desativar o seu próprio acesso." };

  if (d.role !== "admin" || !d.active) {
    const { data: admins } = await supabase.from("admin_profiles").select("user_id").eq("role", "admin").eq("active", true);
    const others = (admins ?? []).filter((a) => a.user_id !== d.userId);
    if (others.length === 0) return { ok: false, error: "O painel precisa ter pelo menos um administrador ativo." };
  }
  const { error } = await supabase.from("admin_profiles").update({ role: d.role, active: d.active }).eq("user_id", d.userId);
  if (error) return { ok: false, error: "Não foi possível salvar." };
  await supabase.from("audit_log").insert({ entity: "user", entity_id: d.userId, action: "updated", actor: staff.id, data: { role: d.role, active: d.active } });
  return { ok: true };
}

/** Minha conta: nome. */
export async function updateMyName(name: string): Promise<Result> {
  const { staff } = await requireStaff();
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 120) return { ok: false, error: "Informe um nome válido." };
  const db = serviceClient();
  if (!db) return { ok: false, error: "Configuração do servidor incompleta." };
  const { error } = await db.from("admin_profiles").update({ full_name: clean }).eq("user_id", staff.id);
  return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true, message: "Nome atualizado." };
}

const PasswordSchema = z
  .object({ current: z.string().min(1, "Informe a senha atual."), password: z.string().min(8, "A senha nova precisa ter pelo menos 8 caracteres.").max(72), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "As senhas novas não são iguais." });

/** Minha conta: trocar a senha (confere a senha atual antes). */
export async function changeMyPassword(input: z.input<typeof PasswordSchema>): Promise<Result> {
  const { staff } = await requireStaff();
  const p = PasswordSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };

  // Confere a senha atual com um cliente separado (não mexe na sessão do navegador)
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await check.auth.signInWithPassword({ email: staff.email, password: p.data.current });
  if (wrong) return { ok: false, error: "Senha atual incorreta." };
  await check.auth.signOut({ scope: "local" });

  const supabase = await sessionClient();
  const { error } = await supabase.auth.updateUser({ password: p.data.password });
  if (error) return { ok: false, error: /different from the old/i.test(error.message) ? "Use uma senha diferente da atual." : "Não foi possível trocar a senha." };
  return { ok: true, message: "Senha alterada." };
}
