/**
 * Interpreta um texto com vencimentos (colado pela equipe ou lido do arquivo por OCR)
 * e devolve a lista de datas + obrigações. Nada é inventado: só entra o que tem data
 * explícita no texto e, ainda assim, a equipe revisa antes de salvar.
 *
 * Formatos aceitos por linha (exemplos):
 *   09/12 ICMS ST ENTRADA        09/12/2026 - INSS e FGTS      Dia 21: Simples Nacional
 *   ICMS Fronteira – 15/12       15.12 DCTFWeb                 18/12 INSS e FGTS; 21/12 Simples
 */

export type FoundObligation = { dueDate: string; name: string };
export type ParseResult = {
  found: FoundObligation[];
  /** Linhas com data de outro mês/ano (não entram, mas avisamos). */
  otherPeriod: { text: string; date: string }[];
};

/** Nomes comuns de obrigações — corrigem palavras grudadas pelo OCR ("INSSEFGTS" → "INSS E FGTS"). */
export const COMMON_OBLIGATIONS = [
  "ICMS ST ENTRADA",
  "ICMS ST",
  "ICMS FRONTEIRA",
  "ICMS",
  "ICMS DIFAL",
  "INSS E FGTS",
  "INSS",
  "FGTS",
  "FGTS DIGITAL",
  "SIMPLES NACIONAL",
  "DAS",
  "PARCELAMENTOS FEDERAIS",
  "PARCELAMENTOS",
  "DCTFWEB",
  "DCTF",
  "EFD REINF",
  "EFD CONTRIBUIÇÕES",
  "EFD ICMS IPI",
  "ESOCIAL",
  "IRRF",
  "IRPJ",
  "IRPJ E CSLL",
  "CSLL",
  "PIS E COFINS",
  "PIS",
  "COFINS",
  "IPI",
  "ISS",
  "ISSQN",
  "DEFIS",
  "DESTDA",
  "DIRF",
  "DMED",
  "DIMOB",
  "SPED FISCAL",
  "SPED CONTÁBIL",
  "ECD",
  "ECF",
  "GIA",
  "DAE",
  "PGDAS-D",
  "FOLHA DE PAGAMENTO",
  "PRÓ-LABORE",
  "13º SALÁRIO",
  "13º SALÁRIO 1ª PARCELA",
  "13º SALÁRIO 2ª PARCELA",
];

const pad = (n: number) => String(n).padStart(2, "0");
const squash = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9º]/g, "");

const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Data: 09/12, 9/12/2026, 09-12, 09.12, com troca comum do OCR (O→0, l/I→1)
const D = "[0-9OoIl|]";
// Barra aceita espaços ("09 / 12"); ponto e hífen só colados ("09.12", "09-12"), para "Dia 9 - ICMS" não virar data.
const DATE_RE = new RegExp(`(?<![0-9A-Za-z])(${D}{1,2})(?:\\s?\\/\\s?|[.\\-])(${D}{1,2})(?:(?:\\s?\\/\\s?|[.\\-])((?:20)?\\d{2}))?(?![0-9A-Za-z])`, "g");
const DIA_RE = /\bdia\s+(\d{1,2})\b/gi;

const ocrDigits = (s: string) => s.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");

/** Corta o nome onde começa a grade do calendário lida junto ("ICMS ST 14 15 16 17"). */
function cutGridNoise(s: string) {
  const tokens = s.split(/\s+/);
  const isNum = (t: string) => /^\d{1,3}[)]?$/.test(t);
  const at = tokens.findIndex((t, i) => isNum(t) && tokens.slice(i + 1).some(isNum));
  const kept = at >= 0 ? tokens.slice(0, at) : tokens;
  while (kept.length > 1 && /^([a-z]{1,2}|[^A-Za-zÀ-ÿ0-9]+)[)]?$/.test(kept[kept.length - 1])) kept.pop();
  return kept.join(" ");
}

function cleanName(raw: string, known: string[]) {
  const name = cutGridNoise(raw)
    .replace(/[|]/g, " ")
    .replace(/^[\s\-–—:;,.º°*•·>)]+/, "")
    .replace(/[\s\-–—:;,.*•·(]+$/, "")
    // Números soltos no fim costumam ser a grade do calendário lida junto pelo OCR
    .replace(/(\s+\d{1,3}[)]?)+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!name) return "";
  const sq = squash(name);
  const match = known.find((k) => squash(k) === sq);
  return match ?? name;
}

const isContinuation = (line: string) => {
  const t = line.trim();
  return (
    t.length > 1 &&
    t.length <= 40 &&
    /^[A-ZÀ-Ý&/ºª\- ]+$/.test(t) &&
    !MONTHS.includes(t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(" ")[0])
  );
};

export function parseObligationsText(text: string, year: number, month: number, extraKnown: string[] = []): ParseResult {
  const known = [...new Set([...extraKnown.map((k) => k.trim().toUpperCase()), ...COMMON_OBLIGATIONS])];
  const found: FoundObligation[] = [];
  const otherPeriod: ParseResult["otherPeriod"] = [];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const lines = text
    .split(/\r?\n|;/)
    .map((l) => l.replace(/\t/g, " ").trim())
    .filter(Boolean);

  let lastAdded = null as FoundObligation | null;

  for (const line of lines) {
    type Hit = { index: number; end: number; day: number; mon: number; yr: number | null; raw: string };
    const hits: Hit[] = [];
    for (const m of line.matchAll(DATE_RE)) {
      // Cada parte precisa ter ao menos um dígito de verdade (evita "I-I" virar data)
      if (!/\d/.test(m[1]) || !/\d/.test(m[2])) continue;
      const day = Number(ocrDigits(m[1]));
      const mon = Number(ocrDigits(m[2]));
      if (day < 1 || day > 31 || mon < 1 || mon > 12) continue;
      const yr = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : null;
      hits.push({ index: m.index!, end: m.index! + m[0].length, day, mon, yr, raw: m[0] });
    }
    if (hits.length === 0) {
      for (const m of line.matchAll(DIA_RE)) {
        hits.push({ index: m.index!, end: m.index! + m[0].length, day: Number(m[1]), mon: month, yr: null, raw: m[0] });
      }
    }

    if (hits.length === 0) {
      // Linha sem data: pode ser a continuação do nome anterior ("PARCELAMENTOS" / "FEDERAIS")
      if (lastAdded && isContinuation(line)) {
        lastAdded.name = cleanName(`${lastAdded.name} ${line}`, known);
      }
      lastAdded = null;
      continue;
    }

    const dateFirst = line.slice(0, hits[0].index).replace(/[\s\-–—:•·*>]/g, "").length === 0;
    lastAdded = null;
    hits.forEach((h, i) => {
      const rawName = dateFirst
        ? line.slice(h.end, hits[i + 1]?.index ?? line.length)
        : line.slice(i === 0 ? 0 : hits[i - 1].end, h.index);
      const name = cleanName(rawName, known);
      if (!name || !/[A-Za-zÀ-ÿ]/.test(name)) return;
      const iso = `${h.yr ?? year}-${pad(h.mon)}-${pad(h.day)}`;
      if (h.mon !== month || (h.yr !== null && h.yr !== year) || h.day > lastDay) {
        otherPeriod.push({ text: line, date: `${pad(h.day)}/${pad(h.mon)}${h.yr ? `/${h.yr}` : ""}` });
        return;
      }
      if (found.some((f) => f.dueDate === iso && squash(f.name) === squash(name))) return;
      const item = { dueDate: iso, name };
      found.push(item);
      lastAdded = item;
    });
  }

  found.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { found, otherPeriod };
}
