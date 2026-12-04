import "server-only";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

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

/**
 * Gera a versão JPG comprimida do calendário: até 2400 px de largura, qualidade 82.
 * Transparências viram o preto da marca. Um PNG de ~6 MB costuma ficar com ~300 KB.
 */
export async function compressImage(bytes: Uint8Array) {
  return new Uint8Array(
    await sharp(bytes)
      .rotate()
      .resize({ width: 2400, withoutEnlargement: true })
      .flatten({ background: "#0b0b0d" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer(),
  );
}

/** PDF de uma página a partir do JPG já comprimido (fica leve para download e anexo). */
export async function jpegToPdf(jpeg: Uint8Array, title: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor("Bravio");
  const img = await pdf.embedJpg(jpeg);
  const width = 842; // largura de um A4 deitado, em pontos
  const height = (img.height / img.width) * width;
  pdf.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
  return pdf.save();
}
