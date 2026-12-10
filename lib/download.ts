import "server-only";
import { getCalendar } from "./data";
import { monthName } from "./calendar";
import { parseIntIn } from "./routes";
import { serviceClient } from "./supabase/public";

/**
 * Download do arquivo oficial de um calendário PUBLICADO, em PDF ou JPG.
 * Confere a publicação e redireciona para um link assinado que expira em 60 s.
 */
export async function downloadCalendar(
  params: { regime: string; ano: string; mes: string },
  format: "pdf" | "jpg",
  inline = false,
) {
  const year = parseIntIn(params.ano, 2000, 2100);
  const month = parseIntIn(params.mes, 1, 12);
  if (!year || !month) return new Response("Não encontrado", { status: 404 });

  const calendar = await getCalendar(params.regime, year, month).catch(() => null);
  const admin = serviceClient();
  if (!calendar?.hasFile || !admin) return new Response("Arquivo não disponível", { status: 404 });

  const { data: cal } = await admin.from("calendars").select("current_version_id").eq("id", calendar.id).single();
  const { data: v } = await admin
    .from("calendar_versions")
    .select("file_path, pdf_path, image_path")
    .eq("id", cal?.current_version_id ?? "")
    .single();
  const path = format === "pdf" ? (v?.pdf_path ?? v?.file_path) : v?.image_path;
  if (!path) return new Response("Arquivo não disponível neste formato", { status: 404 });

  const fileName = `Calendario Fiscal ${calendar.regimeName} ${monthName(month)} ${year}.${format}`;
  const { data: signed, error } = await admin.storage
    .from("calendars")
    .createSignedUrl(path, inline ? 3600 : 60, inline ? undefined : { download: fileName });
  if (error || !signed) return new Response("Arquivo não disponível", { status: 404 });

  return Response.redirect(signed.signedUrl, 302);
}
