'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  FileText,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudio } from '@/components/studio/StudioProvider';
import {
  downloadBytesAsPdf,
  formatDateBadge,
  formatDocSummary,
} from '@/lib/pdf/format';
import type { DocumentCategory, PdfDocumentMeta } from '@/lib/pdf/types';

type FilterCategory = 'all' | DocumentCategory;
type SortKey = 'newest' | 'name' | 'size';

const FILTER_CHIPS: { id: FilterCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'imported', label: 'Imported' },
  { id: 'created', label: 'Created' },
  { id: 'edited', label: 'Edited' },
  { id: 'compressed', label: 'Compressed' },
  { id: 'merged', label: 'Merged' },
  { id: 'watermarked', label: 'Watermarked' },
  { id: 'protected', label: 'Protected' },
];

const CATEGORY_BADGES: Record<DocumentCategory, { label: string; cls: string }> = {
  imported: { label: 'Imported', cls: 'bg-[#38BDF8]/20 text-[#004C75]' },
  created: { label: 'Created', cls: 'bg-[#FFBE3D]/35 text-[#141416]' },
  edited: { label: 'Edited', cls: 'bg-[#FF6B57]/20 text-[#93000A]' },
  compressed: { label: 'Compressed', cls: 'bg-[#72B056]/25 text-[#225014]' },
  merged: { label: 'Merged', cls: 'bg-[#6C5CE7]/15 text-[#3F2ABE]' },
  watermarked: { label: 'Watermarked', cls: 'bg-[#FF6B57]/25 text-[#610002]' },
  protected: { label: 'Protected', cls: 'bg-[#141416]/12 text-[#141416]' },
};

export default function LibraryPage() {
  const router = useRouter();
  const {
    docs,
    isReady,
    selectDocument,
    loadDocBytes,
    renameDocument,
    deleteDocument,
    generateSampleDocument,
    showToast,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FilterCategory>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [renameTarget, setRenameTarget] = useState<PdfDocumentMeta | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PdfDocumentMeta | null>(null);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q)) return false;
      if (category !== 'all' && d.category !== category) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'size') {
      sorted.sort((a, b) => b.size - a.size);
    } else {
      sorted.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    }
    return sorted;
  }, [docs, query, category, sortBy]);

  const openInRoute = async (docId: string, href: string) => {
    await selectDocument(docId);
    router.push(href);
  };

  const handleDownload = async (doc: PdfDocumentMeta) => {
    const bytes = await loadDocBytes(doc.id);
    if (!bytes) {
      showToast('Could not read PDF binary', 'coral');
      return;
    }
    downloadBytesAsPdf(bytes, doc.name);
    showToast(`Downloaded ${doc.name}`, 'sage');
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <span className="font-mono tabular-nums text-[11px] font-bold text-[#585A62]">
            {docs.length} {docs.length === 1 ? 'DOCUMENT' : 'DOCUMENTS'} STORED LOCALLY
          </span>
          <h1 className="display-title text-[30px] sm:text-[34px] font-extrabold text-[#141416] leading-none mt-1">
            Library
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => generateSampleDocument(false)}
            className="tactile-press glass-alabaster min-h-[42px] px-4 rounded-full text-xs font-extrabold text-[#141416] flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#6C5CE7]" />
            <span>+ Sample PDF</span>
          </button>
          <Link
            href="/import"
            className="tactile-press min-h-[42px] px-4 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </Link>
        </div>
      </header>

      {/* Search + Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#585A62] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search PDFs by filename..."
            className="glass-alabaster w-full min-h-[46px] pl-11 pr-4 rounded-full text-sm font-medium text-[#141416] placeholder-[#585A62] focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]/35"
          />
        </div>

        <select
          aria-label="Sort documents"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="glass-alabaster min-h-[46px] px-4 rounded-full text-xs font-extrabold text-[#141416] focus:outline-none cursor-pointer"
        >
          <option value="newest">Sort: Newest</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="size">Sort: Size (Largest)</option>
        </select>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="tablist">
        {FILTER_CHIPS.map((chip) => {
          const active = category === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(chip.id)}
              className={`tactile-press min-h-[40px] px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#141416] text-white shadow-sm'
                  : 'glass-alabaster text-[#141416] hover:bg-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Document Cards Grid */}
      {!isReady ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="glass-alabaster rounded-[28px] h-44 animate-pulse" />
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="glass-alabaster rounded-[28px] p-10 text-center space-y-3">
          <p className="text-sm font-extrabold text-[#141416]">No matching PDFs</p>
          <p className="text-xs font-medium text-[#585A62]">
            Try clearing your search or import a new PDF document.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredDocs.map((doc) => {
            const badge = CATEGORY_BADGES[doc.category] ?? CATEGORY_BADGES.imported;
            return (
              <article
                key={doc.id}
                className="glass-alabaster rounded-[28px] p-2 flex flex-col justify-between"
              >
                <div className="rounded-[20px] p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <div
                    onClick={() => openInRoute(doc.id, '/studio')}
                    className="flex items-start gap-3 cursor-pointer"
                  >
                    <div className="w-12 h-16 rounded-[12px] overflow-hidden bg-white border border-[#141416]/10 flex items-center justify-center shrink-0">
                      {doc.thumbnailDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={doc.thumbnailDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-[#585A62]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-[10px] text-[10px] font-extrabold uppercase ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#585A62]">
                          {formatDocSummary(doc)}
                        </span>
                      </div>
                      <h2 className="text-sm font-extrabold text-[#141416] truncate">
                        {doc.name}
                      </h2>
                      <p className="font-mono tabular-nums text-[11px] font-semibold text-[#585A62] mt-1">
                        {formatDateBadge(doc.updatedAt || doc.createdAt)}
                      </p>
                    </div>
                  </div>

                  {/* Quick Tool Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#141416]/8">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openInRoute(doc.id, '/studio')}
                        className="tactile-press min-h-[36px] px-3 rounded-[12px] bg-[#141416] text-white text-xs font-bold cursor-pointer"
                      >
                        Read
                      </button>
                      <button
                        type="button"
                        onClick={() => openInRoute(doc.id, '/page-sorter')}
                        className="tactile-press min-h-[36px] px-3 rounded-[12px] bg-[#6C5CE7] text-white text-xs font-bold cursor-pointer"
                      >
                        Sort
                      </button>
                      <select
                        aria-label={`Open ${doc.name} in tool`}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            openInRoute(doc.id, e.target.value);
                          }
                        }}
                        className="min-h-[36px] px-2 rounded-[12px] bg-white border border-[#141416]/10 text-[11px] font-bold text-[#141416] cursor-pointer"
                      >
                        <option value="" disabled>
                          Tools…
                        </option>
                        <option value="/compress">Compress</option>
                        <option value="/watermark">Watermark</option>
                        <option value="/protect">Protect / Unlock</option>
                        <option value="/extract-pages">Extract Pages</option>
                        <option value="/delete-pages">Delete Pages</option>
                        <option value="/pdf-to-image">PDF → Image</option>
                        <option value="/extract-images">Extract Images</option>
                        <option value="/pdf-word">PDF → Word</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownload(doc)}
                        aria-label={`Download ${doc.name}`}
                        title="Download PDF"
                        className="tactile-press w-9 h-9 rounded-[12px] bg-white text-[#141416] border border-[#141416]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenameTarget(doc);
                          setRenameInput(doc.name);
                        }}
                        aria-label={`Rename ${doc.name}`}
                        title="Rename"
                        className="tactile-press w-9 h-9 rounded-[12px] bg-white text-[#141416] border border-[#141416]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(doc)}
                        aria-label={`Delete ${doc.name}`}
                        title="Delete"
                        className="tactile-press w-9 h-9 rounded-[12px] bg-white text-[#EB4D4B] border border-[#EB4D4B]/20 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-obsidian text-white">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase mb-1 bg-[#F4F1EA] text-[#141416]">
                  Library
                </span>
                <h2 className="display-title text-xl font-extrabold leading-none">Rename PDF</h2>
              </div>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await renameDocument(renameTarget.id, renameInput);
                setRenameTarget(null);
              }}
              className="p-4 space-y-4"
            >
              <input
                type="text"
                autoFocus
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                className="w-full min-h-[46px] bg-white border border-[#141416]/15 rounded-[16px] px-4 text-sm font-bold text-[#141416]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-coral text-white">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase mb-1 bg-black/25 text-white">
                  Library
                </span>
                <h2 className="display-title text-xl font-extrabold leading-none">Delete PDF</h2>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-sm font-bold text-[#141416] truncate">{deleteTarget.name}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDocument(deleteTarget.id);
                    setDeleteTarget(null);
                  }}
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#EB4D4B] text-white text-xs font-bold"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
