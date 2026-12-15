import { DEFAULT_NOTICE_IMAGE } from "@/lib/default-notice-image";
import { renderNoticeArt } from "@/lib/notice-art";
import { serviceClient } from "@/lib/supabase/public";

/**
 * Imagem do aviso (usada no e-mail e no WhatsApp, que precisam de um endereço público).
 * Só serve avisos já agendados/enviados; rascunhos e cancelados não aparecem.
 */
export async function GET(_req: Request, ctx: RouteContext<"/avisos/[id]/imagem">) {
  const { id } = await ctx.params;
  // Imagem padrão servida direto (o WhatsApp não segue redirecionamentos de forma confiável)
  const fallback = new Response(new Uint8Array(DEFAULT_NOTICE_IMAGE), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
  });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fallback;
  const db = serviceClient();
  if (!db) return fallback;
  const { data: n } = await db.from("notices").select("image_path, status, label").eq("id", id).maybeSingle();
  if (!n || n.status === "cancelled" || n.status === "draft") return fallback;
  // Sem arte própria: arte padrão da Bravio com o texto escolhido no aviso
  if (!n.image_path) return renderNoticeArt(n.label);
  const { data: blob } = await db.storage.from("calendars").download(n.image_path);
  if (!blob) return renderNoticeArt(n.label);
  return new Response(blob, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
  });
}
