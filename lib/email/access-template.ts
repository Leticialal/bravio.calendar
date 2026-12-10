/** Modelo do e-mail de acesso ao painel (convite ou redefinição de senha). */
import { siteUrl } from "./site-url";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** E-mail de acesso ao painel: convite ou redefinição de senha. */
export function accessEmail(kind: "invite" | "recovery", name: string | null, link: string, base = siteUrl()) {
  const first = name ? esc(name.split(" ")[0]) : null;
  const font = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif";
  const subject = kind === "invite" ? "Seu acesso ao painel de Calendários Fiscais — Bravio" : "Redefinir sua senha — Painel Bravio";
  const lead =
    kind === "invite"
      ? "Você foi convidado(a) para o painel de Calendários Fiscais da Bravio. Clique no botão para criar sua senha e entrar."
      : "Recebemos um pedido para redefinir a senha do seu acesso ao painel de Calendários Fiscais da Bravio.";
  const cta = kind === "invite" ? "Criar minha senha" : "Redefinir senha";
  const note =
    kind === "invite"
      ? "Se o link expirar, peça um novo convite a quem cadastrou você."
      : "O link vale por pouco tempo. Se você não pediu esta alteração, ignore este e-mail: sua senha continua a mesma.";

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#efedf5;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efedf5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:#171329;background-image:linear-gradient(35deg,#0d0b0c 0%,#171329 40%,#35235F 100%);padding:28px 32px">
<img src="${base}/email/bravio-logo.png" width="120" alt="Bravio" style="display:block;border:0;width:120px;height:auto">
<p style="margin:22px 0 0;color:#ffffff;font-size:22px;font-weight:600;${font}">Painel de Calendários Fiscais</p>
</td></tr>
<tr><td style="padding:32px;color:#171329;font-size:16px;line-height:1.6;${font}">
<p style="margin:0 0 14px">${first ? `Olá, ${first}!` : "Olá!"}</p>
<p style="margin:0 0 26px">${lead}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#7137C8">
<a href="${esc(link)}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none;border-radius:999px;${font}">${cta}</a>
</td></tr></table>
<p style="margin:26px 0 0;color:#6b6880;font-size:13px">${note}</p>
</td></tr></table>
</td></tr></table></body></html>`;

  const text = `${first ? `Olá, ${first}!` : "Olá!"}\n\n${lead}\n\n${cta}: ${link}\n\n${note}`;
  return { subject, html, text };
}
