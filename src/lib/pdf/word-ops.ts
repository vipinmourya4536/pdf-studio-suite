import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, rgb, type PDFFont } from '@cantoo/pdf-lib';
import { extractFullTextFromPdf, loadPdfJsDocument } from './pdfjs';
import { embedUnicodeFont, sanitizeTextForFont } from './unicode-fonts';
import type { NormalizedPoint } from './types';

export interface WordHtmlBlock {
  kind: 'heading1' | 'heading2' | 'heading3' | 'paragraph' | 'listItem';
  runs: Array<{ text: string; bold?: boolean; italic?: boolean }>;
}

/**
 * Convert a .docx into normalized HTML via mammoth.convertToHtml (v2 upgrade:
 * v1 used extractRawText and lost all formatting), then parse the subset of
 * HTML mammoth emits (h1-h3, p, strong, em, ul/ol > li) into blocks that the
 * PDF compiler can lay out with true typographic hierarchy.
 */
export function parseWordHtmlToBlocks(html: string): WordHtmlBlock[] {
  const blocks: WordHtmlBlock[] = [];
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const walkRuns = (el: Element, inherited: { bold?: boolean; italic?: boolean } = {}) => {
    const runs: WordHtmlBlock['runs'] = [];
    const visit = (node: Node, style: { bold?: boolean; italic?: boolean }) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent ?? '';
        if (text) runs.push({ text, ...style });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const childEl = node as Element;
      const tag = childEl.tagName.toLowerCase();
      if (tag === 'br') {
        runs.push({ text: '\n', ...style });
        return;
      }
      const nextStyle = {
        bold: style.bold || tag === 'strong' || tag === 'b',
        italic: style.italic || tag === 'em' || tag === 'i',
      };
      for (const child of Array.from(childEl.childNodes)) {
        visit(child, nextStyle);
      }
    };
    for (const child of Array.from(el.childNodes)) {
      visit(child, inherited);
    }
    return runs;
  };

  const pushBlock = (kind: WordHtmlBlock['kind'], el: Element) => {
    const runs = walkRuns(el);
    if (runs.length === 0) return;
    blocks.push({ kind, runs });
  };

  const body = doc.body;
  const visitElement = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    switch (tag) {
      case 'h1':
        pushBlock('heading1', el);
        return;
      case 'h2':
        pushBlock('heading2', el);
        return;
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        pushBlock('heading3', el);
        return;
      case 'p':
        pushBlock('paragraph', el);
        return;
      case 'li':
        pushBlock('listItem', el);
        return;
      case 'ul':
      case 'ol':
        for (const child of Array.from(el.children)) {
          if (child.tagName.toLowerCase() === 'li') {
            pushBlock('listItem', child);
          }
        }
        return;
      case 'table':
        // Flatten table rows into paragraphs (text-focused conversion)
        for (const row of Array.from(el.querySelectorAll('tr'))) {
          const cells = Array.from(row.querySelectorAll('th,td')).map(
            (c) => c.textContent?.trim() ?? ''
          );
          const line = cells.filter(Boolean).join(' · ');
          if (line) {
            blocks.push({ kind: 'paragraph', runs: [{ text: line }] });
          }
        }
        return;
      default: {
        for (const child of Array.from(el.children)) {
          visitElement(child);
        }
      }
    }
  };

  visitElement(body);
  return blocks;
}

export async function extractWordBlocks(file: File): Promise<WordHtmlBlock[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const blocks = parseWordHtmlToBlocks(result.value);
    if (blocks.length > 0) return blocks;
    // Extremely sparse docx (no semantic markup) — fall back to raw text lines
    const raw = await mammoth.extractRawText({ arrayBuffer });
    return raw.value
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => ({ kind: 'paragraph' as const, runs: [{ text: l }] }));
  }
  // Plain text: preserve blank-line paragraph separation
  const text = await file.text();
  return text
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? ({ kind: 'paragraph', runs: [{ text: line }] } as WordHtmlBlock)
        : ({ kind: 'paragraph', runs: [{ text: ' ' }] } as WordHtmlBlock)
    );
}

/**
 * Legacy plain-text extraction retained for the global drag-drop importer,
 * which only needs a preview body string (formatting handled at conversion).
 */
export async function extractTextFromWordOrPlainFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value.trim();
  }
  return (await file.text()).trim();
}

/**
 * v2 Word→PDF compiler: honors h1–h3 hierarchy, bold/italic runs, and bullet
 * lists, with automatic line wrapping, pagination, and an embedded Unicode
 * font so ₹, smart quotes, diacritics, and non-Latin scripts never crash.
 */
export async function convertWordBlocksToPaginatedPdf(
  title: string,
  blocks: WordHtmlBlock[]
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdf = await PDFDocument.create();
  const safeTitle = sanitizeTextForFont(
    await embedUnicodeFont(pdf, 'regular'),
    title.trim() || 'Document'
  );
  pdf.setTitle(safeTitle);
  const fontBold = await embedUnicodeFont(pdf, 'bold');
  const fontReg = await embedUnicodeFont(pdf, 'regular');

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 54;
  const maxWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = 790;

  const ensureRoom = (needed: number) => {
    if (y - needed < 64) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = 790;
    }
  };

  // Document title as H1
  page.drawText(safeTitle.slice(0, 90), {
    x: margin,
    y,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.08, 0.09),
  });
  y -= 34;

  const styleFor = (kind: WordHtmlBlock['kind']) => {
    switch (kind) {
      case 'heading1':
        return { size: 16, lineGap: 8, spacing: 16, bold: true };
      case 'heading2':
        return { size: 13.5, lineGap: 7, spacing: 12, bold: true };
      case 'heading3':
        return { size: 12, lineGap: 6, spacing: 10, bold: true };
      case 'listItem':
        return { size: 11.5, lineGap: 4.5, spacing: 4, bold: false };
      default:
        return { size: 11.5, lineGap: 4.5, spacing: 7, bold: false };
    }
  };

  for (const block of blocks) {
    const style = styleFor(block.kind);
    ensureRoom(style.size + style.spacing);

    if (block.kind === 'heading1' || block.kind === 'heading2' || block.kind === 'heading3') {
      y -= style.spacing;
      // Headings: merge runs but keep bold/italics per fragment
      drawStyledRuns(page, block.runs, {
        x: margin,
        startY: y,
        maxWidth,
        baseSize: style.size,
        fontReg,
        fontBold,
      });
      y -= style.size + style.lineGap;
      continue;
    }

    if (block.kind === 'listItem') {
      y -= style.spacing;
      // Bullet marker
      page.drawText('\u2022', {
        x: margin,
        y: y - style.size * 0.78,
        size: style.size,
        font: fontBold,
        color: rgb(0.2, 0.2, 0.24),
      });
      drawStyledRuns(page, block.runs, {
        x: margin + 16,
        startY: y,
        maxWidth: maxWidth - 16,
        baseSize: style.size,
        fontReg,
        fontBold,
        italic: true,
      });
      y -= style.size + style.lineGap;
      continue;
    }

    // Paragraph
    y -= style.spacing;
    const consumed = drawStyledRuns(page, block.runs, {
      x: margin,
      startY: y,
      maxWidth,
      baseSize: style.size,
      fontReg,
      fontBold,
    });
    y = consumed;
  }

  const bytes = await pdf.save();
  return { bytes, pageCount: pdf.getPageCount() };
}

/**
 * Draw a sequence of styled runs with word-level wrapping across mixed
 * bold/regular fragments onto the current page. Returns the final y cursor.
 */
function drawStyledRuns(
  page: import('@cantoo/pdf-lib').PDFPage,
  runs: WordHtmlBlock['runs'],
  opts: {
    x: number;
    startY: number;
    maxWidth: number;
    baseSize: number;
    fontReg: PDFFont;
    fontBold: PDFFont;
    italic?: boolean;
  }
): number {
  let y = opts.startY;
  let cursorX = opts.x;
  let currentFont = opts.fontReg;
  let currentBold = false;

  const fitWidth = (text: string, size: number, bold: boolean) => {
    const font = bold ? opts.fontBold : opts.fontReg;
    return font.widthOfTextAtSize(sanitizeTextForFont(font, text), size);
  };

  const drawAt = (text: string, size: number) => {
    page.drawText(sanitizeTextForFont(currentFont, text), {
      x: cursorX,
      y,
      size,
      font: currentFont,
      color: rgb(0.12, 0.12, 0.14),
    });
  };

  for (const run of runs) {
    const segments = run.text.split(/(\n)/);
    for (const seg of segments) {
      if (seg === '\n') {
        cursorX = opts.x;
        y -= opts.baseSize + 4.5;
        continue;
      }
      if (!seg) continue;

      if (Boolean(run.bold) !== currentBold) {
        currentBold = Boolean(run.bold);
        currentFont = currentBold ? opts.fontBold : opts.fontReg;
      }

      const words = seg.split(/\s+/).filter(Boolean);
      let lineBuffer = '';

      const flushLine = () => {
        if (!lineBuffer) return;
        drawAt(lineBuffer, opts.baseSize);
        cursorX = opts.x;
        y -= opts.baseSize + 4.5;
        lineBuffer = '';
      };

      for (const word of words) {
        const candidate = lineBuffer ? `${lineBuffer} ${word}` : word;
        const w = fitWidth(candidate, opts.baseSize, currentBold);
        if (cursorX + w > opts.x + opts.maxWidth && lineBuffer) {
          flushLine();
          if (y < 64) {
            y = 790;
          }
          lineBuffer = word;
        } else {
          lineBuffer = candidate;
        }
      }
      if (lineBuffer) {
        drawAt(lineBuffer, opts.baseSize);
        cursorX += fitWidth(lineBuffer, opts.baseSize, currentBold);
        lineBuffer = '';
      }
    }
  }

  if (cursorX > opts.x) {
    y -= opts.baseSize + 2;
  }
  return y;
}

/** Legacy helper retained for plain-text imports and the Create tool. */
export async function convertTextToPaginatedPdf(
  title: string,
  body: string
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const blocks: WordHtmlBlock[] = body
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? ({ kind: 'paragraph', runs: [{ text: line }] } as WordHtmlBlock)
        : ({ kind: 'paragraph', runs: [{ text: ' ' }] } as WordHtmlBlock)
    );
  return convertWordBlocksToPaginatedPdf(title, blocks);
}

export async function convertPdfToDocxBlob(
  pdfBytes: Uint8Array,
  title: string,
  password?: string
): Promise<{ blob: Blob; pageCount: number; characterCount: number }> {
  const pdfDoc = await loadPdfJsDocument(pdfBytes, password);
  try {
    const pagesText = await extractFullTextFromPdf(pdfDoc);
    const children: Paragraph[] = [
      new Paragraph({
        text: title,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 240 },
      }),
    ];

    let totalChars = 0;
    pagesText.forEach((pageStr, idx) => {
      totalChars += pageStr.length;
      children.push(
        new Paragraph({
          text: `Page ${idx + 1}`,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 120 },
        })
      );

      const lines = pageStr ? pageStr.split(/\r?\n/) : ['[No selectable text on this page]'];
      for (const line of lines) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: line, size: 22 })],
            spacing: { after: 100 },
          })
        );
      }
    });

    const doc = new Document({
      sections: [{ children }],
    });
    const blob = await Packer.toBlob(doc);
    return { blob, pageCount: pdfDoc.numPages, characterCount: totalChars };
  } finally {
    await pdfDoc.destroy().catch(() => undefined);
  }
}

export type { NormalizedPoint };
