import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sessionClient } from "@/lib/supabase/server";

/**
 * Link do e-mail de convite ou de redefinição de senha.
 * Confirma o token, cria a sessão e leva a pessoa para definir a senha.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  if (!tokenHash || (type !== "invite" && type !== "recovery")) return to("/admin/login?erro=link");

  const supabase = await sessionClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return to("/admin/login?erro=link");
  return to(`/admin/definir-senha?origem=${type === "invite" ? "convite" : "recuperacao"}`);
}
