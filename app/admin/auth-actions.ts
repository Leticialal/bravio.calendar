"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { siteUrl } from "@/lib/email/config";
import { accessEmail, sendSystemEmail } from "@/lib/email/sender";
import { serviceClient } from "@/lib/supabase/public";
import { sessionClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

const LoginSchema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  const email = String(form.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const supabase = await sessionClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "E-mail ou senha incorretos.", email };
  redirect("/admin");
}

export async function signOut() {
  const supabase = await sessionClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

/**
 * "Esqueci minha senha". Responde sempre a mesma coisa (não revela se o e-mail existe)
 * e só envia o link para quem é da equipe e está ativo.
 */
export async function requestPasswordReset(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!z.email().safeParse(email).success) return { error: "Informe um e-mail válido.", email };

  const db = serviceClient();
  if (db) {
    const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
    if (!error && data.user) {
      const { data: profile } = await db.from("admin_profiles").select("full_name, active").eq("user_id", data.user.id).maybeSingle();
      if (profile?.active) {
        const link = `${siteUrl()}/admin/auth/confirmar?token_hash=${data.properties.hashed_token}&type=recovery`;
        await sendSystemEmail({ to: email, ...accessEmail("recovery", profile.full_name, link) });
      }
    }
  }
  redirect("/admin/login?senha=ok");
}

const PasswordSchema = z
  .object({
    password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "As senhas não são iguais.", path: ["confirm"] });

/** Define a senha depois do convite ou da recuperação (a sessão veio do link do e-mail). */
export async function setNewPassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = PasswordSchema.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await sessionClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Sua sessão expirou. Abra de novo o link do e-mail." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: /different from the old/i.test(error.message) ? "Use uma senha diferente da anterior." : "Não foi possível salvar a senha. Tente novamente." };
  }
  redirect("/admin");
}
