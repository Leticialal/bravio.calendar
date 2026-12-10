import type { Metadata } from "next";
import { Suspense } from "react";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { PasswordForm } from "./PasswordForm";

export const metadata: Metadata = { title: "Definir senha", robots: { index: false } };

export default function DefinirSenhaPage({ searchParams }: PageProps<"/admin/definir-senha">) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="bg-bravio-card w-full max-w-md rounded-[var(--radius-card-sm)] p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)] md:p-10">
        <BravioLogo className="h-7 w-auto text-white" />
        <Suspense fallback={<h1 className="mt-8 text-2xl font-semibold">Definir senha</h1>}>
          <Title searchParams={searchParams} />
        </Suspense>
        <PasswordForm />
      </div>
    </main>
  );
}

async function Title({ searchParams }: { searchParams: PageProps<"/admin/definir-senha">["searchParams"] }) {
  const sp = await searchParams;
  const invite = sp.origem === "convite";
  return (
    <>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight">{invite ? "Bem-vindo(a) ao painel" : "Criar senha nova"}</h1>
      <p className="mt-1 text-sm text-white/60">
        {invite ? "Crie a senha que você vai usar para entrar no painel da Bravio." : "Escolha uma senha nova para o seu acesso."}
      </p>
    </>
  );
}
