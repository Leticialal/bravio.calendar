import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar no painel", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="bg-bravio-card w-full max-w-md rounded-[var(--radius-card-sm)] p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)] md:p-10">
        <BravioLogo className="h-7 w-auto text-white" />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Painel da equipe</h1>
        <p className="mt-1 text-sm text-white/60">Acesso restrito à equipe Bravio.</p>
        <Suspense>
          <Notice searchParams={searchParams} />
        </Suspense>
        <LoginForm />
        <p className="mt-5 text-center text-sm">
          <Link href="/admin/esqueci-senha" className="text-bravio-lilac hover:underline">
            Esqueci minha senha
          </Link>
        </p>
      </div>
    </main>
  );
}

async function Notice({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.erro === "link") {
    return (
      <p role="alert" className="mt-5 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
        Este link expirou ou já foi usado. Peça um novo convite ou use “Esqueci minha senha”.
      </p>
    );
  }
  if (sp.senha === "ok") {
    return (
      <p role="status" className="mt-5 rounded-xl bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
        Se o e-mail estiver cadastrado, enviamos um link para redefinir a senha. Confira também o spam.
      </p>
    );
  }
  if (sp.erro !== "sem-acesso") return null;
  return (
    <p role="alert" className="mt-5 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
      Seu usuário entrou, mas ainda não tem permissão para o painel. Peça a um administrador para liberar o acesso.
    </p>
  );
}
