import { runDispatch } from "@/lib/email/dispatch";
import { serviceClient } from "@/lib/supabase/public";

export const maxDuration = 60;

/**
 * Chamado pelo agendador do banco (pg_cron) a cada 5 minutos.
 * O token é gerado e guardado dentro do banco; aqui só conferimos se confere.
 */
export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const db = serviceClient();
  if (!db || token.length < 32) return new Response("Não autorizado", { status: 401 });
  const { data: valid } = await db.rpc("cron_token_valid", { p_token: token });
  if (valid !== true) return new Response("Não autorizado", { status: 401 });

  const report = await runDispatch();
  return Response.json(report);
}
