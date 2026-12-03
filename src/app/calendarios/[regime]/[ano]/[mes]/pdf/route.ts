import { getCalendar } from "@/lib/data";
import { monthName } from "@/lib/calendar";
import { parseIntIn } from "@/lib/routes";
import { serviceClient } from "@/lib/supabase/public";

/**
 * Download do arquivo oficial. Só funciona para calendários PUBLICADOS:
 * confere a publicação e redireciona para um link assinado que expira em 60 s.
 */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/calendarios/[regime]/[ano]/[mes]/pdf">,
) {
  const p = await ctx.params;
  const year = parseIntIn(p.ano, 2000, 2100);
  const month = parseIntIn(p.mes, 1, 12);
  if (!year || !month) return new Response("Não encontrado", { status: 404 });

  const calendar = await getCalendar(p.regime, year, month).catch(() => null);
  const admin = serviceClient();
  if (!calendar?.hasFile || !admin) return new Response("Arquivo não disponível", { status: 404 });

  const { data: cal } = await admin.from("calendars").select("current_version_id").eq("id", calendar.id).single();
  const { data: version } = await admin
    .from("calendar_versions")
    .select("file_path, pdf_path")
    .eq("id", cal?.current_version_id ?? "")
    .single();
  const path = version?.pdf_path ?? version?.file_path;
  if (!path) return new Response("Arquivo não disponível", { status: 404 });

  const ext = path.split(".").pop() ?? "pdf";
  const fileName = `Calendario Fiscal ${calendar.regimeName} ${monthName(month)} ${year}.${ext}`;
  const { data: signed, error } = await admin.storage
    .from("calendars")
    .createSignedUrl(path, 60, { download: fileName });
  if (error || !signed) return new Response("Arquivo não disponível", { status: 404 });

  return Response.redirect(signed.signedUrl, 302);
}
