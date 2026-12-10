import type { Metadata } from "next";
import Link from "next/link";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Esqueci minha senha", robots: { index: false } };

export default function EsqueciSenhaPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="bg-bravio-card w-full max-w-md rounded-[var(--radius-card-sm)] p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)] md:p-10">
        <BravioLogo className="h-7 w-auto text-white" />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Esqueci minha senha</h1>
        <p className="mt-1 text-sm text-white/60">Informe o e-mail do seu acesso. Vamos enviar um link para criar uma senha nova.</p>
        <ResetForm />
        <p className="mt-5 text-center text-sm">
          <Link href="/admin/login" className="text-bravio-lilac hover:underline">Voltar para o login</Link>
        </p>
      </div>
    </main>
  );
}
