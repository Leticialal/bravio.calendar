/**
 * Regras de clientes compartilhadas entre o painel (navegador) e o servidor.
 * Sem dependências de servidor: roda nos dois lados.
 */

export const REGIME_SLUGS = ["simples-nacional", "lucro-real-presumido", "mei"] as const;
export type RegimeSlug = (typeof REGIME_SLUGS)[number];

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Interpreta o regime escrito na planilha. Aceita variações:
 * "Simples", "Simples Nacional", "SN", "Lucro Real", "Lucro Presumido", "Lucro Real e Presumido", "LP", "LR",
 * "MEI", "SIMEI", "Microempreendedor Individual"...
 * Vários regimes na mesma célula também funcionam, separados por vírgula, ";" ou "/" ("Simples, Lucro Presumido").
 * Um trecho que fala em MEI conta só como MEI (mesmo que diga "MEI - Simples").
 */
export function parseRegimes(value: string): RegimeSlug[] {
  const v = strip(value);
  if (!v) return [];
  const out = new Set<RegimeSlug>();
  for (const part of v.split(/[,;/|]+/)) {
    const tokens = part.split(/[^a-z]+/).filter(Boolean);
    if (tokens.includes("mei") || tokens.includes("simei") || part.includes("microempreendedor")) out.add("mei");
    else {
      if (part.includes("simples") || tokens.includes("sn")) out.add("simples-nacional");
      if (/lucro|presumido|\breal\b/.test(part) || tokens.includes("lp") || tokens.includes("lr")) out.add("lucro-real-presumido");
    }
  }
  return [...out];
}

/** Normaliza o WhatsApp para só dígitos com DDI 55. Retorna null se vazio, "invalid" se não reconhecer. */
export function normalizeWhatsapp(value: string): string | null | "invalid" {
  const digits = value.replace(/\D/g, "");
  if (!value.trim()) return null;
  if (!digits) return "invalid";
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return "invalid";
}

/** 5511988887777 → (11) 98888-7777 */
export function formatWhatsapp(digits: string | null) {
  if (!digits) return "";
  const local = digits.startsWith("55") ? digits.slice(2) : digits;
  const ddd = local.slice(0, 2);
  const num = local.slice(2);
  return num.length === 9 ? `(${ddd}) ${num.slice(0, 5)}-${num.slice(5)}` : `(${ddd}) ${num.slice(0, 4)}-${num.slice(4)}`;
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type ImportRow = {
  line: number;
  name: string;
  company: string;
  email: string;
  whatsapp: string | null;
  regimes: RegimeSlug[];
  errors: string[];
  warnings: string[];
};

const HEADER_ALIASES: Record<keyof Pick<ImportRow, "name" | "company" | "email" | "whatsapp"> | "regime", string[]> = {
  name: ["nome", "nome do cliente", "cliente", "contato", "nome do contato", "responsavel"],
  company: ["empresa", "nome da empresa", "razao social", "nome fantasia"],
  email: ["email", "e-mail", "e mail", "correio eletronico"],
  whatsapp: ["whatsapp", "whats", "zap", "telefone", "celular", "fone"],
  regime: ["regime", "regime tributario", "tipo de regime", "tributacao"],
};

/** Lê um CSV (vírgula ou ponto e vírgula, com aspas) e devolve as linhas. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export type ParsedImport = { rows: ImportRow[]; missingColumns: string[]; columns: string[] };

/** Converte o CSV em linhas validadas, prontas para prévia. */
export function readImport(text: string): ParsedImport {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], missingColumns: ["nome", "email", "regime"], columns: [] };

  const header = table[0].map((h) => strip(h).replace(/[_]/g, " "));
  const idx = (key: keyof typeof HEADER_ALIASES) => header.findIndex((h) => HEADER_ALIASES[key].includes(h));
  const col = { name: idx("name"), company: idx("company"), email: idx("email"), whatsapp: idx("whatsapp"), regime: idx("regime") };
  const missingColumns = (["name", "email", "regime"] as const)
    .filter((k) => col[k] < 0)
    .map((k) => ({ name: "nome", email: "email", regime: "regime" })[k]);
  if (missingColumns.length) return { rows: [], missingColumns, columns: table[0] };

  const seen = new Map<string, number>();
  const rows = table.slice(1).map((cells, i): ImportRow => {
    const get = (c: number) => (c >= 0 ? (cells[c] ?? "").trim() : "");
    const line = i + 2;
    const email = get(col.email).toLowerCase();
    const rawRegime = get(col.regime);
    const rawWhats = get(col.whatsapp);
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = get(col.name);
    if (!name) errors.push("Nome vazio");
    if (!email) errors.push("E-mail vazio");
    else if (!EMAIL_RE.test(email)) errors.push("E-mail inválido");
    else if (seen.has(email)) errors.push(`E-mail repetido (linha ${seen.get(email)})`);
    else seen.set(email, line);

    const regimes = parseRegimes(rawRegime);
    if (!rawRegime) errors.push("Regime vazio");
    else if (regimes.length === 0) errors.push(`Regime não reconhecido: "${rawRegime}"`);

    const whats = normalizeWhatsapp(rawWhats);
    if (whats === "invalid") warnings.push(`WhatsApp ignorado: "${rawWhats}"`);

    return {
      line,
      name,
      company: get(col.company),
      email,
      whatsapp: whats === "invalid" ? null : whats,
      regimes,
      errors,
      warnings,
    };
  });
  return { rows, missingColumns: [], columns: table[0] };
}

/** Planilha modelo (ponto e vírgula + BOM: abre direto no Excel em português). */
export const TEMPLATE_CSV =
  "﻿nome;empresa;email;whatsapp;regime\r\n" +
  "Maria Souza;Padaria Sol Ltda;maria@padariasol.com.br;(11) 98888-7777;Simples Nacional\r\n" +
  "João Lima;Lima Engenharia;joao@limaeng.com.br;(21) 3333-4444;Lucro Presumido\r\n";
