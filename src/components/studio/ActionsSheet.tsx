'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { STUDIO_TOOLS } from '@/lib/pdf/tools-registry';
import { useStudio } from './StudioProvider';

export function ActionsSheet() {
  const router = useRouter();
  const { isActionSheetOpen, closeActionSheet } = useStudio();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isActionSheetOpen) {
        closeActionSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActionSheetOpen, closeActionSheet]);

  // 14 tools: 12 in the grid, 2 banner rows
  const gridTools = STUDIO_TOOLS.slice(0, 12);
  const bannerTools = STUDIO_TOOLS.slice(12);

  const navigateToTool = (href: string) => {
    closeActionSheet();
    router.push(href);
  };

  return (
    <AnimatePresence>
      {isActionSheetOpen && (
        <>
          <motion.div
            key="actions-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            onClick={closeActionSheet}
            className="fixed inset-0 z-40 bg-[#141416]/32 backdrop-blur-md"
          />

          <motion.aside
            key="actions-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="All PDF Tools"
            initial={{ opacity: 0, y: 120 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 120 }}
            transition={{ duration: 0.38, ease: [0.32, 0.72, 0, 1] }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 85 || info.velocity.y > 380) {
                closeActionSheet();
              }
            }}
            style={{ bottom: 'calc(104px + env(safe-area-inset-bottom, 0px))' }}
            className="fixed left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-[520px]"
          >
            <div className="rounded-[28px] p-2 bg-[#F4F1EA]/94 backdrop-blur-2xl border border-white/90 shadow-[0_28px_64px_rgba(20,20,22,0.34)]">
              <div className="rounded-[20px] p-3 sm:p-3.5 space-y-2.5">
                <div className="pt-0.5 pb-0.5 flex flex-col items-center cursor-grab active:cursor-grabbing touch-none">
                  <div className="w-10 h-1.5 rounded-full bg-[#141416]/20" />
                </div>

                <div className="flex items-center justify-between px-1">
                  <h2 className="display-title text-base font-extrabold text-[#141416]">
                    Studio Tools
                  </h2>
                  <button
                    type="button"
                    onClick={closeActionSheet}
                    aria-label="Close Studio Tools"
                    className="tactile-press w-9 h-9 rounded-full bg-[#141416]/8 hover:bg-[#141416]/14 text-[#141416] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {gridTools.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => navigateToTool(tool.href)}
                      className={`liquid-card tactile-press ${tool.glassClass} rounded-[18px] p-3 text-left flex flex-col justify-between min-h-[72px] cursor-pointer ${
                        tool.darkText ? 'text-[#141416]' : 'text-white'
                      }`}
                    >
                      <span
                        className={`self-start px-1.5 py-0.5 rounded-[8px] text-[9px] font-extrabold uppercase tracking-wider ${
                          tool.darkText
                            ? 'bg-[#141416]/14 text-[#141416]'
                            : 'bg-black/22 text-white/95'
                        }`}
                      >
                        {tool.badge}
                      </span>
                      <span className="text-xs font-extrabold leading-tight mt-2">
                        {tool.shortTitle}
                      </span>
                    </button>
                  ))}
                </div>

                {bannerTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => navigateToTool(tool.href)}
                    className={`liquid-card tactile-press ${tool.glassClass} w-full rounded-[18px] px-3.5 py-3 text-left text-white flex items-center justify-between cursor-pointer`}
                  >
                    <span className="text-xs font-extrabold">{tool.title}</span>
                    <span className="px-2 py-0.5 rounded-[8px] bg-black/22 text-[10px] font-extrabold uppercase">
                      {tool.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
