import { AccountForms } from "@/components/admin/AccountForms";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../../auth-actions";

export const metadata = { title: "Minha conta" };

export default async function ContaPage() {
  const { staff } = await requireStaff();
  return (
    <>
      <PageHeader title="Minha conta" />
      <AccountForms name={staff.fullName} email={staff.email} role={staff.role} />
      <form action={signOut} className="mt-6">
        <button className="min-h-11 rounded-full border border-white/15 px-5 text-sm font-semibold hover:border-white/40">Sair do painel</button>
      </form>
    </>
  );
}
