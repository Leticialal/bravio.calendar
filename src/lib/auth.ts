import "server-only";
import { redirect } from "next/navigation";
import { sessionClient } from "./supabase/server";

export type Staff = {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "editor";
};

/**
 * Garante que quem está acessando é da equipe Bravio (admin_profiles ativo).
 * Devolve o usuário e um cliente Supabase com a sessão dele.
 */
export async function requireStaff() {
  const supabase = await sessionClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/admin/login");

  const { data: profile } = await supabase
    .from("admin_profiles")
    .select("full_name, role, active")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!profile?.active) redirect("/admin/login?erro=sem-acesso");

  const staff: Staff = {
    id: auth.user.id,
    email: auth.user.email ?? "",
    fullName: profile.full_name,
    role: profile.role,
  };
  return { supabase, staff };
}

/** Igual a requireStaff, mas só para administradores. */
export async function requireAdmin() {
  const ctx = await requireStaff();
  if (ctx.staff.role !== "admin") redirect("/admin?erro=sem-permissao");
  return ctx;
}
