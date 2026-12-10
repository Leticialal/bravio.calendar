/** E-mail interno: lembrete para a equipe enviar pelo WhatsApp manual. */
import { siteUrl } from "./site-url";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function reminderEmail(what: string, link: string, base = siteUrl()) {
  const font = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif";
  const subject = `Hora de enviar pelo WhatsApp: ${what.replace(/^o (aviso|calendário) /, "")}`;
  const lead = `Está na hora de enviar ${what} pelo WhatsApp. A lista já está pronta: é só abrir, tocar em “Abrir no WhatsApp” em cada cliente e enviar.`;

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#efedf5;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efedf5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:#171329;background-image:linear-gradient(35deg,#0d0b0c 0%,#171329 40%,#35235F 100%);padding:28px 32px">
<img src="${base}/email/bravio-logo.png" width="120" alt="Bravio" style="display:block;border:0;width:120px;height:auto">
<p style="margin:22px 0 0;color:#ffffff;font-size:22px;font-weight:600;${font}">Lembrete de envio</p>
</td></tr>
<tr><td style="padding:32px;color:#171329;font-size:16px;line-height:1.6;${font}">
<p style="margin:0 0 26px">${esc(lead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#25D366">
<a href="${esc(link)}" style="display:inline-block;padding:14px 28px;color:#0b2e1a;font-size:16px;font-weight:600;text-decoration:none;border-radius:999px;${font}">Abrir lista de envio</a>
</td></tr></table>
<p style="margin:26px 0 0;color:#6b6880;font-size:13px">Você recebeu este lembrete porque faz parte da equipe do painel de Calendários Fiscais.</p>
</td></tr></table>
</td></tr></table></body></html>`;

  const text = `${lead}\n\nAbrir lista de envio: ${link}`;
  return { subject, html, text };
}
