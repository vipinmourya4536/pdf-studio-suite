import type { PDFDocumentProxy } from 'pdfjs-dist';
import { stripPdfExtension } from './format';

export type PdfJsModule = typeof import('pdfjs-dist');

export class PdfPasswordError extends Error {
  readonly code: 'required' | 'incorrect';

  constructor(code: 'required' | 'incorrect', message?: string) {
    super(
      message ??
        (code === 'incorrect'
          ? 'Incorrect PDF password. Please try again.'
          : 'This PDF is password-protected.')
    );
    this.name = 'PdfPasswordError';
    this.code = code;
  }
}

let cachedPdfJs: PdfJsModule | null = null;

export async function getPdfJs(): Promise<PdfJsModule> {
  if (typeof window === 'undefined') {
    throw new Error('pdfjs-dist can only be loaded in the browser.');
  }
  if (!cachedPdfJs) {
    const mod = await import('pdfjs-dist');
    mod.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    cachedPdfJs = mod;
  }
  return cachedPdfJs;
}

export async function loadPdfJsDocument(
  bytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs();
  try {
    // Always pass bytes.slice() so the Web Worker transfer never detaches caller's buffer.
    const loadingTask = pdfjs.getDocument({
      data: bytes.slice(),
      password,
    });
    return await loadingTask.promise;
  } catch (err: unknown) {
    const maybeErr = err as { name?: string; code?: number; message?: string };
    if (
      maybeErr?.name === 'PasswordException' ||
      (maybeErr?.message && maybeErr.message.toLowerCase().includes('password'))
    ) {
      const code = maybeErr.code === 2 ? 'incorrect' : 'required';
      throw new PdfPasswordError(code);
    }
    throw err;
  }
}

export interface RenderPageOptions {
  scale?: number;
  extraRotation?: number;
  maxWidth?: number;
  whiteBackground?: boolean;
}

export async function renderPdfPageToCanvas(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  options: RenderPageOptions = {}
): Promise<{ cssWidth: number; cssHeight: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const rotation = (((page.rotate || 0) + (options.extraRotation ?? 0)) % 360 + 360) % 360;

  let scale = options.scale ?? 1.0;
  if (options.maxWidth) {
    const baseVp = page.getViewport({ scale: 1.0, rotation });
    scale = (options.maxWidth / baseVp.width) * (options.scale ?? 1.0);
  }

  const viewport = page.getViewport({ scale, rotation });
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  const cssWidth = Math.max(1, Math.floor(viewport.width));
  const cssHeight = Math.max(1, Math.floor(viewport.height));

  canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
  canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { cssWidth, cssHeight };
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (options.whiteBackground) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  } else {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  }

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return { cssWidth, cssHeight };
}

export async function generatePdfThumbnail(
  bytes: Uint8Array,
  password?: string
): Promise<string | undefined> {
  if (typeof window === 'undefined') return undefined;
  let pdfDoc: PDFDocumentProxy | null = null;
  try {
    pdfDoc = await loadPdfJsDocument(bytes, password);
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1.0 });
    const targetWidth = 220;
    const scale = targetWidth / Math.max(1, baseVp.width);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  } finally {
    if (pdfDoc) {
      await pdfDoc.destroy().catch(() => undefined);
    }
  }
}

export interface PdfSearchHit {
  pageNumber: number;
  matchCount: number;
  snippet: string;
}

export async function searchPdfText(
  pdfDoc: PDFDocumentProxy,
  rawQuery: string
): Promise<PdfSearchHit[]> {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const hits: PdfSearchHit[] = [];

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const lower = text.toLowerCase();
    const idx = lower.indexOf(query);
    if (idx === -1) continue;

    let count = 0;
    let searchPos = idx;
    while (searchPos !== -1) {
      count++;
      searchPos = lower.indexOf(query, searchPos + query.length);
    }

    const start = Math.max(0, idx - 36);
    const end = Math.min(text.length, idx + query.length + 54);
    const snippet =
      (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
    hits.push({ pageNumber: i, matchCount: count, snippet });
  }

  return hits;
}

export async function extractFullTextFromPdf(pdfDoc: PDFDocumentProxy): Promise<string[]> {
  const pagesText: string[] = [];
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str && !currentLine.endsWith(' ') ? ' ' : '') + item.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pagesText.push(lines.join('\n'));
  }
  return pagesText;
}

export interface ExtractedImageItem {
  id: string;
  pageNum: number;
  width: number;
  height: number;
  dataUrl: string;
  filename: string;
}

interface PdfJsImageLike {
  width?: number;
  height?: number;
  bitmap?: ImageBitmap;
  data?: Uint8ClampedArray | Uint8Array;
}

interface PdfJsObjStore {
  has: (name: string) => boolean;
  get: (name: string, cb?: (obj: PdfJsImageLike | null) => void) => PdfJsImageLike | null;
}

function resolvePdfJsObj(store: PdfJsObjStore, name: string): Promise<PdfJsImageLike | null> {
  return new Promise((resolve) => {
    try {
      if (store.has(name)) {
        resolve(store.get(name));
        return;
      }
      store.get(name, (obj) => resolve(obj ?? null));
    } catch {
      resolve(null);
    }
    window.setTimeout(() => resolve(null), 650);
  });
}

function pdfImageObjToDataUrl(imgObj: PdfJsImageLike | null): string | null {
  if (!imgObj || !imgObj.width || !imgObj.height) return null;
  const w = imgObj.width;
  const h = imgObj.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (imgObj.bitmap) {
    ctx.drawImage(imgObj.bitmap, 0, 0);
    return canvas.toDataURL('image/png');
  }

  if (imgObj.data) {
    const imageData = ctx.createImageData(w, h);
    const src = imgObj.data;
    const dst = imageData.data;

    if (src.length === w * h * 4) {
      dst.set(src);
    } else if (src.length === w * h * 3) {
      for (let s = 0, d = 0; s < src.length; s += 3, d += 4) {
        dst[d] = src[s];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s + 2];
        dst[d + 3] = 255;
      }
    } else if (src.length === w * h) {
      for (let s = 0, d = 0; s < src.length; s++, d += 4) {
        const v = src[s];
        dst[d] = v;
        dst[d + 1] = v;
        dst[d + 2] = v;
        dst[d + 3] = 255;
      }
    } else {
      return null;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  }

  return null;
}

export async function extractEmbeddedImagesFromPdf(
  pdfDoc: PDFDocumentProxy,
  docName: string
): Promise<ExtractedImageItem[]> {
  const pdfjs = await getPdfJs();
  const OPS = pdfjs.OPS as Record<string, number>;
  const baseName = stripPdfExtension(docName);
  const extracted: ExtractedImageItem[] = [];
  const seenKeys = new Set<string>();

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const opList = await page.getOperatorList();

    for (let idx = 0; idx < opList.fnArray.length; idx++) {
      const fn = opList.fnArray[idx];
      const args = opList.argsArray[idx] as unknown[];

      const isXObj =
        fn === OPS.paintImageXObject ||
        (OPS.paintJpegXObject !== undefined && fn === OPS.paintJpegXObject) ||
        fn === OPS.paintImageMaskXObject;

      if (isXObj && typeof args[0] === 'string') {
        const objId = args[0];
        const uniqueKey = `${pageNum}_${objId}`;
        if (seenKeys.has(uniqueKey)) continue;
        seenKeys.add(uniqueKey);

        let imgObj = await resolvePdfJsObj(page.objs as unknown as PdfJsObjStore, objId);
        if (!imgObj) {
          imgObj = await resolvePdfJsObj(page.commonObjs as unknown as PdfJsObjStore, objId);
        }

        const dataUrl = pdfImageObjToDataUrl(imgObj);
        if (dataUrl && imgObj?.width && imgObj?.height) {
          extracted.push({
            id: `${pageNum}_${objId}_${extracted.length}`,
            pageNum,
            width: imgObj.width,
            height: imgObj.height,
            dataUrl,
            filename: `${baseName}_p${pageNum}_img${extracted.length + 1}.png`,
          });
        }
      } else if (fn === OPS.paintInlineImageXObject && args[0] && typeof args[0] === 'object') {
        const inlineObj = args[0] as PdfJsImageLike;
        const dataUrl = pdfImageObjToDataUrl(inlineObj);
        if (dataUrl && inlineObj.width && inlineObj.height) {
          extracted.push({
            id: `${pageNum}_inline_${extracted.length}`,
            pageNum,
            width: inlineObj.width,
            height: inlineObj.height,
            dataUrl,
            filename: `${baseName}_p${pageNum}_inline${extracted.length + 1}.png`,
          });
        }
      }
    }
  }

  return extracted;
}
