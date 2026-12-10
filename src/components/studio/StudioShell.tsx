'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { ActionsSheet } from './ActionsSheet';
import { DesktopNav } from './DesktopNav';
import { DocPickerSheet } from './DocPickerSheet';
import { FloatingDock } from './FloatingDock';
import { InstallAppPill } from './PwaRegister';
import { PasswordPromptModal } from './PasswordPromptModal';
import { ToolBreadcrumb } from './ToolBreadcrumb';
import { useStudio } from './StudioProvider';

const TOAST_DOT_COLORS: Record<string, string> = {
  coral: 'bg-[#FF6B57]',
  violet: 'bg-[#6C5CE7]',
  gold: 'bg-[#FFBE3D]',
  sage: 'bg-[#72B056]',
  cyan: 'bg-[#38BDF8]',
};

export function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    toasts,
    isActionSheetOpen,
    isGlobalDragging,
    quotaWarning,
    dismissQuotaWarning,
  } = useStudio();

  const isStudioRoute = pathname === '/studio';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh] selection:bg-[#6C5CE7]/20 selection:text-[#141416]">
        {/* Ambient Editorial Alabaster Canvas + Drifting Liquid Aura + 2.5% Grid */}
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="absolute inset-0 bg-[#F4F1EA]" />
          <div
            className="aura-coral absolute -top-28 -left-24 w-[26rem] h-[26rem] sm:w-[34rem] sm:h-[34rem] rounded-full opacity-45 blur-[100px]"
            style={{
              background: 'radial-gradient(circle, #FF6B57 0%, rgba(255, 107, 87, 0) 70%)',
            }}
          />
          <div
            className="aura-gold absolute top-[26%] -right-28 w-[24rem] h-[24rem] sm:w-[32rem] sm:h-[32rem] rounded-full opacity-45 blur-[100px]"
            style={{
              background: 'radial-gradient(circle, #FFBE3D 0%, rgba(255, 190, 61, 0) 70%)',
            }}
          />
          <div
            className="aura-violet absolute -bottom-32 left-[8%] w-[26rem] h-[26rem] sm:w-[36rem] sm:h-[36rem] rounded-full opacity-35 blur-[105px]"
            style={{
              background: 'radial-gradient(circle, #6C5CE7 0%, rgba(108, 92, 231, 0) 70%)',
            }}
          />
          <div
            className="aura-coral absolute bottom-[16%] right-[6%] w-[20rem] h-[20rem] rounded-full opacity-35 blur-[95px]"
            style={{
              background: 'radial-gradient(circle, #38BDF8 0%, rgba(56, 189, 248, 0) 70%)',
            }}
          />
          <div className="absolute inset-0 architectural-grid" />
        </div>

        {/* Sonner-Style Stacked Floating Glass Toasts */}
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-0 right-0 z-50 pointer-events-none h-24"
        >
          <AnimatePresence>
            {toasts.map((toast, idx) => (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: -18, scale: 0.92 }}
                animate={{
                  opacity: idx === 0 ? 1 : idx === 1 ? 0.82 : 0.62,
                  y: idx * 11,
                  scale: 1 - idx * 0.055,
                }}
                exit={{ opacity: 0, y: -16, scale: 0.92 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                style={{ zIndex: 50 - idx }}
                className="absolute top-0 left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-32px)] pointer-events-auto px-4 py-2.5 rounded-full bg-[#141416]/92 text-white backdrop-blur-2xl border border-white/16 shadow-[0_14px_34px_rgba(12,12,14,0.34)] flex items-center gap-2.5 text-xs font-bold"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    TOAST_DOT_COLORS[toast.accent] ?? TOAST_DOT_COLORS.coral
                  }`}
                />
                <span className="truncate">{toast.message}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Global Drag & Drop Glass Overlay */}
        <AnimatePresence>
          {isGlobalDragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#F4F1EA]/80 backdrop-blur-2xl"
            >
              <div className="liquid-card glass-hero-coral max-w-sm w-full rounded-[28px] p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-[20px] bg-white text-[#141416] flex items-center justify-center shadow-lg">
                  <Upload className="w-8 h-8" strokeWidth={2.2} />
                </div>
                <h2 className="display-title text-2xl font-extrabold text-[#141416]">
                  Drop PDF, Word, or Images
                </h2>
                <p className="text-xs font-semibold text-[#141416]/75 mt-2">
                  Processed 100% locally in your browser
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop Liquid-Glass Top Navigation */}
        <DesktopNav />

        {/* Main App Shell with Vaul-Style Background Depth Recession */}
        <div
          id="app-shell"
          className={`relative z-10 min-h-[100dvh] origin-top transition-all duration-400 ${
            isActionSheetOpen
              ? 'scale-[0.965] translate-y-1.5 rounded-[28px] opacity-85 pointer-events-none'
              : ''
          }`}
        >
          <main
            className={`mx-auto w-full transition-[max-width] duration-300 ${
              isStudioRoute
                ? 'max-w-[1360px] px-3 sm:px-6 pt-0 md:pt-20 pb-[calc(112px+env(safe-area-inset-bottom))]'
                : 'max-w-6xl px-4 sm:px-6 lg:px-8 pt-5 md:pt-24 pb-[calc(136px+env(safe-area-inset-bottom))] md:pb-10'
            }`}
          >
            {!isStudioRoute && (
              <div className="flex items-center justify-between gap-3 mb-3">
                <ToolBreadcrumb />
                <div className="hidden md:block">
                  <InstallAppPill />
                </div>
              </div>
            )}

            {!isStudioRoute && (
              <div className="md:hidden mb-3">
                <InstallAppPill />
              </div>
            )}
            {quotaWarning && (
              <div className="mb-4 rounded-[20px] p-3.5 bg-[#EB4D4B]/12 border border-[#EB4D4B]/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs font-bold text-[#93000A]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{quotaWarning}</span>
                </div>
                <button
                  type="button"
                  onClick={dismissQuotaWarning}
                  aria-label="Dismiss storage warning"
                  className="w-7 h-7 rounded-full bg-white/80 text-[#141416] flex items-center justify-center shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {children}
          </main>
        </div>

        <ActionsSheet />
        <DocPickerSheet />
        <PasswordPromptModal />
        <FloatingDock />
      </div>
    </MotionConfig>
  );
}
