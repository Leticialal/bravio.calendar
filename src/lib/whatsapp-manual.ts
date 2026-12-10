/** Links "Abrir no WhatsApp" (envio manual, pelo WhatsApp de quem clica). Sem dependências de servidor. */

export function waLink(phoneDigits: string, text: string) {
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`;
}

const first = (name: string | null) => (name ? name.trim().split(/\s+/)[0] : null);

export function noticeWhatsAppText(p: { name: string | null; title: string; due: string | null; message: string; url: string; signature: string }) {
  const hi = first(p.name) ? `Olá, ${first(p.name)}!` : "Olá!";
  return [
    `${hi} Atenção: *${p.title}*${p.due ? ` vence em *${p.due}*` : ""}.`,
    "",
    p.message.trim(),
    "",
    p.url,
    "",
    p.signature,
  ].join("\n");
}

export function calendarWhatsAppText(p: { name: string | null; month: string; year: number; regime: string; url: string; signature: string }) {
  const hi = first(p.name) ? `Olá, ${first(p.name)}!` : "Olá!";
  return [
    `${hi} O calendário fiscal de *${p.month} de ${p.year}* (${p.regime}) já está disponível.`,
    "",
    "Acesse e fique atento aos prazos:",
    p.url,
    "",
    p.signature,
  ].join("\n");
}
