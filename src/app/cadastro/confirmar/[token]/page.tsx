import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageShell } from "@/components/site/SiteChrome";
import { confirmSignup, signupStatus } from "@/lib/signup";

export const metadata: Metadata = { title: "Confirmar cadastro", robots: { index: false } };

/**
 * Link do e-mail de confirmação. Pede um clique (evita que antivírus de e-mail,
 * que abrem os links sozinhos, confirmem pela pessoa).
 */
export default function ConfirmarCadastroPage({ params, searchParams }: PageProps<"/cadastro/confirmar/[token]">) {
  return (
    <PageShell>
      <Suspense>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/cadastro/confirmar/[token]">, "params" | "searchParams">) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const status = sp.feito ? "done" : await signupStatus(token);

  async function confirm() {
    "use server";
    await confirmSignup(token);
    const { redirect } = await import("next/navigation");
    redirect(`/cadastro/confirmar/${token}?feito=1`);
  }

  const box = "mx-auto mt-10 max-w-lg rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-8 text-center";
  const back = (
    <Link href="/" className="mt-6 inline-block text-sm text-bravio-lilac hover:text-white">
      Ver os calendários
    </Link>
  );

  if (status === "done")
    return (
      <div className={box}>
        <h1 className="text-2xl font-semibold">Cadastro confirmado</h1>
        <p className="mt-3 text-white/70">A partir de agora você recebe o calendário fiscal e os avisos da Bravio por e-mail. Pode cancelar quando quiser pelo link em cada e-mail.</p>
        {back}
      </div>
    );
  if (status !== "pending")
    return (
      <div className={box}>
        <h1 className="text-2xl font-semibold">{status === "expired" ? "Este link expirou" : "Link inválido"}</h1>
        <p className="mt-3 text-white/70">Faça o cadastro de novo na página inicial para receber um novo link de confirmação.</p>
        <Link href="/#receber" className="mt-6 inline-block text-sm text-bravio-lilac hover:text-white">
          Fazer o cadastro
        </Link>
      </div>
    );
  return (
    <div className={box}>
      <h1 className="text-2xl font-semibold">Confirmar cadastro</h1>
      <p className="mt-3 text-white/70">Clique abaixo para começar a receber o calendário fiscal e os avisos da Bravio por e-mail.</p>
      <form action={confirm} className="mt-6">
        <button className="min-h-12 rounded-full bg-white px-6 font-semibold text-bravio-night">Confirmar cadastro</button>
      </form>
    </div>
  );
}
