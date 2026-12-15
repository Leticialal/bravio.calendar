import Link from "next/link";
import { notFound } from "next/navigation";
import { NoticeManualList } from "@/components/admin/NoticeManualList";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Enviar aviso pelo WhatsApp" };

export default async function AvisoWhatsAppPage({ params }: PageProps<"/admin/avisos/[id]/whatsapp">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { data: n } = await supabase.from("notices").select("id, title, label, message, due_date, audience, regime_id, list_id, status, test_whatsapps").eq("id", id).maybeSingle();
  if (!n) notFound();
  const due = n.due_date ? n.due_date.split("-").reverse().join("/") : null;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/admin/avisos/${n.id}`} className="text-bravio-gray hover:text-white">‹ {n.title}</Link></p>
      <PageHeader
        title="Enviar pelo WhatsApp"
        text={`${n.audience === "test" ? "Teste · " : ""}${n.title}${due ? ` · vence ${due}` : ""}. A mensagem leva um link do aviso; o WhatsApp mostra a arte como prévia.`}
      />
      <NoticeManualList supabase={supabase} n={n} />
    </>
  );
}
