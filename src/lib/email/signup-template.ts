/** E-mail de confirmação do cadastro feito pelo site (dupla confirmação). */
import { siteUrl } from "./site-url";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function signupEmail(name: string, link: string, base = siteUrl()) {
  const first = esc(name.trim().split(/\s+/)[0] ?? "");
  const font = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif";
  const subject = "Confirme seu cadastro no Calendário Fiscal Bravio";
  const lead =
    "Recebemos seu pedido para receber o calendário fiscal e os avisos de vencimento da Bravio por e-mail. Para começar a receber, confirme seu cadastro no botão abaixo.";
  const note = "Se você não fez este pedido, é só ignorar este e-mail: sem a confirmação, nada será enviado.";

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#efedf5;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efedf5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:#171329;background-image:linear-gradient(35deg,#0d0b0c 0%,#171329 40%,#35235F 100%);padding:28px 32px">
<img src="${base}/email/bravio-logo.png" width="120" alt="Bravio" style="display:block;border:0;width:120px;height:auto">
<p style="margin:22px 0 0;color:#ffffff;font-size:22px;font-weight:600;${font}">Calendário Fiscal</p>
</td></tr>
<tr><td style="padding:32px;color:#171329;font-size:16px;line-height:1.6;${font}">
<p style="margin:0 0 14px">${first ? `Olá, ${first}!` : "Olá!"}</p>
<p style="margin:0 0 26px">${lead}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#7137C8">
<a href="${esc(link)}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none;border-radius:999px;${font}">Confirmar cadastro</a>
</td></tr></table>
<p style="margin:26px 0 0;color:#6b6880;font-size:13px">${note}</p>
</td></tr></table>
</td></tr></table></body></html>`;

  const text = `${first ? `Olá, ${first}!` : "Olá!"}\n\n${lead}\n\nConfirmar cadastro: ${link}\n\n${note}`;
  return { subject, html, text };
}
