'use client';

import React from 'react';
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

export function FloatingDock() {
  const pathname = usePathname();
  const { isActionSheetOpen, toggleActionSheet } = useStudio();
  const activeTab = useActiveMainTab();

  // Studio route mounts its own morphing annotation & reader dock
  const isStudioRoute = pathname === '/studio';
  if (isStudioRoute) return null;

  return (
    <nav
      aria-label="Primary Navigation"
      style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
      className="fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 md:hidden"
    >
      <div className="nav-smoked-dock relative flex items-center gap-1">
        {DOCK_TABS.map(({ id, label, href, Icon }) => {
          const isActive = activeTab === id;

          return (
            <Link
              key={id}
              href={href}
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

      <button
        type="button"
        onClick={toggleActionSheet}
        aria-label="Open Studio Tools"
        aria-expanded={isActionSheetOpen}
        className="detached-plus-orb flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Plus
          className={`w-[26px] h-[26px] text-[#141416] transition-transform duration-300 ${
            isActionSheetOpen ? 'rotate-45' : 'rotate-0'
          }`}
          strokeWidth={2.4}
        />
      </button>
    </nav>
  );
}
