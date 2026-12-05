'use client';

import React, { useEffect, useState } from 'react';
import { Archive, Download } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { PdfPageThumb } from '@/components/studio/PdfPageThumb';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBlob, stripPdfExtension } from '@/lib/pdf/format';
import { PdfPasswordError, loadPdfJsDocument } from '@/lib/pdf/pdfjs';
import { createZipArchive } from '@/lib/pdf/zip-export';

type ImageFormat = 'png' | 'jpeg';
type DpiOption = 72 | 150 | 300;

export default function PdfToImagePage() {
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    showToast,
  } = useStudio();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [format, setFormat] = useState<ImageFormat>('png');
  const [dpi, setDpi] = useState<DpiOption>(150);
  const [isExportingZip, setIsExportingZip] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let proxy: PDFDocumentProxy | null = null;
    setPdfDoc(null);

    if (!activeDoc || !activeDocBytes) return;

    (async () => {
      let pwd = passwordsByDocId[activeDoc.id];
      while (!cancelled) {
        try {
          proxy = await loadPdfJsDocument(activeDocBytes, pwd);
          if (cancelled) {
            await proxy.destroy().catch(() => undefined);
            return;
          }
          setPdfDoc(proxy);
          return;
        } catch (err) {
          if (err instanceof PdfPasswordError) {
            const entered = await promptForPdfPassword(
              activeDoc.name,
              err.code === 'incorrect'
            );
            if (entered === null || cancelled) return;
            pwd = entered;
            setDocPassword(activeDoc.id, entered);
          } else {
            showToast('Could not load PDF', 'coral');
            return;
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (proxy) proxy.destroy().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, activeDocBytes]);

  const renderPageToBlob = async (pageNum: number): Promise<Blob | null> => {
    if (!pdfDoc) return null;
    const scale = dpi / 72;
    const page = await pdfDoc.getPage(pageNum);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
  };

  const handleDownloadSingle = async (pageNum: number) => {
    if (!activeDoc) return;
    const blob = await renderPageToBlob(pageNum);
    if (!blob) return;
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const base = stripPdfExtension(activeDoc.name);
    downloadBlob(blob, `${base}_page_${pageNum}.${ext}`);
    showToast(`Downloaded Page ${pageNum} (${ext.toUpperCase()})`, 'sage');
  };

  const handleDownloadAllZip = async () => {
    if (!pdfDoc || !activeDoc) return;
    setIsExportingZip(true);
    try {
      const ext = format === 'jpeg' ? 'jpg' : 'png';
      const base = stripPdfExtension(activeDoc.name);
      const entries: Array<{ filename: string; data: Blob }> = [];

      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const blob = await renderPageToBlob(i);
        if (blob) {
          entries.push({ filename: `${base}_page_${i}.${ext}`, data: blob });
        }
      }

      const zipBlob = await createZipArchive(entries);
      downloadBlob(zipBlob, `${base}_images_${dpi}dpi.zip`);
      showToast(`Exported ${entries.length} pages as ZIP`, 'sage');
    } catch (err) {
      console.error(err);
      showToast('ZIP export failed', 'coral');
    } finally {
      setIsExportingZip(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="PDF to Image" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ActiveDocBanner
        badge="Export"
        title="PDF → Image"
        subtitle="Render pages at 72, 150, or 300 DPI as PNG or JPEG, or bundle as ZIP"
        glassClass="glass-sage"
        rightAction={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Export DPI"
              value={dpi}
              onChange={(e) => setDpi(parseInt(e.target.value, 10) as DpiOption)}
              className="min-h-[40px] rounded-full bg-white text-[#141416] px-3 font-mono text-xs font-extrabold cursor-pointer"
            >
              <option value={72}>72 DPI</option>
              <option value={150}>150 DPI</option>
              <option value={300}>300 DPI</option>
            </select>

            <select
              aria-label="Image Format"
              value={format}
              onChange={(e) => setFormat(e.target.value as ImageFormat)}
              className="min-h-[40px] rounded-full bg-white text-[#141416] px-3 text-xs font-extrabold cursor-pointer"
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPG</option>
            </select>

            <button
              type="button"
              disabled={!pdfDoc || isExportingZip}
              onClick={handleDownloadAllZip}
              className="tactile-press min-h-[40px] px-4 rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{isExportingZip ? 'Zipping...' : 'Download All ZIP'}</span>
            </button>
          </div>
        }
      />

      <div className="glass-alabaster rounded-[28px] p-3 sm:p-4">
        {!pdfDoc ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-[20px] bg-white/70 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pageNum) => (
              <div
                key={pageNum}
                className="rounded-[20px] p-2.5 bg-white border border-[#141416]/10 flex flex-col gap-2"
              >
                <div className="w-full aspect-[3/4] bg-[#F4F1EA] rounded-[12px] overflow-hidden flex items-center justify-center">
                  <PdfPageThumb pdfDoc={pdfDoc} pageNumber={pageNum} scale={0.35} />
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(pageNum)}
                  className="tactile-press w-full min-h-[38px] rounded-[12px] bg-[#141416] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Page {pageNum}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
