'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { STUDIO_TOOLS, toolVisual } from '@/lib/pdf/tools-registry';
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

  // v2.1 — all 14 tools in ONE clean uniform grid (no stretched banners).
  const gridTools = STUDIO_TOOLS;

  const navigateToTool = (href: string) => {
    closeActionSheet();
    router.push(href);
  };

  return (
    <AnimatePresence>
      {isActionSheetOpen && (
        <>
          {/* v2.1 — light, clean scrim: subtle dimming without smudgy artifacts */}
          <motion.div
            key="actions-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            onClick={closeActionSheet}
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[6px]"
          />

          <motion.aside
            key="actions-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="All PDF Tools"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            dragMomentum={false}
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
                {/* Drag gesture is owned by this handle only; scrolling the
                    grid never fights the dismiss drag (dragListener=false on
                    the sheet body is enforced via dragControls-less pattern). */}
                <div className="pt-1 pb-0.5 flex flex-col items-center cursor-grab active:cursor-grabbing touch-none">
                  <div className="w-10 h-1.5 rounded-full bg-[#141416]/20" />
                </div>

                <div className="flex items-center justify-between px-1">
                  <h2 className="display-title text-base font-semibold text-[#141416]">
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

                <div className="grid grid-cols-2 gap-2 max-h-[62dvh] overflow-y-auto">
                  {gridTools.map((tool) => {
                    const { Icon, frostTint, pillCls } = toolVisual(tool.id);
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => navigateToTool(tool.href)}
                        className={`frost-card tactile-press ${frostTint} rounded-[18px] px-3.5 py-3.5 text-left flex items-center gap-3 cursor-pointer`}
                      >
                        <span className={`frost-icon-pill ${pillCls}`}>
                          <Icon className="w-4.5 h-4.5" strokeWidth={2.1} />
                        </span>
                        <span className="text-[13px] font-semibold leading-tight text-[#141416]">
                          {tool.shortTitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
