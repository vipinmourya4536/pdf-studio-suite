import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import type { AnnotationsMap, PageSortEntry, WatermarkAnchor } from './types';
import { loadPdfJsDocument } from './pdfjs';
import { embedUnicodeFont, sanitizeTextForFont } from './unicode-fonts';

export class EncryptedPdfModificationError extends Error {
  constructor(
    message = 'This PDF is encrypted with restrictions and cannot be modified directly without decrypting it first.'
  ) {
    super(message);
    this.name = 'EncryptedPdfModificationError';
  }
}

export async function loadModifiablePdf(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    const doc = await PDFDocument.load(bytes);
    return doc;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('encrypted') || msg.includes('password')) {
      throw new EncryptedPdfModificationError();
    }
    throw err;
  }
}

export async function inspectPdfPageCount(bytes: Uint8Array): Promise<{
  pageCount: number;
  isEncrypted: boolean;
}> {
  try {
    const doc = await PDFDocument.load(bytes);
    return { pageCount: doc.getPageCount(), isEncrypted: false };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('encrypted') || msg.includes('password')) {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      return { pageCount: doc.getPageCount(), isEncrypted: true };
    }
    throw err;
  }
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.08, 0.08, 0.09];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0.08,
    Number.isFinite(g) ? g : 0.08,
    Number.isFinite(b) ? b : 0.09,
  ];
}

/**
 * Burn every annotation type into the PDF via an embedded Unicode font so
 * text notes with ₹, smart quotes, diacritics, or emoji never crash.
 */
export async function burnAnnotationsIntoPdf(
  bytes: Uint8Array,
  annotations: AnnotationsMap
): Promise<Uint8Array> {
  const pdfDoc = await loadModifiablePdf(bytes);
  const fontBold = await embedUnicodeFont(pdfDoc, 'bold');
  const pdfPages = pdfDoc.getPages();

  for (const [pageIdxStr, items] of Object.entries(annotations)) {
    const pageIdx = parseInt(pageIdxStr, 10);
    const page = pdfPages[pageIdx];
    if (!page || !items || items.length === 0) continue;
    const { width, height } = page.getSize();

    for (const item of items) {
      const [r, g, b] = hexToRgbTuple(item.color || '#141416');

      if ((item.type === 'pen' || item.type === 'highlighter') && item.points.length > 0) {
        const thickness = item.type === 'highlighter' ? 14 : 2.2;
        const opacity = item.type === 'highlighter' ? 0.35 : 0.95;

        if (item.points.length === 1) {
          const pt = item.points[0];
          page.drawCircle({
            x: pt.x * width,
            y: height - pt.y * height,
            size: thickness / 2,
            color: rgb(r, g, b),
            opacity,
          });
        } else {
          for (let i = 1; i < item.points.length; i++) {
            const p1 = item.points[i - 1];
            const p2 = item.points[i];
            page.drawLine({
              start: { x: p1.x * width, y: height - p1.y * height },
              end: { x: p2.x * width, y: height - p2.y * height },
              thickness,
              color: rgb(r, g, b),
              opacity,
            });
          }
        }
      } else if (item.type === 'text' && item.text) {
        const safeText = sanitizeTextForFont(fontBold, item.text);
        page.drawText(safeText, {
          x: item.x * width,
          y: height - item.y * height - (item.fontSize ?? 14) * 0.8,
          size: item.fontSize ?? 14,
          font: fontBold,
          color: rgb(r, g, b),
        });
      } else if (item.type === 'signature' && item.points.length > 0) {
        // Hand-drawn signature stroke flattened as polyline segments
        const opacity = 0.98;
        const thickness = item.strokeWidth ?? 2.6;
        for (let i = 1; i < item.points.length; i++) {
          const p1 = item.points[i - 1];
          const p2 = item.points[i];
          page.drawLine({
            start: { x: p1.x * width, y: height - p1.y * height },
            end: { x: p2.x * width, y: height - p2.y * height },
            thickness,
            color: rgb(r, g, b),
            opacity,
          });
        }
        if (item.points.length === 1) {
          const pt = item.points[0];
          page.drawCircle({
            x: pt.x * width,
            y: height - pt.y * height,
            size: thickness / 2,
            color: rgb(r, g, b),
            opacity,
          });
        }
      } else if (item.type === 'shape') {
        const x = Math.min(item.start.x, item.end.x) * width;
        const w = Math.abs(item.end.x - item.start.x) * width;
        const yTop = Math.min(item.start.y, item.end.y) * height;
        const yBottom = Math.max(item.start.y, item.end.y) * height;
        const h = yBottom - yTop;
        const pdfY = height - yBottom; // pdf-lib origin is bottom-left

        if (item.shape === 'rectangle') {
          page.drawRectangle({
            x,
            y: pdfY,
            width: w,
            height: h,
            borderColor: rgb(r, g, b),
            borderWidth: item.strokeWidth ?? 2,
            color: undefined,
            opacity: 0,
            borderOpacity: 0.95,
          });
        } else if (item.shape === 'redaction') {
          page.drawRectangle({
            x,
            y: pdfY,
            width: w,
            height: h,
            color: rgb(0.04, 0.04, 0.05),
            opacity: 1,
          });
        } else if (item.shape === 'line') {
          page.drawLine({
            start: { x: item.start.x * width, y: height - item.start.y * height },
            end: { x: item.end.x * width, y: height - item.end.y * height },
            thickness: item.strokeWidth ?? 2.4,
            color: rgb(r, g, b),
            opacity: 0.95,
          });
        } else if (item.shape === 'arrow') {
          const sx = item.start.x * width;
          const sy = height - item.start.y * height;
          const ex = item.end.x * width;
          const ey = height - item.end.y * height;
          page.drawLine({
            start: { x: sx, y: sy },
            end: { x: ex, y: ey },
            thickness: item.strokeWidth ?? 2.4,
            color: rgb(r, g, b),
            opacity: 0.95,
          });
          // Arrowhead: two short lines angled back from the tip
          const angle = Math.atan2(ey - sy, ex - sx);
          const headLen = Math.max(10, (item.strokeWidth ?? 2.4) * 4.5);
          for (const spread of [Math.PI / 7, -Math.PI / 7]) {
            const hx = ex - headLen * Math.cos(angle - spread);
            const hy = ey - headLen * Math.sin(angle - spread);
            page.drawLine({
              start: { x: ex, y: ey },
              end: { x: hx, y: hy },
              thickness: item.strokeWidth ?? 2.4,
              color: rgb(r, g, b),
              opacity: 0.95,
            });
          }
        }
      }
    }
  }

  return pdfDoc.save();
}

export async function reorderAndRotatePdf(
  bytes: Uint8Array,
  pages: PageSortEntry[]
): Promise<Uint8Array> {
  const srcDoc = await loadModifiablePdf(bytes);
  const outDoc = await PDFDocument.create();
  const title = srcDoc.getTitle();
  if (title) outDoc.setTitle(title);

  for (const p of pages) {
    const [copied] = await outDoc.copyPages(srcDoc, [p.originalIndex]);
    const currentRot = copied.getRotation().angle || 0;
    copied.setRotation(degrees(((currentRot + p.extraRotation) % 360 + 360) % 360));
    outDoc.addPage(copied);
  }

  return outDoc.save();
}

export async function mergePdfDocuments(docsBytes: Uint8Array[]): Promise<{
  bytes: Uint8Array;
  pageCount: number;
}> {
  const merged = await PDFDocument.create();
  merged.setTitle('Merged_PDF_Studio');

  for (const docBytes of docsBytes) {
    const src = await loadModifiablePdf(docBytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }

  const outBytes = await merged.save();
  return { bytes: outBytes, pageCount: merged.getPageCount() };
}

export async function copySpecificPages(
  bytes: Uint8Array,
  zeroBasedIndices: number[]
): Promise<Uint8Array> {
  const src = await loadModifiablePdf(bytes);
  const out = await PDFDocument.create();
  const title = src.getTitle();
  if (title) out.setTitle(title);

  const copied = await out.copyPages(src, zeroBasedIndices);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

/**
 * Non-destructive "Smart Lossless Optimize" (v2):
 * Rebuilds the document with object-stream (compressed) serialization and
 * strips metadata that often bloats real-world PDFs (Print/producer strings,
 * XML metadata pools). Text stays selectable and links stay intact — no
 * rasterization is involved.
 */
export async function optimizePdfLosslessly(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await loadModifiablePdf(bytes);

  // Copy into a fresh doc so unused/orphaned objects from incremental updates
  // are dropped, then save with object streams for maximum structural deflate.
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, src.getPageIndices());
  copied.forEach((p) => out.addPage(p));

  const title = src.getTitle();
  if (title) out.setTitle(title);
  out.setProducer('PDF Studio Suite');
  out.setCreator('PDF Studio Suite');

  return out.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });
}

export async function compressPdfByRasterizing(
  bytes: Uint8Array,
  options: { quality: number; scale: number; title?: string; password?: string }
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJsDocument(bytes, options.password);
  try {
    const outPdf = await PDFDocument.create();
    outPdf.setTitle(options.title ?? 'Compressed_PDF');

    for (let i = 1; i <= pdfJsDoc.numPages; i++) {
      const page = await pdfJsDoc.getPage(i);
      const origVp = page.getViewport({ scale: 1.0 });
      const renderVp = page.getViewport({ scale: options.scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', options.quality)
      );
      if (!jpgBlob) continue;
      const jpgBytes = await jpgBlob.arrayBuffer();
      const jpgImg = await outPdf.embedJpg(jpgBytes);

      const newPage = outPdf.addPage([origVp.width, origVp.height]);
      newPage.drawImage(jpgImg, {
        x: 0,
        y: 0,
        width: origVp.width,
        height: origVp.height,
      });
    }

    return outPdf.save({ useObjectStreams: true });
  } finally {
    await pdfJsDoc.destroy().catch(() => undefined);
  }
}

export interface WatermarkOptions {
  mode: 'text' | 'image';
  text: string;
  imageBytes?: Uint8Array;
  imageMime?: 'png' | 'jpg';
  colorHex: string;
  opacity: number;
  anchor: WatermarkAnchor;
  placement: 'diagonal' | 'center' | 'tiled' | 'custom';
  customAngleDeg: number;
  fontSize?: number;
}

function getAnchorOrigin(
  anchor: WatermarkAnchor,
  pageW: number,
  pageH: number,
  stampW: number,
  stampH: number
): { x: number; y: number } {
  const pad = Math.max(24, Math.min(pageW, pageH) * 0.06);

  let x = (pageW - stampW) / 2;
  if (anchor.endsWith('left')) x = pad;
  else if (anchor.endsWith('right')) x = Math.max(pad, pageW - stampW - pad);

  let y = (pageH - stampH) / 2;
  if (anchor.startsWith('top')) y = Math.max(pad, pageH - stampH - pad);
  else if (anchor.startsWith('bottom')) y = pad;

  return { x, y };
}

export async function applyWatermarkToPdf(
  bytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const pdfDoc = await loadModifiablePdf(bytes);
  const font = await embedUnicodeFont(pdfDoc, 'bold');
  const [r, g, b] = hexToRgbTuple(opts.colorHex);
  const angle =
    opts.placement === 'diagonal'
      ? 32
      : opts.placement === 'center'
        ? 0
        : opts.placement === 'tiled'
          ? 24
          : opts.customAngleDeg;

  let embeddedImg: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null;
  if (opts.mode === 'image' && opts.imageBytes) {
    embeddedImg =
      opts.imageMime === 'jpg'
        ? await pdfDoc.embedJpg(opts.imageBytes)
        : await pdfDoc.embedPng(opts.imageBytes);
  }

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();

    if (opts.mode === 'image' && embeddedImg) {
      const maxDim = Math.min(width, height) * 0.32;
      const scale = Math.min(maxDim / embeddedImg.width, maxDim / embeddedImg.height, 1);
      const drawW = embeddedImg.width * scale;
      const drawH = embeddedImg.height * scale;

      if (opts.placement === 'tiled') {
        const cols = 3;
        const rows = 4;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const x = ((col + 0.5) / cols) * width - drawW / 2;
            const y = ((row + 0.5) / rows) * height - drawH / 2;
            page.drawImage(embeddedImg, {
              x,
              y,
              width: drawW * 0.72,
              height: drawH * 0.72,
              opacity: opts.opacity,
              rotate: degrees(angle),
            });
          }
        }
      } else {
        const { x, y } = getAnchorOrigin(opts.anchor, width, height, drawW, drawH);
        page.drawImage(embeddedImg, {
          x,
          y,
          width: drawW,
          height: drawH,
          opacity: opts.opacity,
          rotate: degrees(angle),
        });
      }
    } else {
      const text = sanitizeTextForFont(font, opts.text.trim() || 'CONFIDENTIAL');
      const fontSize =
        opts.fontSize ??
        Math.max(20, Math.min(52, Math.floor(width / Math.max(7, text.length * 0.78))));
      const textW = font.widthOfTextAtSize(text, fontSize);

      if (opts.placement === 'tiled') {
        const tileFontSize = Math.max(14, Math.round(fontSize * 0.6));
        const tileW = font.widthOfTextAtSize(text, tileFontSize);
        const cols = 3;
        const rows = 4;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const x = ((col + 0.5) / cols) * width - tileW / 2;
            const y = ((row + 0.5) / rows) * height;
            page.drawText(text, {
              x,
              y,
              size: tileFontSize,
              font,
              color: rgb(r, g, b),
              opacity: opts.opacity,
              rotate: degrees(angle),
            });
          }
        }
      } else {
        const { x, y } = getAnchorOrigin(opts.anchor, width, height, textW, fontSize);
        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(r, g, b),
          opacity: opts.opacity,
          rotate: degrees(angle),
        });
      }
    }
  }

  return pdfDoc.save();
}

/**
 * Protect: encrypt a PDF with AES-256 (revision 6) via @cantoo/pdf-lib.
 * Requires the Web Crypto API (available in all modern browsers).
 */
export async function protectPdfWithPassword(
  bytes: Uint8Array,
  options: {
    userPassword: string;
    ownerPassword?: string;
    allowPrinting?: boolean;
  }
): Promise<Uint8Array> {
  const doc = await loadModifiablePdf(bytes);
  if (typeof doc.encrypt === 'function') {
    doc.encrypt({
      userPassword: options.userPassword,
      ownerPassword: options.ownerPassword ?? options.userPassword,
      permissions: {
        printing: options.allowPrinting === false ? undefined : 'highResolution',
        modifying: false,
        copying: false,
      },
    });
    return doc.save();
  }
  throw new Error(
    'Encryption is not supported by the bundled PDF engine. Please update the app.'
  );
}

/**
 * Unlock: decrypt a PDF whose password is known, and save it WITHOUT any
 * encryption so it can be freely edited by any tool in the Studio.
 */
export async function unlockPdfWithPassword(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  try {
    const doc = await PDFDocument.load(bytes, { password });
    if (doc.isEncrypted) {
      // Loaded with the password: rebuild into a fresh, unencrypted document.
      const out = await PDFDocument.create();
      const copied = await out.copyPages(doc, doc.getPageIndices());
      copied.forEach((p) => out.addPage(p));
      const title = doc.getTitle();
      if (title) out.setTitle(title);
      return out.save();
    }
    return doc.save();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('password') || msg.includes('encrypt')) {
      throw new Error('Incorrect password — could not decrypt this PDF.');
    }
    throw err;
  }
}

export interface ImageQueueItem {
  id: string;
  name: string;
  type: 'PNG' | 'JPG';
  dataUrl: string;
  bytes: Uint8Array;
}

export async function compileImagesToPdf(
  items: ImageQueueItem[],
  sizeMode: 'a4' | 'letter' | 'fit',
  marginPt: number
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();

  for (const item of items) {
    const embedded =
      item.type === 'JPG' ? await pdf.embedJpg(item.bytes) : await pdf.embedPng(item.bytes);

    let pw = 595.28;
    let ph = 841.89;
    if (sizeMode === 'letter') {
      pw = 612;
      ph = 792;
    } else if (sizeMode === 'fit') {
      pw = embedded.width + marginPt * 2;
      ph = embedded.height + marginPt * 2;
    }

    const page = pdf.addPage([pw, ph]);
    const availW = Math.max(10, pw - marginPt * 2);
    const availH = Math.max(10, ph - marginPt * 2);
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const dw = embedded.width * scale;
    const dh = embedded.height * scale;

    page.drawImage(embedded, {
      x: (pw - dw) / 2,
      y: (ph - dh) / 2,
      width: dw,
      height: dh,
    });
  }

  return pdf.save();
}

export async function createEditorialPdf(params: {
  heading: string;
  body: string;
  accent: 'coral' | 'violet' | 'gold' | 'cyan';
}): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const accents: Record<string, ReturnType<typeof rgb>> = {
    coral: rgb(1.0, 0.42, 0.34),
    violet: rgb(0.42, 0.36, 0.91),
    gold: rgb(1.0, 0.75, 0.24),
    cyan: rgb(0.22, 0.74, 0.97),
  };

  const pdf = await PDFDocument.create();
  pdf.setTitle(params.heading || 'Document');
  const fontBold = await embedUnicodeFont(pdf, 'bold');
  const fontReg = await embedUnicodeFont(pdf, 'regular');

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  const accentColor = accents[params.accent] ?? accents.coral;
  page.drawRectangle({ x: 40, y: 660, width: pageWidth - 80, height: 140, color: accentColor });
  page.drawText(sanitizeTextForFont(fontBold, (params.heading || 'Document').slice(0, 80)), {
    x: 64,
    y: 715,
    size: 24,
    font: fontBold,
    color: params.accent === 'gold' ? rgb(0.08, 0.08, 0.09) : rgb(1, 1, 1),
  });

  let y = 610;
  const lineHeight = 20;

  for (const rawLine of params.body.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      y -= 14;
      if (y < 64) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = pageHeight - 64;
      }
      continue;
    }

    const words = rawLine.split(/\s+/);
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (fontReg.widthOfTextAtSize(next, 12) > maxWidth && cur) {
        page.drawText(sanitizeTextForFont(fontReg, cur), {
          x: margin,
          y,
          size: 12,
          font: fontReg,
          color: rgb(0.1, 0.1, 0.12),
        });
        y -= lineHeight;
        if (y < 64) {
          page = pdf.addPage([pageWidth, pageHeight]);
          y = pageHeight - 64;
        }
        cur = w;
      } else {
        cur = next;
      }
    }
    if (cur) {
      page.drawText(sanitizeTextForFont(fontReg, cur), {
        x: margin,
        y,
        size: 12,
        font: fontReg,
        color: rgb(0.1, 0.1, 0.12),
      });
      y -= lineHeight + 2;
      if (y < 64) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = pageHeight - 64;
      }
    }
  }

  const bytes = await pdf.save();
  return { bytes, pageCount: pdf.getPageCount() };
}

export async function buildSampleLookbookPdf(index = 1): Promise<{
  bytes: Uint8Array;
  fileName: string;
  pageCount: number;
}> {
  const pdf = await PDFDocument.create();
  const fontBold = await embedUnicodeFont(pdf, 'bold');
  const fontReg = await embedUnicodeFont(pdf, 'regular');
  const fontMono = await pdf.embedFont(StandardFonts.CourierBold);

  const fileName = index === 1 ? 'Studio_Lookbook_2026.pdf' : `Liquid_Glass_Spec_0${index}.pdf`;
  pdf.setTitle(fileName.replace('.pdf', ''));

  const artCanvas = document.createElement('canvas');
  artCanvas.width = 480;
  artCanvas.height = 260;
  const actx = artCanvas.getContext('2d');
  let embeddedArt: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null;

  if (actx) {
    const agrad = actx.createLinearGradient(0, 0, 480, 260);
    agrad.addColorStop(0, '#FF6B57');
    agrad.addColorStop(0.5, '#FFBE3D');
    agrad.addColorStop(1, '#6C5CE7');
    actx.fillStyle = agrad;
    actx.fillRect(0, 0, 480, 260);
    actx.fillStyle = 'rgba(255,255,255,0.28)';
    actx.beginPath();
    actx.arc(360, 130, 82, 0, Math.PI * 2);
    actx.fill();
    actx.fillStyle = '#FFFFFF';
    actx.font = 'bold 26px sans-serif';
    actx.fillText('Liquid Glass Emblem', 32, 218);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      artCanvas.toBlob(resolve, 'image/png')
    );
    if (pngBlob) {
      embeddedArt = await pdf.embedPng(await pngBlob.arrayBuffer());
    }
  }

  const pagesSpec = [
    {
      tag: '01 / LIQUID GLASS WORKSPACE',
      title: 'PDF Studio Canvas',
      sub: 'Edit, Sort, Compress, Watermark & Extract in one unified Studio',
      accent: rgb(1.0, 0.42, 0.34),
      darkText: false,
      includeArt: true,
    },
    {
      tag: '02 / DRAG & DROP PAGE SORTER',
      title: 'Instant Page Reordering',
      sub: 'Drag any page to a new slot and every page shifts cleanly',
      accent: rgb(0.42, 0.36, 0.91),
      darkText: false,
      includeArt: false,
    },
    {
      tag: '03 / MEDIA & ASSET EXTRACTION',
      title: 'Extract Embedded Images',
      sub: 'Scan any PDF to download original embedded artwork files',
      accent: rgb(1.0, 0.75, 0.24),
      darkText: true,
      includeArt: false,
    },
  ];

  for (const [idx, p] of pagesSpec.entries()) {
    const page = pdf.addPage([612, 792]);
    const { width, height } = page.getSize();
    page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.96, 0.95, 0.92) });
    page.drawRectangle({ x: 40, y: height - 240, width: width - 80, height: 198, color: p.accent });
    const fg = p.darkText ? rgb(0.08, 0.08, 0.09) : rgb(1, 1, 1);

    page.drawText(p.tag, { x: 64, y: height - 80, size: 10, font: fontMono, color: fg });
    page.drawText(p.title, { x: 64, y: height - 128, size: 28, font: fontBold, color: fg });
    page.drawText(p.sub, { x: 64, y: height - 160, size: 12, font: fontReg, color: fg });

    if (p.includeArt && embeddedArt) {
      page.drawImage(embeddedArt, { x: 66, y: 240, width: 480, height: 260 });
    } else {
      page.drawRectangle({ x: 40, y: 140, width: width - 80, height: 360, color: rgb(1, 1, 1) });
      page.drawText(
        sanitizeTextForFont(
          fontReg,
          `Page 0${idx + 1} — Ready for Studio Editing, Compression & Watermarking`
        ),
        {
          x: 64,
          y: 340,
          size: 13,
          font: fontReg,
          color: rgb(0.12, 0.12, 0.14),
        }
      );
    }

    page.drawText(`0${idx + 1} / 0${pagesSpec.length}`, {
      x: width - 92,
      y: 64,
      size: 10,
      font: fontMono,
      color: rgb(0.08, 0.08, 0.09),
    });
  }

  const bytes = await pdf.save();
  return { bytes, fileName, pageCount: pagesSpec.length };
}
