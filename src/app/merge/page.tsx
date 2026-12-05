'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Plus, Upload, X } from 'lucide-react';
import { ActiveDocBanner } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf, formatDocSummary } from '@/lib/pdf/format';
import {
  EncryptedPdfModificationError,
  mergePdfDocuments,
} from '@/lib/pdf/pdflib-ops';

export default function MergePage() {
  const router = useRouter();
  const { docs, importFiles, loadDocBytes, saveNewDocument, showToast } = useStudio();
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setQueueIds((prev) => {
      const valid = prev.filter((id) => docs.some((d) => d.id === id));
      if (valid.length === 0 && docs.length > 0) {
        return docs.slice(0, 2).map((d) => d.id);
      }
      return valid;
    });
  }, [docs]);

  const selectedDocs = queueIds
    .map((id) => docs.find((d) => d.id === id))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const availableDocs = docs.filter((d) => !queueIds.includes(d.id));
  const totalPages = selectedDocs.reduce((sum, d) => sum + d.pageCount, 0);

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= queueIds.length) return;
    setQueueIds((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleUploadMore = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const ids = await importFiles(files, { autoOpenFirst: false });
    if (ids.length > 0) {
      setQueueIds((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))]);
    }
  };

  const handleMerge = async () => {
    if (selectedDocs.length < 2) return;
    setIsMerging(true);
    try {
      const bytesList: Uint8Array[] = [];
      for (const doc of selectedDocs) {
        const b = await loadDocBytes(doc.id);
        if (!b) throw new Error(`Missing bytes for ${doc.name}`);
        bytesList.push(b);
      }
      const { bytes, pageCount } = await mergePdfDocuments(bytesList);
      const outName = `Merged_${selectedDocs.length}_Docs_${Date.now().toString().slice(-4)}.pdf`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'merged',
        bytes,
        pageCount,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(bytes, outName);
        showToast(`Merged ${pageCount} pages`, 'gold');
        router.push('/studio');
      }
    } catch (err) {
      if (err instanceof EncryptedPdfModificationError) {
        showToast(err.message, 'coral');
      } else {
        console.error(err);
        showToast('Merge failed', 'coral');
      }
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Combine"
        title="Merge PDFs"
        subtitle="Queue multiple PDFs in any order and combine them locally"
        glassClass="glass-marigold"
        darkText
        showDocSwitcher={false}
        rightAction={
          <>
            <input
              ref={uploadRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                handleUploadMore(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Add PDFs</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Merge Queue */}
        <div className="lg:col-span-7 glass-alabaster rounded-[28px] p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#585A62]">
              Merge Queue ({selectedDocs.length})
            </h2>
            <span className="font-mono tabular-nums text-xs font-bold text-[#141416]">
              {totalPages} total pages
            </span>
          </div>

          {selectedDocs.length === 0 ? (
            <div className="rounded-[20px] p-8 bg-white/75 text-center text-xs font-bold text-[#585A62]">
              Select PDFs from your Library or upload files to build the merge queue.
            </div>
          ) : (
            <div className="space-y-2">
              {selectedDocs.map((doc, idx) => (
                <div
                  key={doc.id}
                  className="rounded-[18px] p-3 bg-white border border-[#141416]/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-[10px] bg-[#6C5CE7] text-white font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#141416] truncate">
                        {doc.name}
                      </p>
                      <p className="font-mono tabular-nums text-[10px] text-[#585A62]">
                        {formatDocSummary(doc)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label="Move up"
                      className="w-8 h-8 rounded-[10px] bg-[#F4F1EA] text-[#141416] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedDocs.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label="Move down"
                      className="w-8 h-8 rounded-[10px] bg-[#F4F1EA] text-[#141416] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueueIds((prev) => prev.filter((x) => x !== doc.id))}
                      aria-label="Remove from queue"
                      className="w-8 h-8 rounded-[10px] bg-[#EB4D4B]/15 text-[#EB4D4B] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={selectedDocs.length < 2 || isMerging}
            onClick={handleMerge}
            className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold disabled:opacity-40 shadow-lg cursor-pointer"
          >
            {isMerging
              ? 'Merging PDFs...'
              : `Merge ${selectedDocs.length} PDFs (${totalPages} pages) ↓`}
          </button>
        </div>

        {/* Right: Available Library Documents */}
        <div className="lg:col-span-5 glass-alabaster rounded-[28px] p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#585A62]">
              Library Documents
            </h2>
            <span className="font-mono tabular-nums text-[11px] font-bold text-[#585A62]">
              {availableDocs.length} available
            </span>
          </div>

          {availableDocs.length === 0 ? (
            <div className="rounded-[18px] p-6 bg-white/70 text-center text-xs font-semibold text-[#585A62]">
              All Library documents are already in the queue. Upload more PDFs above if needed.
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {availableDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setQueueIds((prev) => [...prev, doc.id])}
                  className="tactile-press w-full rounded-[16px] p-3 bg-white hover:bg-[#141416] hover:text-white text-[#141416] border border-[#141416]/10 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{doc.name}</p>
                    <p className="font-mono tabular-nums text-[10px] opacity-70">
                      {formatDocSummary(doc)}
                    </p>
                  </div>
                  <Plus className="w-4 h-4 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
