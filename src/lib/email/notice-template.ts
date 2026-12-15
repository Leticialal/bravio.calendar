/** Modelo do e-mail de aviso avulso (vencimento, comunicado ou outro texto). */

export type NoticeEmailData = {
  name: string | null;
  title: string;
  /** Texto do tipo de aviso: "Aviso de vencimento", "Comunicado"… */
  label?: string | null;
  message: string;
  dueLabel: string | null; // "10/12/2026"
  imageUrl: string;
  logoUrl: string;
  siteUrl: string;
  unsubscribeUrl: string | null;
  isTest?: boolean;
  signature?: string;
  footerNote?: string;
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const isDue = (label?: string | null) => !label || /vencimento/i.test(label);
const kindLabel = (d: Pick<NoticeEmailData, "label" | "dueLabel">) =>
  d.label || (d.dueLabel ? "Aviso de vencimento" : "Comunicado");

export function noticeSubject(d: Pick<NoticeEmailData, "title" | "dueLabel" | "isTest" | "label">) {
  const pre = d.isTest ? "[TESTE] " : "";
  if (isDue(d.label)) return `${pre}Atenção: ${d.title}${d.dueLabel ? ` vence em ${d.dueLabel.slice(0, 5)}` : ""} — Bravio`;
  return `${pre}${d.label}: ${d.title} — Bravio`;
}

export function noticeText(d: NoticeEmailData) {
  const first = d.name ? d.name.split(" ")[0] : null;
  return [
    first ? `Olá, ${first}!` : "Olá!",
    "",
    isDue(d.label)
      ? `Atenção: ${d.title}${d.dueLabel ? ` — vencimento em ${d.dueLabel}` : ""}.`
      : `${d.label}: ${d.title}${d.dueLabel ? ` — data: ${d.dueLabel}` : ""}.`,
    "",
    d.message,
    "",
    `Calendários fiscais: ${d.siteUrl}`,
    "",
    d.signature || "Equipe Bravio.",
    ...(d.unsubscribeUrl ? ["", `Não quer mais receber estes e-mails? ${d.unsubscribeUrl}`] : []),
  ].join("\n");
}

export function noticeHtml(d: NoticeEmailData) {
  const first = d.name ? esc(d.name.split(" ")[0]) : null;
  const font = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif";
  const paragraphs = esc(d.message)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.title)}</title></head>
<body style="margin:0;padding:0;background:#efedf5;${font}">
<div style="display:none;max-height:0;overflow:hidden">${esc(d.title)}${d.dueLabel ? ` vence em ${d.dueLabel}` : ""}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efedf5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden">
  ${d.isTest ? `<tr><td style="background:#fde68a;color:#78350f;padding:10px 24px;font-size:13px;${font}">E-mail de teste — os clientes não receberam esta mensagem.</td></tr>` : ""}
  <tr><td style="padding:0"><img src="${esc(d.imageUrl)}" width="600" alt="${esc(d.title)}" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
  <tr><td style="padding:28px 32px 8px;color:#171329;${font}">
    <p style="margin:0;color:#7137C8;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">${esc(kindLabel(d))}</p>
    <h1 style="margin:6px 0 0;font-size:24px;line-height:1.25;font-weight:600">${esc(d.title)}</h1>
    ${d.dueLabel ? `<p style="margin:12px 0 0"><span style="display:inline-block;background:#171329;color:#fff;border-radius:10px;padding:8px 14px;font-size:18px;font-weight:700">${esc(d.dueLabel)}</span></p>` : ""}
  </td></tr>
  <tr><td style="padding:20px 32px 8px;color:#171329;font-size:16px;line-height:1.6;${font}">
    <p style="margin:0 0 14px">${first ? `Olá, ${first}!` : "Olá!"}</p>
    ${paragraphs}
  </td></tr>
  <tr><td style="padding:8px 32px 32px;${font}">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#7137C8">
      <a href="${esc(d.siteUrl)}" style="display:inline-block;padding:13px 26px;color:#fff;font-size:15px;font-weight:600;text-decoration:none;border-radius:999px;${font}">Ver calendários fiscais</a>
    </td></tr></table>
    <p style="margin:24px 0 0;color:#171329;font-size:16px;font-weight:600">${esc(d.signature || "Equipe Bravio.")}</p>
  </td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr>
  <td style="padding:18px 24px;color:#6b6880;font-size:12px;line-height:1.5;text-align:center;${font}">
    ${esc(d.footerNote || "Você recebe este e-mail por ser cliente Bravio.")}${
      d.unsubscribeUrl ? ` <a href="${esc(d.unsubscribeUrl)}" style="color:#6b6880">Não quero mais receber estes e-mails</a>.` : ""
    }
  </td></tr></table>
</td></tr></table>
</body></html>`;
}
