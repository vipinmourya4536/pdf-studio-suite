import fontkit from '@cantoo/fontkit';
import { PDFDocument, StandardFonts, type PDFFont } from '@cantoo/pdf-lib';

/**
 * Unicode-safe font registry for PDF Studio Suite v2.
 *
 * v1 used StandardFonts.Helvetica for every text operation. Standard PDF fonts
 * are WinAnsi-encoded, so any emoji, currency symbol (₹, €, ¥), smart quote,
 * or non-Latin script crashed drawText/widthOfTextAtSize with an
 * "WinAnsi cannot encode" error.
 *
 * v2 embeds Noto Sans (Latin-Greek-Cyrillic + ₹ and common punctuation) via
 * @cantoo/fontkit. Fonts are fetched once from /fonts/ and cached in memory.
 * Glyphs the font cannot encode (e.g. emoji) are swapped for a visible
 * replacement in sanitizeTextForFont, so drawing never throws.
 */

let regularBytes: ArrayBuffer | null = null;
let boldBytes: ArrayBuffer | null = null;

async function loadFontBytes(which: 'regular' | 'bold'): Promise<ArrayBuffer> {
  const cached = which === 'regular' ? regularBytes : boldBytes;
  if (cached) return cached;

  const res = await fetch(
    which === 'regular' ? '/fonts/NotoSans-Regular.ttf' : '/fonts/NotoSans-Bold.ttf'
  );
  if (!res.ok) {
    throw new Error(`Failed to load ${which} Unicode font (${res.status})`);
  }
  const bytes = await res.arrayBuffer();
  if (which === 'regular') {
    regularBytes = bytes;
  } else {
    boldBytes = bytes;
  }
  return bytes;
}

export async function embedUnicodeFont(
  pdfDoc: PDFDocument,
  weight: 'regular' | 'bold' = 'regular'
): Promise<PDFFont> {
  pdfDoc.registerFontkit(fontkit);
  const bytes = await loadFontBytes(weight);
  try {
    return await pdfDoc.embedFont(bytes, { subset: true });
  } catch {
    // Subsetting can fail on rare edge cases; embedding the full font is
    // still Unicode-safe, just slightly larger.
    return await pdfDoc.embedFont(bytes, { subset: false });
  }
}

export async function embedFallbackStandardFont(
  pdfDoc: PDFDocument,
  weight: 'regular' | 'bold' = 'regular'
): Promise<PDFFont> {
  return weight === 'bold'
    ? pdfDoc.embedFont(StandardFonts.HelveticaBold)
    : pdfDoc.embedFont(StandardFonts.Helvetica);
}

/**
 * Replace characters the embedded Unicode font cannot encode with a visible
 * replacement glyph so pages never render silent blank boxes. Noto Sans
 * (Latin-Greek-Cyrillic) covers ASCII, Latin-1, ₹, €, ¥, smart quotes, dashes,
 * and diacritics; emoji and rare CJK map to glyph 0 (.notdef), which we detect
 * through encodeText's PDFHexString output ("0000" for .notdef).
 */
export function sanitizeTextForFont(font: PDFFont, text: string): string {
  // Fast path: any character with a nonzero glyph ID passes through.
  // encodeText accepts a string; group runs to keep this O(n) with few calls.
  let out = '';
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') {
      out += ch;
      continue;
    }
    const encoded = (font as unknown as { encodeText: (s: string) => { value: string } })
      .encodeText(ch)
      ?.value;
    if (encoded && encoded !== '0000') {
      out += ch;
    } else {
      out += '\u2022';
    }
  }
  return out;
}
