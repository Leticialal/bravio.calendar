import { requireStaff } from "@/lib/auth";
import { renderNoticeArt } from "@/lib/notice-art";

/** Prévia da arte padrão com o texto digitado (só para a equipe logada). */
export async function GET(req: Request) {
  await requireStaff();
  const texto = new URL(req.url).searchParams.get("texto");
  return renderNoticeArt(texto, "private, max-age=300");
}
