'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  FilePlus2,
  History,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useStudio } from '@/components/studio/StudioProvider';
import { formatDateBadge, formatDocSummary } from '@/lib/pdf/format';
import { HOME_BENTO_IDS, STUDIO_TOOLS } from '@/lib/pdf/tools-registry';

const HERO_STYLES = [
  { cls: 'glass-hero-coral text-[#141416]', darkText: true, dot: 'bg-[#6C5CE7]' },
  { cls: 'glass-hero-violet text-white', darkText: false, dot: 'bg-[#FFBE3D]' },
  { cls: 'glass-hero-gold text-[#141416]', darkText: true, dot: 'bg-[#141416]' },
];

export default function HomePage() {
  const router = useRouter();
  const {
    docs,
    isReady,
    selectDocument,
    generateSampleDocument,
    importFiles,
    openActionSheet,
  } = useStudio();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const recentDocs = docs.slice(0, 6);
  const bentoTools = HOME_BENTO_IDS.map((id) =>
    STUDIO_TOOLS.find((t) => t.id === id)
  ).filter((t): t is NonNullable<typeof t> => Boolean(t));

  const handleOpenRecent = async (docId: string) => {
    await selectDocument(docId);
    router.push('/studio');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#141416]/8 text-[#585A62] text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            100% Local · Privacy-First
          </span>
          <h1 className="display-title text-[30px] sm:text-[36px] font-extrabold text-[#141416] leading-none">
            PDF Studio
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf,image/*,.docx,.txt,.md"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (e.target.files?.length) {
                await importFiles(e.target.files, { autoOpenFirst: true });
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="tactile-press min-h-[42px] px-4 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-2 shadow-md cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>

          <Link
            href="/create"
            className="tactile-press glass-alabaster min-h-[42px] px-3.5 rounded-full text-[#141416] text-xs font-extrabold hidden sm:flex items-center gap-1.5 hover:bg-white"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Create</span>
          </Link>

          <Link
            href="/library"
            aria-label="History and Library"
            title="History & All PDFs"
            className="tactile-press glass-alabaster w-11 h-11 rounded-full text-[#141416] flex items-center justify-center hover:bg-white"
          >
            <History className="w-5 h-5" />
          </Link>
        </div>
      </header>

      {/* Recent Documents Deck: Horizontal Swipe on Mobile, 3-Column Bento Deck on Desktop */}
      <section aria-label="Recent Documents" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#585A62]">
            Recent Workspace
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => generateSampleDocument(false)}
              className="text-[11px] font-bold text-[#6C5CE7] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>+ Sample PDF</span>
            </button>
            <Link
              href="/library"
              className="text-[11px] font-bold text-[#585A62] hover:text-[#141416] flex items-center gap-1"
            >
              <span>All History</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {!isReady ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`glass-alabaster rounded-[28px] h-[168px] animate-pulse ${
                  i > 0 ? 'hidden md:block' : ''
                }`}
              />
            ))}
          </div>
        ) : recentDocs.length === 0 ? (
          <div className="liquid-card glass-hero-coral rounded-[28px] p-2 text-[#141416] relative overflow-hidden">
            <div className="absolute inset-0 card-hairline-grid pointer-events-none" />
            <div className="relative z-10 rounded-[20px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[12px] text-[11px] font-extrabold uppercase bg-white/88 text-[#141416]">
                  Empty Workspace
                </span>
                <h2 className="display-title text-2xl font-extrabold mt-3">
                  Import or Create a PDF
                </h2>
                <p className="text-xs font-semibold opacity-80 mt-1">
                  Drop files anywhere or generate our interactive 3-page Lookbook.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => generateSampleDocument(true)}
                  className="tactile-press min-h-[44px] px-5 rounded-full bg-[#141416] text-white text-xs font-extrabold cursor-pointer"
                >
                  Open Sample Lookbook
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar rounded-[28px] md:rounded-none pb-1">
            {recentDocs.map((doc, idx) => {
              const style = HERO_STYLES[idx % HERO_STYLES.length];
              const statusTag =
                idx === 0
                  ? doc.category === 'edited'
                    ? 'Recently Edited'
                    : 'Active PDF'
                  : doc.category.toUpperCase();

              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => handleOpenRecent(doc.id)}
                  className={`liquid-card tactile-press ${style.cls} w-[88%] sm:w-[70%] md:w-full shrink-0 snap-center relative overflow-hidden rounded-[28px] p-2 text-left cursor-pointer`}
                >
                  <div className="absolute inset-0 card-hairline-grid pointer-events-none" />
                  <div className="relative z-10 rounded-[20px] p-4 flex flex-col justify-between min-h-[164px]">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[12px] text-[10px] font-extrabold uppercase tracking-wider ${
                          style.darkText
                            ? 'bg-white/88 text-[#141416]'
                            : 'bg-black/28 text-white'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        {statusTag}
                      </span>

                      <span
                        className={`font-mono tabular-nums text-[11px] font-bold px-2.5 py-1 rounded-[12px] ${
                          style.darkText
                            ? 'bg-[#141416]/12 text-[#141416]'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {formatDocSummary(doc)}
                      </span>
                    </div>

                    <div className="mt-5 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="display-title text-xl font-extrabold leading-tight line-clamp-2">
                          {doc.name}
                        </h3>
                        <p className="font-mono tabular-nums text-[11px] font-bold opacity-75 mt-1.5">
                          {formatDateBadge(doc.updatedAt || doc.createdAt)}
                        </p>
                      </div>

                      {doc.thumbnailDataUrl && (
                        <div className="w-11 h-14 rounded-[10px] overflow-hidden bg-white shadow-md ring-1 ring-black/10 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={doc.thumbnailDataUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Jewel-Toned Bento Tool Grid: 2x4 on Mobile, 4x2 on Desktop */}
      <section aria-label="PDF Studio Tools" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#585A62]">
            PDF Workbench
          </h2>
          <button
            type="button"
            onClick={openActionSheet}
            className="text-[11px] font-bold text-[#585A62] hover:text-[#141416] cursor-pointer"
          >
            View All 14 Tools →
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {bentoTools.map((tool) => (
            <Link
              key={tool.id}
              href={tool.href}
              className={`liquid-card tactile-press ${tool.glassClass} rounded-[28px] p-2 text-left ${
                tool.darkText ? 'text-[#141416]' : 'text-white'
              }`}
            >
              <div className="rounded-[20px] p-4 flex flex-col justify-between min-h-[126px]">
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`px-2.5 py-1 rounded-[12px] text-[10px] font-extrabold uppercase ${
                      tool.darkText
                        ? 'bg-[#141416] text-white'
                        : 'bg-[#141416]/28 text-white'
                    }`}
                  >
                    {tool.badge}
                  </span>
                </div>
                <div className="mt-4">
                  <h3 className="display-title text-lg font-extrabold leading-tight">
                    {tool.shortTitle}
                  </h3>
                  <p className="text-[11px] font-semibold opacity-85 mt-1 line-clamp-1">
                    {tool.description}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Secondary Utility Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          href="/protect"
          className="liquid-card tactile-press glass-obsidian rounded-[24px] p-4 text-white flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFBE3D]">
              AES-256 Security
            </span>
            <h3 className="display-title text-base font-extrabold mt-0.5">
              Protect / Unlock PDF
            </h3>
          </div>
          <ArrowRight className="w-4 h-4 opacity-80" />
        </Link>

        <Link
          href="/extract-images"
          className="liquid-card tactile-press glass-obsidian rounded-[24px] p-4 text-white flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFBE3D]">
              Deep Inspection
            </span>
            <h3 className="display-title text-base font-extrabold mt-0.5">
              Extract Embedded Images
            </h3>
          </div>
          <ArrowRight className="w-4 h-4 opacity-80" />
        </Link>

        <Link
          href="/import"
          className="glass-alabaster tactile-press rounded-[24px] p-4 text-[#141416] flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3F2ABE]">
              Drag & Drop
            </span>
            <h3 className="display-title text-base font-extrabold mt-0.5">
              Import PDF, Word or Images
            </h3>
          </div>
          <ArrowRight className="w-4 h-4 opacity-70" />
        </Link>
      </section>
    </div>
  );
}
