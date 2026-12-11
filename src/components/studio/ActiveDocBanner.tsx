'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FolderOpen, RefreshCw } from 'lucide-react';
import { formatDocSummary } from '@/lib/pdf/format';
import { useStudio } from './StudioProvider';

interface ActiveDocBannerProps {
  badge: string;
  title: string;
  subtitle?: string;
  glassClass: string;
  darkText?: boolean;
  showDocSwitcher?: boolean;
  rightAction?: React.ReactNode;
}

export function ActiveDocBanner({
  badge,
  title,
  subtitle,
  glassClass,
  darkText = false,
  showDocSwitcher = true,
  rightAction,
}: ActiveDocBannerProps) {
  const { activeDoc, openDocPicker } = useStudio();

  return (
    <div
      className={`liquid-card ${glassClass} rounded-[28px] p-2 ${
        darkText ? 'text-[#141416]' : 'text-white'
      }`}
    >
      <div className="rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            aria-label="Back to Home"
            className={`tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              darkText
                ? 'bg-[#141416]/12 hover:bg-[#141416]/20 text-[#141416]'
                : 'bg-black/22 hover:bg-black/32 text-white'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div className="min-w-0">
            <span
              className={`inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-semibold uppercase tracking-wider ${
                darkText ? 'bg-[#141416] text-white' : 'bg-black/25 text-white'
              }`}
            >
              {badge}
            </span>
            <h1 className="display-title text-xl sm:text-2xl font-semibold mt-1 leading-tight truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs font-medium opacity-85 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showDocSwitcher && activeDoc && (
            <button
              type="button"
              onClick={() => openDocPicker('Choose PDF for Tool')}
              className={`tactile-press min-h-[40px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-2 max-w-[240px] ${
                darkText
                  ? 'bg-white/90 text-[#141416] shadow-sm'
                  : 'bg-white/20 hover:bg-white/28 text-white border border-white/25'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{activeDoc.name}</span>
              <span className="font-mono tabular-nums text-[10px] opacity-80 shrink-0 hidden sm:inline">
                ({formatDocSummary(activeDoc)})
              </span>
            </button>
          )}
          {rightAction}
        </div>
      </div>
    </div>
  );
}

export function EmptyActiveDocCard({ toolName }: { toolName: string }) {
  const { docs, openDocPicker, generateSampleDocument } = useStudio();

  return (
    /* v2.1 — clean minimal empty state: primary import action, library
       switcher, and one subtle opt-in "Load a sample PDF" text link. */
    <div className="frost-card rounded-[28px] p-8 text-center space-y-4">
      <p className="text-sm font-semibold text-[#141416]">
        No PDF selected
      </p>
      <p className="text-xs font-normal text-[#585A62] max-w-md mx-auto">
        Choose a document from your Library or import a file to use {toolName}.
        All processing runs 100% locally in your browser.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {docs.length > 0 && (
          <button
            type="button"
            onClick={() => openDocPicker(`Choose PDF for ${toolName}`)}
            className="tactile-press min-h-[44px] px-5 rounded-full bg-[#141416] text-white text-xs font-semibold flex items-center gap-2"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open from Library</span>
          </button>
        )}
        <Link
          href="/import"
          className="tactile-press min-h-[44px] px-5 rounded-full bg-white text-[#141416] border border-[#141416]/12 text-xs font-semibold flex items-center"
        >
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
    </div>
  );
}
