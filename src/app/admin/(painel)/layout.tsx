import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav, NavLinks } from "@/components/admin/AdminNav";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { LoadingBlock } from "@/components/public/States";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../auth-actions";

export const metadata: Metadata = {
  title: { default: "Painel", template: "%s | Painel Bravio" },
  robots: { index: false },
};

export default function PainelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-white/10 bg-black/30 p-4 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-r md:border-b-0 md:p-5">
        <div className="mb-4 flex items-center justify-between md:mb-8 md:block">
          <Link href="/admin" aria-label="Painel">
            <BravioLogo className="h-6 w-auto text-white" />
          </Link>
          <Link href="/" className="text-xs text-bravio-gray hover:text-white md:mt-2 md:block">
            Ver site público ↗
          </Link>
        </div>
        <Suspense fallback={<NavLinks path="" />}>
          <AdminNav />
        </Suspense>
        <div className="mt-auto hidden pt-6 md:block">
          <Suspense>
            <UserChip />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 px-5 py-8 md:px-10 md:py-10">
        <Suspense fallback={<LoadingBlock height="h-96" />}>{children}</Suspense>
      </main>
    </div>
  );
}

async function UserChip() {
  const { staff } = await requireStaff();
  return (
    <div className="rounded-2xl border border-white/10 p-3 text-sm">
      <p className="truncate font-medium">{staff.fullName}</p>
      <p className="truncate text-xs text-bravio-gray">{staff.email}</p>
      <div className="mt-2 flex gap-3">
        <Link href="/admin/conta" className="text-xs font-semibold text-bravio-lilac hover:underline">
          Minha conta
        </Link>
        <form action={signOut}>
          <button type="submit" className="text-xs font-semibold text-bravio-lilac hover:underline">
            Sair
          </button>
        </form>
      </div>
    </div>
  );
}
