import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/site/SiteChrome";
import { unsubscribeByToken } from "@/lib/unsubscribe";

export const metadata: Metadata = { title: "Descadastrar", robots: { index: false } };

/** Página do link "Não quero mais receber". Pede confirmação (evita descadastro por robôs de antivírus). */
export default function DescadastrarPage({ params, searchParams }: PageProps<"/descadastrar/[token]">) {
  return (
    <PageShell>
      <Suspense>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/descadastrar/[token]">, "params" | "searchParams">) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);

  async function confirm() {
    "use server";
    await unsubscribeByToken(token);
    const { redirect } = await import("next/navigation");
    redirect(`/descadastrar/${token}?feito=1`);
  }

  return (
    <div className="mx-auto mt-10 max-w-lg rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-8 text-center">
      {sp.feito ? (
        <>
          <h1 className="text-2xl font-semibold">Pronto, descadastro feito</h1>
          <p className="mt-3 text-white/70">Você não vai mais receber os e-mails com o calendário fiscal. Os calendários continuam disponíveis neste site.</p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">Parar de receber os e-mails?</h1>
          <p className="mt-3 text-white/70">Você deixará de receber o calendário fiscal mensal da Bravio por e-mail.</p>
          <form action={confirm} className="mt-6">
            <button className="min-h-12 rounded-full bg-white px-6 font-semibold text-bravio-night">Confirmar descadastro</button>
          </form>
        </>
      )}
    </div>
  );
}
