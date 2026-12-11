'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  FileText,
  MoreHorizontal,
  Pencil,
  Search,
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
import { useScrollAwareDock } from '@/components/studio/FloatingDock';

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

/** ⋯ menu actions for a document row */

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
  const [menuTargetId, setMenuTargetId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  // v2.1 — scroll-aware dock choreography on this scrollable page
  useScrollAwareDock();

  // Close the open ⋯ menu on outside tap / Escape
  useEffect(() => {
    if (!menuTargetId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuTargetId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuTargetId(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuTargetId]);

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
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf,image/*,.docx,.txt,.md"
        multiple
        className="hidden"
        onChange={(e) => {
          e.target.value = '';
        }}
      />

      {/* v2.1 — clean header: no "N DOCUMENTS STORED LOCALLY" clutter */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h1 className="display-title text-[30px] sm:text-[34px] font-semibold text-[#141416] leading-none">
          Library
        </h1>

        <div className="flex items-center gap-2">
          <Link
            href="/import"
            className="tactile-press min-h-[42px] px-4 rounded-full bg-[#141416] text-white text-xs font-semibold flex items-center gap-1.5"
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
          className="glass-alabaster min-h-[46px] px-4 rounded-full text-xs font-semibold text-[#141416] focus:outline-none cursor-pointer"
        >
          <option value="newest">Sort: Newest</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="size">Sort: Size (Largest)</option>
        </select>
      </div>

      {/* v2.1 — Category chips: horizontal scroll + right-edge fade mask so the
          last chip never looks cut off ("Co...") */}
      <div className="chip-fade-mask">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-4 -mx-4 pb-0.5" role="tablist">
          {FILTER_CHIPS.map((chip) => {
            const active = category === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(chip.id)}
                className={`tactile-press min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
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
      </div>

      {/* Document rows */}
      {!isReady ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="frost-card rounded-[20px] h-[72px] animate-pulse" />
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        /* v2.1 — clean minimal empty state */
        <div className="frost-card rounded-[24px] px-6 py-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#141416]">
            {docs.length === 0 ? 'No PDFs yet' : 'No matching PDFs'}
          </p>
          <p className="text-xs font-normal text-[#585A62]">
            {docs.length === 0
              ? 'Import a PDF to get started.'
              : 'Try clearing your search or filter.'}
          </p>
          {docs.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/import"
                className="tactile-press min-h-[44px] px-5 rounded-full bg-[#141416] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-3.5 h-3.5" />
                Import PDF
              </Link>
              <button
                type="button"
                onClick={() => generateSampleDocument(false)}
                className="text-[11px] font-medium text-[#585A62] hover:text-[#141416] underline underline-offset-4 decoration-[#141416]/20 cursor-pointer"
              >
                Load a sample PDF
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredDocs.map((doc) => {
            const menuOpen = menuTargetId === doc.id;
            return (
              /* v2.1 — one compact row: thumb · name + meta · Open · ⋯ menu */
              <article
                key={doc.id}
                className="frost-card rounded-[20px] px-3 py-2.5 flex items-center gap-3"
              >
                <div
                  onClick={() => openInRoute(doc.id, '/studio')}
                  className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <div className="w-10 h-13 min-h-[52px] rounded-[10px] overflow-hidden bg-white border border-[#141416]/10 flex items-center justify-center shrink-0">
                    {doc.thumbnailDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doc.thumbnailDataUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-[#585A62]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold text-[#141416] truncate">
                      {doc.name}
                    </h2>
                    <p className="font-mono tabular-nums text-[11px] font-normal text-[#585A62] truncate">
                      {formatDocSummary(doc)} · {formatDateBadge(doc.updatedAt || doc.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0" ref={menuOpen ? menuWrapRef : undefined}>
                  <button
                    type="button"
                    onClick={() => openInRoute(doc.id, '/studio')}
                    className="tactile-press min-h-[34px] px-3.5 rounded-full bg-[#141416] text-white text-xs font-semibold cursor-pointer"
                  >
                    Open
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMenuTargetId(menuOpen ? null : doc.id)}
                      aria-label={`Actions for ${doc.name}`}
                      aria-expanded={menuOpen}
                      className={`tactile-press w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                        menuOpen
                          ? 'bg-[#141416]/10 text-[#141416]'
                          : 'text-[#585A62] hover:bg-[#141416]/8'
                      }`}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-[calc(100%+6px)] z-30 w-52 rounded-[16px] p-1.5 bg-white border border-[#141416]/10 shadow-[0_18px_44px_rgba(20,20,22,0.18)]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            openInRoute(doc.id, '/page-sorter');
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 cursor-pointer"
                        >
                          Edit & Sort Pages
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            openInRoute(doc.id, '/compress');
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 cursor-pointer"
                        >
                          Compress
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            openInRoute(doc.id, '/watermark');
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 cursor-pointer"
                        >
                          Watermark
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            openInRoute(doc.id, '/protect');
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 cursor-pointer"
                        >
                          Protect / Unlock
                        </button>

                        <div className="h-px bg-[#141416]/8 my-1" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            handleDownload(doc);
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 flex items-center gap-2 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            setRenameTarget(doc);
                            setRenameInput(doc.name);
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#141416] hover:bg-[#141416]/6 flex items-center gap-2 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Rename
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuTargetId(null);
                            setDeleteTarget(doc);
                          }}
                          className="w-full rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[#EB4D4B] hover:bg-[#EB4D4B]/8 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/20 backdrop-blur-[6px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 bg-white">
              <h2 className="display-title text-xl font-semibold text-[#141416] leading-none">
                Rename PDF
              </h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="w-9 h-9 rounded-full bg-[#141416]/8 text-[#141416] flex items-center justify-center"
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
                className="w-full min-h-[46px] bg-white border border-[#141416]/15 rounded-[16px] px-4 text-sm font-medium text-[#141416]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-semibold border border-[#141416]/12"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-semibold"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/20 backdrop-blur-[6px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 bg-white">
              <h2 className="display-title text-xl font-semibold text-[#141416] leading-none">
                Delete PDF
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="w-9 h-9 rounded-full bg-[#141416]/8 text-[#141416] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-sm font-medium text-[#141416] truncate">{deleteTarget.name}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-semibold border border-[#141416]/12"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDocument(deleteTarget.id);
                    setDeleteTarget(null);
                  }}
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#EB4D4B] text-white text-xs font-semibold"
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
