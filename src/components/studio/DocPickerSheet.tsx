'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, FileText, Upload, X } from 'lucide-react';
import { formatDateBadge, formatDocSummary } from '@/lib/pdf/format';
import { useStudio } from './StudioProvider';

export function DocPickerSheet() {
  const {
    docs,
    activeDocId,
    docPicker,
    closeDocPicker,
    selectDocument,
    importFiles,
  } = useStudio();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && docPicker.isOpen) {
        closeDocPicker();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docPicker.isOpen, closeDocPicker]);

  const handleSelect = async (docId: string) => {
    if (docPicker.onSelect) {
      docPicker.onSelect(docId);
    } else {
      await selectDocument(docId);
    }
    closeDocPicker();
  };

  return (
    <AnimatePresence>
      {docPicker.isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDocPicker();
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={docPicker.title}
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="w-full max-w-lg rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)] flex flex-col max-h-[82dvh]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-obsidian text-white">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase tracking-wider mb-1 bg-[#F4F1EA] text-[#141416]">
                  Library
                </span>
                <h2 className="display-title text-xl font-extrabold leading-none">
                  {docPicker.title}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="tactile-press min-h-[38px] px-3.5 rounded-full bg-white text-[#141416] text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  onClick={closeDocPicker}
                  aria-label="Close picker"
                  className="tactile-press w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={async (e) => {
                if (e.target.files?.length) {
                  const ids = await importFiles(e.target.files, { autoOpenFirst: false });
                  if (ids[0]) {
                    await handleSelect(ids[0]);
                  }
                }
                e.target.value = '';
              }}
            />

            <div className="p-3 overflow-y-auto space-y-2">
              {docs.length === 0 ? (
                <div className="rounded-[20px] p-8 text-center bg-white/70">
                  <p className="text-xs font-bold text-[#585A62]">
                    No PDFs in Library yet. Import a PDF above.
                  </p>
                </div>
              ) : (
                docs.map((doc) => {
                  const isActive = doc.id === activeDocId;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelect(doc.id)}
                      className={`tactile-press w-full rounded-[18px] p-3 text-left flex items-center justify-between gap-3 border transition-colors ${
                        isActive
                          ? 'bg-[#141416] text-white border-[#141416]'
                          : 'bg-white text-[#141416] border-[#141416]/10 hover:border-[#6C5CE7]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-12 rounded-[10px] overflow-hidden shrink-0 flex items-center justify-center border ${
                            isActive
                              ? 'border-white/20 bg-white/10'
                              : 'border-[#141416]/10 bg-[#F4F1EA]'
                          }`}
                        >
                          {doc.thumbnailDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={doc.thumbnailDataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-4 h-4 opacity-60" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold truncate">{doc.name}</p>
                          <p
                            className={`font-mono tabular-nums text-[11px] font-semibold mt-0.5 ${
                              isActive ? 'text-white/70' : 'text-[#585A62]'
                            }`}
                          >
                            {formatDocSummary(doc)} · {formatDateBadge(doc.updatedAt)}
                          </p>
                        </div>
                      </div>
                      {isActive && (
                        <span className="w-7 h-7 rounded-full bg-[#72B056] text-white flex items-center justify-center shrink-0">
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
