import Link from "next/link";
import { ClientForm } from "@/components/admin/ClientForm";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminRegimes } from "@/lib/admin-data";
import type { RegimeSlug } from "@/lib/clients";

export const metadata = { title: "Novo cliente" };

export default async function NovoClientePage() {
  const { supabase } = await requireStaff();
  const regimes = await adminRegimes(supabase);
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/clientes" className="text-bravio-gray hover:text-white">
          ‹ Clientes
        </Link>
      </p>
      <PageHeader title="Novo cliente" />
      <ClientForm regimes={regimes.map((r) => ({ slug: r.slug as RegimeSlug, name: r.name }))} />
    </>
  );
}
