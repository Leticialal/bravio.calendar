/**
 * Modelo do e-mail do calendário fiscal (HTML em tabelas, compatível com Gmail, Outlook e celular).
 * Texto conforme o briefing da Bravio.
 */

export type CalendarEmailData = {
  name: string | null;
  monthLabel: string; // "Dezembro"
  year: number;
  regimeName: string;
  viewUrl: string;
  imageUrl: string | null;
  logoUrl: string;
  unsubscribeUrl: string | null;
  isTest?: boolean;
  closing?: string;
  signature?: string;
  footerNote?: string;
  companySite?: string | null;
};

const CLOSING = "Conte com a Bravio para simplificar sua rotina.";
const SIGNATURE = "Equipe Bravio.";
const FOOTER = "Você recebe este e-mail por ser cliente Bravio.";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function calendarEmailSubject(d: Pick<CalendarEmailData, "monthLabel" | "year" | "isTest">) {
  return `${d.isTest ? "[TESTE] " : ""}Calendário Fiscal | ${d.monthLabel} de ${d.year} — Bravio`;
}

export function calendarEmailText(d: CalendarEmailData) {
  const first = d.name ? d.name.split(" ")[0] : null;
  return [
    first ? `Olá, ${first}!` : "Olá!",
    "",
    `Preparamos o calendário fiscal de ${d.monthLabel} de ${d.year} (${d.regimeName}) para ajudar você a acompanhar as principais datas de vencimento das obrigações tributárias da sua empresa.`,
    "",
    "Acesse o calendário completo e fique atento aos prazos!",
    d.viewUrl,
    "",
    d.closing || CLOSING,
    d.signature || SIGNATURE,
    ...(d.unsubscribeUrl ? ["", `Não quer mais receber estes e-mails? ${d.unsubscribeUrl}`] : []),
  ].join("\n");
}

export function calendarEmailHtml(d: CalendarEmailData) {
  const first = d.name ? esc(d.name.split(" ")[0]) : null;
  const month = esc(d.monthLabel);
  const regime = esc(d.regimeName);
  const view = esc(d.viewUrl);
  const font = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Calendário Fiscal ${month} de ${d.year}</title>
</head>
<body style="margin:0;padding:0;background:#efedf5;${font}">
<div style="display:none;max-height:0;overflow:hidden">As datas de vencimento de ${month} de ${d.year} já estão disponíveis.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efedf5">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden">
    ${d.isTest ? `<tr><td style="background:#fde68a;color:#78350f;padding:10px 24px;font-size:13px;${font}">E-mail de teste — os clientes não receberam esta mensagem.</td></tr>` : ""}
    <tr><td style="background:#171329;background-image:linear-gradient(35deg,#0d0b0c 0%,#171329 40%,#35235F 100%);padding:32px 32px 28px">
      <img src="${esc(d.logoUrl)}" width="132" alt="Bravio" style="display:block;border:0;width:132px;height:auto">
      <p style="margin:28px 0 0;color:#B98AEF;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;${font}">${month} ${d.year}</p>
      <h1 style="margin:6px 0 0;color:#ffffff;font-size:28px;line-height:1.2;font-weight:600;${font}">Calendário Fiscal</h1>
      <p style="margin:6px 0 0;color:#cfcbe0;font-size:15px;${font}">${regime}</p>
    </td></tr>
    <tr><td style="padding:32px;color:#171329;font-size:16px;line-height:1.6;${font}">
      <p style="margin:0 0 16px">${first ? `Olá, ${first}!` : "Olá!"}</p>
      <p style="margin:0 0 16px">Preparamos o calendário fiscal de <strong>${month} de ${d.year}</strong> para ajudar você a acompanhar as principais datas de vencimento das obrigações tributárias da sua empresa.</p>
      <p style="margin:0 0 28px">Acesse o calendário completo e fique atento aos prazos!</p>
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#7137C8">
        <a href="${view}" style="display:inline-block;padding:15px 30px;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none;border-radius:999px;${font}">Visualizar calendário</a>
      </td></tr></table>
    </td></tr>
    ${
      d.imageUrl
        ? `<tr><td style="padding:0 24px 8px"><a href="${view}"><img src="${esc(d.imageUrl)}" width="552" alt="Calendário fiscal de ${month} de ${d.year} — ${regime}" style="display:block;width:100%;max-width:552px;height:auto;border:0;border-radius:16px"></a></td></tr>`
        : ""
    }
    <tr><td style="padding:24px 32px 32px;color:#171329;font-size:16px;line-height:1.6;${font}">
      <p style="margin:0">${esc(d.closing || CLOSING)}</p>
      <p style="margin:4px 0 0;font-weight:600">${esc(d.signature || SIGNATURE)}</p>
    </td></tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
    <tr><td style="padding:18px 24px;color:#6b6880;font-size:12px;line-height:1.5;text-align:center;${font}">
      ${esc(d.footerNote || FOOTER)}${
        d.companySite ? ` <a href="${esc(d.companySite)}" style="color:#6b6880">${esc(d.companySite.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>.` : ""
      }${
        d.unsubscribeUrl ? ` <a href="${esc(d.unsubscribeUrl)}" style="color:#6b6880">Não quero mais receber estes e-mails</a>.` : ""
      }
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
