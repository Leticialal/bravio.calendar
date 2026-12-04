import "server-only";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export type FileKind = { mime: "application/pdf" | "image/png" | "image/jpeg"; ext: "pdf" | "png" | "jpg" };

/** Identifica o tipo REAL do arquivo pelos primeiros bytes (não confia na extensão). */
export function sniff(bytes: Uint8Array): FileKind | null {
  const b = bytes;
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { mime: "application/pdf", ext: "pdf" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  return null;
}

export function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Converte a imagem do calendário num PDF de uma página do mesmo tamanho, para o botão "Baixar PDF". */
export async function imageToPdf(bytes: Uint8Array, kind: FileKind, title: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor("Bravio");
  const img = kind.mime === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  // Página na proporção da imagem, com largura de um A4 deitado (842 pt).
  const width = 842;
  const height = (img.height / img.width) * width;
  const page = pdf.addPage([width, height]);
  page.drawImage(img, { x: 0, y: 0, width, height });
  return pdf.save();
}
