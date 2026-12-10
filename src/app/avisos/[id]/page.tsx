import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingBlock } from "@/components/public/States";
import { PageShell } from "@/components/site/SiteChrome";
import { serviceClient } from "@/lib/supabase/public";

/** Página pública de um aviso (é o link enviado pelo WhatsApp; a arte aparece como prévia). */

type Params = PageProps<"/avisos/[id]">["params"];

async function loadNotice(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = serviceClient();
  if (!db) return null;
  const { data } = await db.from("notices").select("id, title, message, due_date, status, audience").eq("id", id).maybeSingle();
  if (!data || data.status === "draft" || data.status === "cancelled" || data.audience === "test") return null;
  return data;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const n = await loadNotice(id);
  if (!n) return { title: "Aviso", robots: { index: false } };
  const due = n.due_date ? n.due_date.split("-").reverse().join("/") : null;
  const title = `Atenção: ${n.title}${due ? ` vence em ${due}` : ""}`;
  return {
    title,
    description: n.message.slice(0, 180),
    robots: { index: false },
    openGraph: { title, description: n.message.slice(0, 180), images: [{ url: `/avisos/${n.id}/imagem`, width: 1200, height: 675 }] },
  };
}

export default function AvisoPublicoPage({ params }: { params: Params }) {
  return (
    <PageShell>
      <Suspense fallback={<LoadingBlock height="h-96" />}>
        <Content params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ params }: { params: Params }) {
  const { id } = await params;
  const n = await loadNotice(id);
  if (!n) notFound();
  const due = n.due_date ? n.due_date.split("-").reverse().join("/") : null;
  return (
    <article className="mx-auto mt-6 max-w-2xl overflow-hidden rounded-[1.75rem] border border-white/10 bg-white/[0.03]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/avisos/${n.id}/imagem`} alt={n.title} className="w-full" />
      <div className="p-6 md:p-8">
        <p className="text-sm font-semibold tracking-wide text-bravio-lilac uppercase">Atenção — vencimento</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{n.title}</h1>
        {due && <p className="mt-3 inline-block rounded-xl bg-bravio-violet px-4 py-2 text-lg font-bold">{due}</p>}
        <p className="mt-5 leading-relaxed whitespace-pre-line text-white/80">{n.message}</p>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-bravio-night">Ver calendários fiscais</Link>
      </div>
    </article>
  );
}
