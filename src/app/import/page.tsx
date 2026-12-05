'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, Image as ImageIcon, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { ActiveDocBanner } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';

export default function ImportPage() {
  const { importFiles, generateSampleDocument, docs } = useStudio();
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const allInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      await importFiles(files, { autoOpenFirst: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Ingest"
        title="Import Files"
        subtitle="Multi-file PDF, Image, and Word/Text import with magic-byte validation"
        glassClass="glass-coral"
        showDocSwitcher={false}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              await handleFiles(e.dataTransfer.files);
            }}
            className={`glass-alabaster rounded-[28px] p-8 text-center border-2 border-dashed transition-colors ${
              isDraggingOver ? 'border-[#6C5CE7] bg-white/90' : 'border-[#141416]/18'
            }`}
          >
            <div className="w-16 h-16 mx-auto rounded-[20px] bg-[#141416] text-white flex items-center justify-center shadow-lg mb-4">
              <Upload className="w-7 h-7" />
            </div>
            <h2 className="display-title text-2xl font-extrabold text-[#141416]">
              Drop files anywhere here
            </h2>
            <p className="text-xs font-medium text-[#585A62] mt-2 max-w-md mx-auto">
              PDFs are validated by both MIME type and `%PDF-` magic bytes and stored privately in
              your browser&apos;s IndexedDB.
            </p>

            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={allInputRef}
              type="file"
              accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.docx,.txt,.md"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => pdfInputRef.current?.click()}
                className="tactile-press min-h-[46px] px-6 rounded-full bg-[#141416] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Importing...' : 'Choose PDF Files'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => allInputRef.current?.click()}
                className="tactile-press min-h-[46px] px-5 rounded-full bg-white text-[#141416] border border-[#141416]/12 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                Import Images / .DOCX
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="glass-alabaster rounded-[28px] p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#585A62]">
              <ShieldCheck className="w-4 h-4 text-[#72B056]" />
              <span>Supported Local Formats</span>
            </div>

            <div className="space-y-2">
              <div className="rounded-[18px] p-3 bg-white/85 border border-[#141416]/8 flex items-center gap-3">
                <FileText className="w-5 h-5 text-[#FF6B57] shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-[#141416]">PDF Documents (.pdf)</p>
                  <p className="text-[11px] font-medium text-[#585A62]">
                    Multi-file import, encrypted PDF detection & instant Studio open
                  </p>
                </div>
              </div>

              <div className="rounded-[18px] p-3 bg-white/85 border border-[#141416]/8 flex items-center gap-3">
                <ImageIcon className="w-5 h-5 text-[#FFBE3D] shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-[#141416]">
                    Images (.png, .jpg, .webp)
                  </p>
                  <p className="text-[11px] font-medium text-[#585A62]">
                    Routes directly into the Image → PDF queue
                  </p>
                </div>
              </div>

              <div className="rounded-[18px] p-3 bg-white/85 border border-[#141416]/8 flex items-center gap-3">
                <FileText className="w-5 h-5 text-[#6C5CE7] shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-[#141416]">
                    Word & Text (.docx, .txt, .md)
                  </p>
                  <p className="text-[11px] font-medium text-[#585A62]">
                    Extracts text locally and opens PDF ↔ Word compiler
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => generateSampleDocument(true)}
                className="tactile-press min-h-[42px] px-4 rounded-full bg-[#6C5CE7] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Sample PDF</span>
              </button>
              <Link
                href="/library"
                className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] border border-[#141416]/12 text-xs font-extrabold flex items-center"
              >
                Library ({docs.length})
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
