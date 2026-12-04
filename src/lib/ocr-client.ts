"use client";

/**
 * Leitura do texto de um calendário (imagem ou PDF) direto no navegador, sem custo.
 * - PDF com texto: lê o texto do próprio PDF (exato).
 * - Imagem ou PDF só com imagem: OCR em português (Tesseract), com a imagem tratada
 *   (tons de cinza, cores invertidas se o fundo for escuro, contraste) para ler melhor texto branco em fundo roxo.
 * As bibliotecas só são baixadas quando a equipe usa o recurso.
 */

export type Progress = (label: string, pct?: number) => void;

const TARGET_WIDTH = 2400;

async function loadImage(src: Blob): Promise<ImageBitmap> {
  return createImageBitmap(src);
}

/** Desenha a imagem num canvas tratado para OCR. */
function prepare(source: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(2.5, TARGET_WIDTH / w);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;

  // Tons de cinza + média de brilho
  let sum = 0;
  const gray = new Uint8ClampedArray(px.length / 4);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    gray[j] = g;
    sum += g;
  }
  const invert = sum / gray.length < 128; // fundo escuro → inverte (texto fica preto no branco)

  // Estica o contraste usando os percentis 2% e 98%
  const hist = new Uint32Array(256);
  for (const g of gray) hist[invert ? 255 - g : g]++;
  const pick = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= gray.length * p) return v;
    return 255;
  };
  const lo = pick(0.02);
  const hi = Math.max(lo + 1, pick(0.98));
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = invert ? 255 - gray[j] : gray[j];
    const v = Math.max(0, Math.min(255, ((g - lo) * 255) / (hi - lo)));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function ocr(canvases: HTMLCanvasElement[], progress: Progress) {
  progress("Preparando a leitura (na primeira vez pode levar alguns segundos)…");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") progress("Lendo o texto da imagem…", Math.round(m.progress * 100));
    },
  });
  try {
    let text = "";
    for (const c of canvases) text += (await worker.recognize(c)).data.text + "\n";
    return text;
  } finally {
    await worker.terminate();
  }
}

async function readPdf(blob: Blob, progress: Progress) {
  progress("Abrindo o PDF…");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, 3);

  // 1. Texto embutido no PDF, agrupado em linhas pela posição vertical
  let text = "";
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 3) * 3;
      const x = item.transform[4];
      rows.set(y, [...(rows.get(y) ?? []), { x, s: item.str }]);
    }
    text += [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, items]) => items.sort((a, b) => a.x - b.x).map((i) => i.s).join(" "))
      .join("\n");
    text += "\n";
  }
  if (/\d{1,2}\s?\/\s?\d{1,2}/.test(text)) return text;

  // 2. PDF só com imagem → renderiza e faz OCR
  const canvases: HTMLCanvasElement[] = [];
  for (let p = 1; p <= pages; p++) {
    progress(`Preparando a página ${p}…`);
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const scale = TARGET_WIDTH / viewport.width;
    const vp = page.getViewport({ scale });
    const raw = document.createElement("canvas");
    raw.width = Math.round(vp.width);
    raw.height = Math.round(vp.height);
    await page.render({ canvas: raw, canvasContext: raw.getContext("2d")!, viewport: vp }).promise;
    canvases.push(prepare(raw, raw.width, raw.height));
  }
  return ocr(canvases, progress);
}

/** Lê o texto de um arquivo (File) ou de um endereço (arquivo atual guardado no sistema). */
export async function readCalendarText(source: File | string, progress: Progress): Promise<string> {
  let blob: Blob;
  if (typeof source === "string") {
    progress("Baixando o arquivo atual…");
    const res = await fetch(source);
    if (!res.ok) throw new Error("Não foi possível abrir o arquivo atual.");
    blob = await res.blob();
  } else blob = source;

  const isPdf = blob.type === "application/pdf" || (source instanceof File && /\.pdf$/i.test(source.name));
  if (isPdf) return readPdf(blob, progress);

  progress("Preparando a imagem…");
  const bmp = await loadImage(blob);
  const canvas = prepare(bmp, bmp.width, bmp.height);
  bmp.close();
  return ocr([canvas], progress);
}
