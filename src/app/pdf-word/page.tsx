'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, FileText, Info, ListOrdered, Upload } from 'lucide-react';
import { ActiveDocBanner } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import {
  downloadBlob,
  downloadBytesAsPdf,
  stripPdfExtension,
} from '@/lib/pdf/format';
import { PdfPasswordError } from '@/lib/pdf/pdfjs';
import {
  convertPdfToDocxBlob,
  convertTextToPaginatedPdf,
  convertWordBlocksToPaginatedPdf,
  extractTextFromWordOrPlainFile,
  extractWordBlocks,
  type WordHtmlBlock,
} from '@/lib/pdf/word-ops';

export default function PdfWordPage() {
  const router = useRouter();
  const {
    activeDoc,
    activeDocBytes,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    pendingWordImport,
    setPendingWordImport,
    saveNewDocument,
    openDocPicker,
    showToast,
  } = useStudio();

  const [docTitle, setDocTitle] = useState('Project_Proposal_2026');
  const [docBody, setDocBody] = useState(
    'Executive Summary\n\nThis document was converted directly inside PDF Studio using client-side text extraction and paginated A4 PDF compilation with zero server uploads.\n\nKey Deliverables\n- Clean typographic hierarchy powered by pdf-lib.\n- Automatic multi-page pagination and line wrapping.\n- Instant archival inside your local IndexedDB Library.'
  );
  const [wordBlocks, setWordBlocks] = useState<WordHtmlBlock[] | null>(null);
  const [isCompilingPdf, setIsCompilingPdf] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [docxSummary, setDocxSummary] = useState<string | null>(null);

  const wordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingWordImport) {
      setDocTitle(pendingWordImport.title);
      setDocBody(pendingWordImport.body);
      setPendingWordImport(null);
    }
  }, [pendingWordImport, setPendingWordImport]);

  const handleUploadWord = async (file: File | undefined) => {
    if (!file) return;
    try {
      const [blocks, text] = await Promise.all([
        extractWordBlocks(file),
        extractTextFromWordOrPlainFile(file),
      ]);
      setDocTitle(file.name.replace(/\.(docx|txt|md)$/i, ''));
      setDocBody(text || 'Could not extract readable text from this file.');
      setWordBlocks(blocks.length > 0 ? blocks : null);
      const headings = blocks.filter((b) => b.kind.startsWith('heading')).length;
      showToast(
        `Loaded ${file.name}${file.name.toLowerCase().endsWith('.docx') && headings > 0 ? ` (${headings} headings preserved)` : ''}`,
        'violet'
      );
    } catch (err) {
      console.error(err);
      showToast(`Failed to read ${file.name}`, 'coral');
    }
  };

  const handleWordToPdf = async () => {
    setIsCompilingPdf(true);
    try {
      const result = wordBlocks
        ? await convertWordBlocksToPaginatedPdf(docTitle, wordBlocks)
        : await convertTextToPaginatedPdf(docTitle, docBody);
      const { bytes, pageCount } = result;
      const safeName = `${(docTitle || 'Document').replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
      const saved = await saveNewDocument({
        name: safeName,
        category: 'created',
        bytes,
        pageCount,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(bytes, safeName);
        showToast(`Converted to ${safeName}`, 'violet');
        router.push('/studio');
      }
    } catch (err) {
      console.error(err);
      showToast('Word → PDF conversion failed', 'coral');
    } finally {
      setIsCompilingPdf(false);
    }
  };

  const handlePdfToDocx = async () => {
    if (!activeDoc || !activeDocBytes) {
      openDocPicker('Choose PDF to Convert to Word');
      return;
    }

    setIsExportingDocx(true);
    setDocxSummary(null);
    try {
      let pwd = passwordsByDocId[activeDoc.id];
      let result: Awaited<ReturnType<typeof convertPdfToDocxBlob>>;

      while (true) {
        try {
          result = await convertPdfToDocxBlob(
            activeDocBytes,
            stripPdfExtension(activeDoc.name),
            pwd
          );
          break;
        } catch (err) {
          if (err instanceof PdfPasswordError) {
            const entered = await promptForPdfPassword(
              activeDoc.name,
              err.code === 'incorrect'
            );
            if (entered === null) return;
            pwd = entered;
            setDocPassword(activeDoc.id, entered);
          } else {
            throw err;
          }
        }
      }

      const outName = `${stripPdfExtension(activeDoc.name)}.docx`;
      downloadBlob(result.blob, outName);
      setDocxSummary(
        `Exported ${outName} (${result.pageCount} pages, ${result.characterCount.toLocaleString()} characters)`
      );
      showToast(`Exported ${outName}`, 'sage');
    } catch (err) {
      console.error(err);
      showToast('PDF → Word export failed', 'coral');
    } finally {
      setIsExportingDocx(false);
    }
  };

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Text Sync"
        title="PDF ↔ Word"
        subtitle="100% client-side text-focused conversion between PDF and .docx / .txt / .md"
        glassClass="glass-violet"
      />

      {/* Explicit Text-Focused Notice */}
      <div className="glass-alabaster rounded-[20px] px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-[#585A62]">
        <Info className="w-4 h-4 text-[#6C5CE7] shrink-0" />
        <span>
          Text-focused client-side conversion: .docx headings (h1–h3), bold, italic, and bullet
          lists are preserved; plain text and .txt keep paragraph structure. Nothing is uploaded.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Word / Text -> PDF */}
        <section className="lg:col-span-7 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6C5CE7]">
                .DOCX / .TXT / .MD → PDF
              </span>
              <h2 className="display-title text-lg font-extrabold text-[#141416]">
                Word or Text to PDF
              </h2>
            </div>

            <input
              ref={wordInputRef}
              type="file"
              accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              className="hidden"
              onChange={(e) => {
                handleUploadWord(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => wordInputRef.current?.click()}
              className="tactile-press min-h-[38px] px-3.5 rounded-full bg-white text-[#141416] border border-[#141416]/12 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .DOCX / .TXT</span>
            </button>
          </div>

          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Document Title"
            className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-4 text-sm font-extrabold text-[#141416]"
          />

          <textarea
            rows={9}
            value={docBody}
            onChange={(e) => {
              setDocBody(e.target.value);
              setWordBlocks(null);
            }}
            placeholder="Upload a .docx / .txt / .md file above or type/paste text here..."
            className="w-full bg-white border border-[#141416]/12 rounded-[18px] p-4 text-sm font-medium text-[#141416] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
          />

          {wordBlocks && (
            <div className="rounded-[16px] px-4 py-3 bg-[#6C5CE7]/10 border border-[#6C5CE7]/25 flex items-center gap-2.5 text-xs font-bold text-[#3F2ABE]">
              <ListOrdered className="w-4 h-4 shrink-0" />
              <span>
                Formatting preserved: {wordBlocks.filter((b) => b.kind.startsWith('heading')).length}{' '}
                headings · {wordBlocks.filter((b) => b.kind === 'listItem').length} list items ·
                bold & italic runs kept in the PDF.
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={isCompilingPdf}
            onClick={handleWordToPdf}
            className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isCompilingPdf ? 'Compiling PDF...' : 'Convert to PDF & Open ↓'}
          </button>
        </section>

        {/* PDF -> Word (.docx) */}
        <section className="lg:col-span-5 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-4">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C9A42]">
              PDF → .DOCX
            </span>
            <h2 className="display-title text-lg font-extrabold text-[#141416]">
              Extract PDF Text to Word
            </h2>
            <p className="text-xs font-medium text-[#585A62] mt-1">
              Extracts selectable text per page using PDF.js and packages a formatted `.docx` file.
            </p>
          </div>

          <div className="rounded-[20px] p-4 bg-white border border-[#141416]/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-[#6C5CE7] shrink-0" />
                <span className="text-xs font-extrabold text-[#141416] truncate">
                  {activeDoc ? activeDoc.name : 'No PDF selected'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openDocPicker('Select PDF for Word Export')}
                className="text-[11px] font-extrabold text-[#6C5CE7] hover:underline shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>

            {docxSummary && (
              <div className="rounded-[12px] p-3 bg-[#72B056]/15 text-[#225014] text-xs font-bold">
                {docxSummary}
              </div>
            )}

            <button
              type="button"
              disabled={isExportingDocx || !activeDoc}
              onClick={handlePdfToDocx}
              className="tactile-press w-full min-h-[46px] rounded-full bg-[#6C5CE7] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45"
            >
              <FileDown className="w-4 h-4" />
              <span>{isExportingDocx ? 'Extracting Text...' : 'Export as .DOCX ↓'}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
