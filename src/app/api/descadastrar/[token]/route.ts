import { unsubscribeByToken } from "@/lib/unsubscribe";

/** Descadastro em um clique (cabeçalho List-Unsubscribe-Post usado pelo Gmail e outros). */
export async function POST(_req: Request, ctx: RouteContext<"/api/descadastrar/[token]">) {
  const { token } = await ctx.params;
  await unsubscribeByToken(token);
  return new Response(null, { status: 200 });
}
