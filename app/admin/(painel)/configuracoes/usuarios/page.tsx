import Link from "next/link";
import { UsersManager, type Member } from "@/components/admin/UsersManager";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/public";

export const metadata = { title: "Usuários e permissões" };

export default async function UsuariosPage() {
  const { supabase, staff } = await requireAdmin();
  const db = serviceClient();
  const [{ data: profiles }, users] = await Promise.all([
    supabase.from("admin_profiles").select("user_id, full_name, role, active").order("full_name"),
    db ? db.auth.admin.listUsers({ perPage: 200 }) : Promise.resolve(null),
  ]);
  const byId = new Map((users?.data.users ?? []).map((u) => [u.id, u]));
  const members: Member[] = (profiles ?? []).map((p) => {
    const u = byId.get(p.user_id);
    return {
      userId: p.user_id,
      name: p.full_name,
      email: u?.email ?? "—",
      role: p.role,
      active: p.active,
      lastSignIn: u?.last_sign_in_at ?? null,
      isMe: p.user_id === staff.id,
    };
  });

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/configuracoes" className="text-bravio-gray hover:text-white">‹ Configurações</Link>
      </p>
      <PageHeader title="Usuários e permissões" text="Quem acessa o painel. Pessoas inativas não conseguem entrar." />
      <UsersManager members={members} />
    </>
  );
}
