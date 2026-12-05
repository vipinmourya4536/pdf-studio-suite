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
              className={`inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase tracking-wider ${
                darkText ? 'bg-[#141416] text-white' : 'bg-black/25 text-white'
              }`}
            >
              {badge}
            </span>
            <h1 className="display-title text-xl sm:text-2xl font-extrabold mt-1 leading-tight truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs font-semibold opacity-85 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showDocSwitcher && activeDoc && (
            <button
              type="button"
              onClick={() => openDocPicker('Choose PDF for Tool')}
              className={`tactile-press min-h-[40px] px-3.5 rounded-full text-xs font-bold flex items-center gap-2 max-w-[240px] ${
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
    <div className="glass-alabaster rounded-[28px] p-8 text-center space-y-4">
      <p className="text-sm font-extrabold text-[#141416]">
        Select or import a PDF to use {toolName}
      </p>
      <p className="text-xs font-medium text-[#585A62] max-w-md mx-auto">
        All processing runs 100% locally in your browser. Choose a document from your Library,
        import a file, or generate the sample lookbook.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {docs.length > 0 && (
          <button
            type="button"
            onClick={() => openDocPicker(`Choose PDF for ${toolName}`)}
            className="tactile-press min-h-[44px] px-5 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-2"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Choose from Library</span>
          </button>
        )}
        <Link
          href="/import"
          className="tactile-press min-h-[44px] px-5 rounded-full bg-white text-[#141416] border border-[#141416]/12 text-xs font-extrabold flex items-center"
        >
          Import PDF
        </Link>
        <button
          type="button"
          onClick={() => generateSampleDocument(false)}
          className="tactile-press min-h-[44px] px-5 rounded-full bg-[#6C5CE7] text-white text-xs font-extrabold"
        >
          Generate Sample PDF
        </button>
      </div>
    </div>
  );
}
