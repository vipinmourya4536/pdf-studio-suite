import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { extractFullTextFromPdf, loadPdfJsDocument } from './pdfjs';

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

export async function convertTextToPaginatedPdf(
  title: string,
  body: string
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdf = await PDFDocument.create();
  const safeTitle = title.trim() || 'Document';
  pdf.setTitle(safeTitle);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 54;
  const maxWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = 780;

  page.drawText(safeTitle.slice(0, 90), {
    x: margin,
    y,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.08, 0.09),
  });
  y -= 34;

  const rawLines = body.split(/\r?\n/);
  for (const rawLine of rawLines) {
    if (!rawLine.trim()) {
      y -= 14;
      if (y < 64) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = 780;
      }
      continue;
    }

    const words = rawLine.split(/\s+/);
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (fontReg.widthOfTextAtSize(candidate, 11.5) > maxWidth && current) {
        page.drawText(current, {
          x: margin,
          y,
          size: 11.5,
          font: fontReg,
          color: rgb(0.12, 0.12, 0.14),
        });
        y -= 18;
        if (y < 64) {
          page = pdf.addPage([pageWidth, pageHeight]);
          y = 780;
        }
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) {
      page.drawText(current, {
        x: margin,
        y,
        size: 11.5,
        font: fontReg,
        color: rgb(0.12, 0.12, 0.14),
      });
      y -= 18;
      if (y < 64) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = 780;
      }
    }
  }

  const bytes = await pdf.save();
  return { bytes, pageCount: pdf.getPageCount() };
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
