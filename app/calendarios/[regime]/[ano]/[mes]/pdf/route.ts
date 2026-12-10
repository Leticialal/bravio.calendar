import { downloadCalendar } from "@/lib/download";

export async function GET(_req: Request, ctx: RouteContext<"/calendarios/[regime]/[ano]/[mes]/pdf">) {
  return downloadCalendar(await ctx.params, "pdf");
}
