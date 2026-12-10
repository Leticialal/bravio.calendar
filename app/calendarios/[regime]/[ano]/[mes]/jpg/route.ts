import { downloadCalendar } from "@/lib/download";

export async function GET(req: Request, ctx: RouteContext<"/calendarios/[regime]/[ano]/[mes]/jpg">) {
  // ?inline=1 → mostra a imagem (usado no e-mail) em vez de baixar
  return downloadCalendar(await ctx.params, "jpg", new URL(req.url).searchParams.has("inline"));
}
