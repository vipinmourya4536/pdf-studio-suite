'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  FilePlus2,
  History,
  Upload,
} from 'lucide-react';
import { useStudio } from '@/components/studio/StudioProvider';
import { formatDateBadge } from '@/lib/pdf/format';
import { HOME_BENTO_IDS, STUDIO_TOOLS, toolVisual } from '@/lib/pdf/tools-registry';
import { useScrollAwareDock } from '@/components/studio/FloatingDock';

export default function HomePage() {
  const router = useRouter();
  const {
    docs,
    isReady,
    selectDocument,
    generateSampleDocument,
    importFiles,
  } = useStudio();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // v2.1 — scroll-aware dock choreography on this scrollable page
  useScrollAwareDock();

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
        <h1 className="display-title text-[30px] sm:text-[36px] font-semibold text-[#141416] leading-none">
          PDF Studio
        </h1>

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
            className="tactile-press min-h-[42px] px-4 rounded-full bg-[#141416] text-white text-xs font-semibold flex items-center gap-2 shadow-md cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>

          <Link
            href="/create"
            className="tactile-press glass-alabaster min-h-[42px] px-3.5 rounded-full text-[#141416] text-xs font-semibold hidden sm:flex items-center gap-1.5 hover:bg-white"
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

      {/* Recent Documents: horizontal swipe on mobile with clean edge padding */}
      <section aria-label="Recent Documents" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#585A62]">
            Recent
          </h2>
          {recentDocs.length > 0 && (
            <Link
              href="/library"
              className="text-[11px] font-medium text-[#585A62] hover:text-[#141416] flex items-center gap-1"
            >
              <span>See all</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>

        {!isReady ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`frost-card rounded-[24px] h-[96px] animate-pulse ${
                  i > 0 ? 'hidden md:block' : ''
                }`}
              />
            ))}
          </div>
        ) : recentDocs.length === 0 ? (
          /* v2.1 — clean minimal empty state; no dummy PDFs are ever seeded.
             One subtle secondary "Load a sample PDF" link, opt-in only. */
          <div className="frost-card rounded-[24px] px-6 py-8 flex flex-col items-center text-center">
            <p className="text-sm font-semibold text-[#141416]">No PDFs yet</p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="tactile-press min-h-[44px] px-5 rounded-full bg-[#141416] text-white text-xs font-semibold cursor-pointer"
              >
                Import PDF
              </button>
              <button
                type="button"
                onClick={() => generateSampleDocument(false)}
                className="text-[11px] font-medium text-[#585A62] hover:text-[#141416] underline underline-offset-4 decoration-[#141416]/20 cursor-pointer"
              >
                Load a sample PDF
              </button>
            </div>
          </div>
        ) : (
          <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar px-4 -mx-4 md:px-0 md:mx-0 pb-1">
            {recentDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => handleOpenRecent(doc.id)}
                className="frost-card tactile-press w-[82%] sm:w-[64%] md:w-full shrink-0 snap-center rounded-[24px] px-4 py-3.5 flex items-center gap-3.5 text-left cursor-pointer"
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
                    <FilePlus2 className="w-4 h-4 text-[#585A62]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {/* v2.1 — clean single-line truncated filename, no clipping */}
                  <h3 className="text-sm font-semibold text-[#141416] truncate">
                    {doc.name}
                  </h3>
                  <p className="font-mono tabular-nums text-[11px] font-normal text-[#585A62] mt-0.5 truncate">
                    {formatDateBadge(doc.updatedAt || doc.createdAt)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Minimal Frosted-Glass Bento Tool Grid: Icon + short title only */}
      <section aria-label="PDF Studio Tools" className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#585A62] px-1">
          Tools
        </h2>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {bentoTools.map((tool) => {
            const { Icon, frostTint, pillCls } = toolVisual(tool.id);
            return (
              <Link
                key={tool.id}
                href={tool.href}
                className={`frost-card tactile-press ${frostTint} rounded-[24px] px-4 py-5 min-h-[104px] flex flex-col items-start justify-between text-left`}
              >
                <span className={`frost-icon-pill ${pillCls}`}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={2.1} />
                </span>
                {/* v2.1 — Icon + short 1–2 word title only, font-semibold */}
                <span className="text-sm font-semibold text-[#141416] leading-tight">
                  {tool.shortTitle}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Secondary Utility Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          href="/protect"
          className="frost-card frost-tint-obsidian tactile-press rounded-[24px] p-4 flex items-center justify-between"
        >
          <span className="text-sm font-semibold text-[#141416]">
            Protect / Unlock PDF
          </span>
          <ArrowRight className="w-4 h-4 text-[#585A62]" />
        </Link>

        <Link
          href="/extract-images"
          className="frost-card frost-tint-sage tactile-press rounded-[24px] p-4 flex items-center justify-between"
        >
          <span className="text-sm font-semibold text-[#141416]">
            Extract Embedded Images
          </span>
          <ArrowRight className="w-4 h-4 text-[#585A62]" />
        </Link>

        <Link
          href="/import"
          className="frost-card frost-tint-coral tactile-press rounded-[24px] p-4 flex items-center justify-between"
        >
          <span className="text-sm font-semibold text-[#141416]">
            Import PDF, Word or Images
          </span>
          <ArrowRight className="w-4 h-4 text-[#585A62]" />
        </Link>
      </section>
    </div>
  );
}
