'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { STUDIO_TOOLS } from '@/lib/pdf/tools-registry';

/**
 * Clean "Back / Tool Title" breadcrumb header shown on tool routes (non Home,
 * non Library, non Studio). Dock tabs stay neutral on these routes — this
 * header carries the navigation context instead of a false active capsule.
 */
export function ToolBreadcrumb({ className = '' }: { className?: string }) {
  const pathname = usePathname();

  // Only real tool routes get the breadcrumb — never Home/Library/Studio
  const isMainRoute =
    pathname === '/' || pathname.startsWith('/library') || pathname === '/studio';
  const tool = STUDIO_TOOLS.find((t) => t.href === pathname);
  if (isMainRoute || !tool) return null;

  return (
    <header
      className={`hidden md:flex items-center gap-2.5 mb-1 ${className}`}
      aria-label="Tool breadcrumb"
    >
      <Link
        href="/"
        aria-label="Back to Home"
        className="tactile-press h-9 px-3.5 rounded-full glass-alabaster text-[#141416] text-xs font-extrabold flex items-center gap-1.5 shrink-0"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Back</span>
      </Link>
      <span className="text-[#141416]/30 text-xs font-bold shrink-0">/</span>
      <h1 className="display-title text-sm font-extrabold text-[#141416] truncate">
        {tool.title}
      </h1>
      <span className="px-2 py-0.5 rounded-[12px] bg-[#141416]/8 text-[#585A62] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
        {tool.badge}
      </span>
    </header>
  );
}
