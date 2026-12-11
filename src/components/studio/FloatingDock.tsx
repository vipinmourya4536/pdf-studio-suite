'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, FolderOpen, Home, Plus } from 'lucide-react';
import { useStudio } from './StudioProvider';

const DOCK_TABS = [
  { id: 'home', label: 'Home', href: '/', Icon: Home },
  { id: 'library', label: 'Library', href: '/library', Icon: FolderOpen },
  { id: 'studio', label: 'Studio', href: '/studio', Icon: Eye },
] as const;

/**
 * Which main tab (if any) is truthfully active on this route.
 * Tool routes intentionally highlight NOTHING so the dock never lies.
 */
export function useActiveMainTab(): 'home' | 'library' | 'studio' | null {
  const pathname = usePathname();
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/library')) return 'library';
  if (pathname === '/studio') return 'studio';
  return null;
}

const EASE_IOS = [0.32, 0.72, 0, 1] as const;
const DOCK_TRANSITION = { duration: 0.32, ease: EASE_IOS };

/**
 * v2.1 — YouTube-style scroll-aware dock behaviour for scrollable pages.
 * Dock rests visible; hides on a decisive fast downward scroll; glides back
 * in on any upward scroll or when near the top.
 */
export function useScrollAwareDock() {
  const { setIsMainDockRevealed } = useStudio();
  const lastYRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    lastYRef.current = window.scrollY;
    lastTimeRef.current = performance.now();
    setIsMainDockRevealed(true);

    const onScroll = () => {
      const y = window.scrollY;
      const now = performance.now();
      const dt = Math.max(1, now - lastTimeRef.current);
      const dy = y - lastYRef.current;
      const velocity = dy / dt; // px per ms

      if (y < 24) {
        setIsMainDockRevealed(true);
      } else if (dy > 6 && velocity > 0.35) {
        // fast downward scroll → tuck the dock away
        setIsMainDockRevealed(false);
      } else if (dy < -4) {
        // upward scroll → reveal
        setIsMainDockRevealed(true);
      }

      lastYRef.current = y;
      lastTimeRef.current = now;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function FloatingDock() {
  const pathname = usePathname();
  const { isActionSheetOpen, toggleActionSheet, isMainDockRevealed } = useStudio();
  const activeTab = useActiveMainTab();

  // v2.1 — on /studio the dock no longer hard-vanishes (return null). It
  // slides down out of view while reading, and slides back up when revealed,
  // letting the Studio editing bar stack right above it (YouTube pattern).
  const isStudioRoute = pathname === '/studio';

  return (
    <motion.nav
      aria-label="Primary Navigation"
      aria-hidden={!isMainDockRevealed}
      initial={false}
      animate={{
        y: isMainDockRevealed ? 0 : '130%',
        opacity: isMainDockRevealed ? 1 : 0,
      }}
      transition={DOCK_TRANSITION}
      style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
      className={`fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 md:hidden ${
        isMainDockRevealed ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div
        className={`nav-smoked-dock relative flex items-center gap-1 transition-opacity ${
          isMainDockRevealed ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {DOCK_TABS.map(({ id, label, href, Icon }) => {
          const isActive = activeTab === id;

          return (
            <Link
              key={id}
              href={href}
              tabIndex={isMainDockRevealed ? 0 : -1}
              className={`relative z-10 h-[54px] min-w-[78px] px-4 sm:px-5 rounded-full flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold leading-none transition-colors active:scale-95 ${
                isActive ? 'text-white' : 'text-white/58 hover:text-white/85'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="dock-active-capsule"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/16 border border-white/24 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32),0_4px_12px_rgba(0,0,0,0.22)]"
                  aria-hidden="true"
                />
              )}
              <Icon className="relative z-10 w-[20px] h-[20px] shrink-0" strokeWidth={2.1} />
              <span className="relative z-10">{label}</span>
            </Link>
          );
        })}
      </div>

      {/* On the Studio route the main dock leaves room for the editing bar
          above it; the + orb stays reachable on every other route. */}
      {!isStudioRoute && (
        <button
          type="button"
          onClick={toggleActionSheet}
          tabIndex={isMainDockRevealed ? 0 : -1}
          aria-label="Open Studio Tools"
          aria-expanded={isActionSheetOpen}
          className={`detached-plus-orb flex items-center justify-center shrink-0 cursor-pointer transition-opacity ${
            isMainDockRevealed ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Plus
            className={`w-[26px] h-[26px] text-[#141416] transition-transform duration-300 ${
              isActionSheetOpen ? 'rotate-45' : 'rotate-0'
            }`}
            strokeWidth={2.4}
          />
        </button>
      )}
    </motion.nav>
  );
}
