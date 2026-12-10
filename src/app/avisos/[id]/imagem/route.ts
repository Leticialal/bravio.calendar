import { serviceClient } from "@/lib/supabase/public";

/**
 * Imagem do aviso (usada no e-mail e no WhatsApp, que precisam de um endereço público).
 * Só serve avisos já agendados/enviados; rascunhos e cancelados não aparecem.
 */
export async function GET(req: Request, ctx: RouteContext<"/avisos/[id]/imagem">) {
  const { id } = await ctx.params;
  // Imagem padrão servida direto (o WhatsApp não segue redirecionamentos de forma confiável)
  const fallback = await fetch(new URL("/avisos/aviso-padrao.jpg", req.url))
    .then((r) => new Response(r.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" } }))
    .catch(() => new Response("Imagem indisponível", { status: 404 }));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fallback;
  const db = serviceClient();
  if (!db) return fallback;
  const { data: n } = await db.from("notices").select("image_path, status").eq("id", id).maybeSingle();
  if (!n?.image_path || n.status === "cancelled" || n.status === "draft") return fallback;
  const { data: blob } = await db.storage.from("calendars").download(n.image_path);
  if (!blob) return fallback;
  return new Response(blob, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
  });
}
