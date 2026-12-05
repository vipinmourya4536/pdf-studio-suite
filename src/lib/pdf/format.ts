import type { PdfDocumentMeta } from './types';

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${units[i]}`;
}

export function formatDateBadge(ts?: number): string {
  if (!ts) return 'Today';
  const d = new Date(ts);
  return (
    d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }) +
    ' · ' +
    d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    })
  );
}

export function formatDocSummary(doc: Pick<PdfDocumentMeta, 'pageCount' | 'size'>): string {
  const label = doc.pageCount === 1 ? 'page' : 'pages';
  return `${doc.pageCount} ${label} · ${formatFileSize(doc.size)}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadBytesAsPdf(bytes: Uint8Array, filename: string): void {
  const safeCopy = new Uint8Array(bytes);
  downloadBlob(new Blob([safeCopy], { type: 'application/pdf' }), filename);
}

export function ensurePdfExtension(name: string): string {
  const trimmed = name.trim() || 'Document';
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export function stripPdfExtension(name: string): string {
  return name.replace(/\.pdf$/i, '');
}

export function parsePageRange(raw: string, maxPages: number): Set<number> {
  const parsed = new Set<number>();
  for (const tok of raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    if (/^\d+$/.test(tok)) {
      const n = parseInt(tok, 10);
      if (n >= 1 && n <= maxPages) parsed.add(n);
    } else {
      const m = tok.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        const a = parseInt(m[1], 10);
        const b = parseInt(m[2], 10);
        if (a >= 1 && b <= maxPages && a <= b) {
          for (let k = a; k <= b; k++) parsed.add(k);
        }
      }
    }
  }
  return parsed;
}

export function formatPagesToRange(set: Set<number>): string {
  const nums = Array.from(set).sort((a, b) => a - b);
  if (nums.length === 0) return '';
  const out: string[] = [];
  let start = nums[0];
  let prev = nums[0];
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === prev + 1) {
      prev = nums[i];
    } else {
      out.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = prev = nums[i];
    }
  }
  out.push(start === prev ? `${start}` : `${start}-${prev}`);
  return out.join(', ');
}

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5) return false;
  // Allow optional UTF-8 BOM or leading whitespace before %PDF-
  const headerLen = Math.min(bytes.byteLength, 1024);
  const header = new TextDecoder('ascii').decode(bytes.subarray(0, headerLen));
  return header.includes('%PDF-');
}
