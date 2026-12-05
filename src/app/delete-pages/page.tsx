'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { PdfPageThumb } from '@/components/studio/PdfPageThumb';
import { useStudio } from '@/components/studio/StudioProvider';
import {
  downloadBytesAsPdf,
  formatPagesToRange,
  parsePageRange,
} from '@/lib/pdf/format';
import { PdfPasswordError, loadPdfJsDocument } from '@/lib/pdf/pdfjs';
import {
  EncryptedPdfModificationError,
  copySpecificPages,
} from '@/lib/pdf/pdflib-ops';

export default function DeletePagesPage() {
  const router = useRouter();
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    saveNewDocument,
    showToast,
  } = useStudio();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let proxy: PDFDocumentProxy | null = null;
    setPdfDoc(null);
    setSelected(new Set());
    setRangeText('');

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

  const togglePage = (pageNum: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) next.delete(pageNum);
      else next.add(pageNum);
      setRangeText(formatPagesToRange(next));
      return next;
    });
  };

  const handleRangeChange = (raw: string) => {
    setRangeText(raw);
    if (!pdfDoc) return;
    setSelected(parsePageRange(raw, pdfDoc.numPages));
  };

  const handleDeleteSelected = async () => {
    if (!activeDoc || !activeDocBytes || !pdfDoc) return;
    if (selected.size === 0) {
      showToast('Select pages to remove', 'gold');
      return;
    }
    if (selected.size >= pdfDoc.numPages) {
      showToast('At least 1 page must remain', 'coral');
      return;
    }

    setIsProcessing(true);
    try {
      const keepIndices: number[] = [];
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        if (!selected.has(i)) keepIndices.push(i - 1);
      }

      const outBytes = await copySpecificPages(activeDocBytes, keepIndices);
      const outName = `trimmed_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'edited',
        bytes: outBytes,
        pageCount: keepIndices.length,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Deleted ${selected.size} page(s)`, 'coral');
        router.push('/studio');
      }
    } catch (err) {
      if (err instanceof EncryptedPdfModificationError) {
        showToast(err.message, 'coral');
      } else {
        console.error(err);
        showToast('Delete failed', 'coral');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Delete Pages" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ActiveDocBanner
        badge="Remove"
        title="Delete Pages"
        subtitle="Tap thumbnails or enter a page range to remove pages and export"
        glassClass="glass-coral"
        rightAction={
          <button
            type="button"
            disabled={isProcessing || selected.size === 0}
            onClick={handleDeleteSelected}
            className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
          >
            {isProcessing
              ? 'Trimming...'
              : `Delete Selected (${selected.size})`}
          </button>
        }
      />

      <div className="glass-alabaster rounded-[28px] p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <input
            type="text"
            value={rangeText}
            onChange={(e) => handleRangeChange(e.target.value)}
            placeholder="Pages to delete, e.g. 2, 4-5"
            className="flex-1 min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-4 font-mono tabular-nums text-sm font-bold text-[#141416]"
          />
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelected(new Set());
                setRangeText('');
              }}
              className="tactile-press min-h-[44px] px-4 rounded-[14px] bg-white text-[#141416] border border-[#141416]/12 text-xs font-bold cursor-pointer"
            >
              Clear Selection
            </button>
          )}
        </div>

        {!pdfDoc ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-[20px] bg-white/70 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pageNum) => {
              const marked = selected.has(pageNum);
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => togglePage(pageNum)}
                  className={`tactile-press rounded-[20px] p-2.5 border flex flex-col items-center gap-2 transition-colors cursor-pointer ${
                    marked
                      ? 'bg-[#EB4D4B] text-white border-[#EB4D4B] shadow-md'
                      : 'bg-white text-[#141416] border-[#141416]/10'
                  }`}
                >
                  <div className="w-full aspect-[3/4] bg-white rounded-[12px] overflow-hidden flex items-center justify-center border border-black/10">
                    <PdfPageThumb pdfDoc={pdfDoc} pageNumber={pageNum} scale={0.32} />
                  </div>
                  <div className="w-full flex items-center justify-between font-mono tabular-nums text-xs font-extrabold px-1">
                    <span>#{pageNum}</span>
                    <span>{marked ? 'Remove' : 'Keep'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
