import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ManualWhatsAppList } from "@/components/admin/ManualWhatsAppList";
import { loadSettings, siteUrl } from "@/lib/email/config";
import { listWhatsAppClients, manualSends, regimeWhatsAppClients, targetWhatsAppClients } from "@/lib/manual-data";
import { noticeWhatsAppText } from "@/lib/whatsapp-manual";

export type ManualNotice = {
  id: string;
  title: string;
  label?: string | null;
  message: string;
  due_date: string | null;
  audience: string;
  regime_id: number | null;
  list_id: string | null;
  test_whatsapps: string[] | null;
};

/** Lista de clientes do aviso com o botão "Abrir no WhatsApp" para cada um. */
export async function NoticeManualList({ supabase, n }: { supabase: SupabaseClient; n: ManualNotice }) {
  const isTest = n.audience === "test";
  const [clients, sends, { email }] = await Promise.all([
    isTest
      ? Promise.resolve((n.test_whatsapps ?? []).map((phone, i) => ({ id: `teste-${i}`, name: "Teste", company: null as string | null, phone })))
      : n.audience === "regime"
        ? regimeWhatsAppClients(supabase, n.regime_id!)
        : n.audience === "list"
          ? listWhatsAppClients(supabase, n.list_id!)
          : targetWhatsAppClients(supabase, n.id),
    manualSends(supabase, "notice_id", n.id),
    loadSettings(supabase),
  ]);
  const due = n.due_date ? n.due_date.split("-").reverse().join("/") : null;
  const url = `${siteUrl()}/avisos/${n.id}`;

  return (
    <ManualWhatsAppList
      target="notice"
      targetId={n.id}
      track={!isTest}
      items={clients.map((c) => ({
        clientId: c.id,
        name: c.name,
        company: c.company,
        phone: c.phone,
        text: noticeWhatsAppText({ name: c.name, title: n.title, label: n.label, due, message: n.message, url, signature: email.signature }),
        sentAt: sends.get(c.id)?.sentAt ?? null,
        sentBy: sends.get(c.id)?.by ?? null,
      }))}
    />
  );
}
