'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, FolderOpen, Home, Plus } from 'lucide-react';
import { useStudio } from './StudioProvider';
import { useActiveMainTab } from './FloatingDock';

const NAV_TABS = [
  { id: 'home', label: 'Home', href: '/', Icon: Home },
  { id: 'library', label: 'Library', href: '/library', Icon: FolderOpen },
  { id: 'studio', label: 'Studio', href: '/studio', Icon: Eye },
] as const;

/**
 * Desktop (>= 768px) liquid-glass top navigation bar.
 * Tool routes highlight no tab — the breadcrumb header carries context instead.
 */
export function DesktopNav() {
  const pathname = usePathname();
  const { isActionSheetOpen, toggleActionSheet } = useStudio();
  const activeTab = useActiveMainTab();

  // The Studio route renders its own reader topbar with full controls
  if (pathname === '/studio') return null;

  return (
    <nav
      aria-label="Primary Navigation"
      className="hidden md:flex fixed top-4 left-1/2 -translate-x-1/2 z-40 items-center gap-3"
      style={{
        paddingLeft: 'max(0px, env(safe-area-inset-left))',
        paddingRight: 'max(0px, env(safe-area-inset-right))',
      }}
    >
      <div className="desktop-nav flex items-center gap-1.5">
        {NAV_TABS.map(({ id, label, href, Icon }) => {
          const isActive = activeTab === id;
          return (
            <Link
              key={id}
              href={href}
              className={`relative z-10 h-11 min-w-[92px] px-4 rounded-full flex items-center justify-center gap-2 text-xs font-bold transition-colors ${
                isActive ? 'text-white' : 'text-[#141416]/70 hover:text-[#141416]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="desktop-nav-active"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-[#141416] shadow-[0_6px_18px_rgba(20,20,22,0.3)]"
                  aria-hidden="true"
                />
              )}
              <Icon className="relative z-10 w-4 h-4 shrink-0" strokeWidth={2.2} />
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
        className="tactile-press h-11 px-4 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-[0_10px_26px_rgba(20,20,22,0.28)] cursor-pointer"
      >
        <Plus
          className={`w-4 h-4 transition-transform duration-300 ${
            isActionSheetOpen ? 'rotate-45' : 'rotate-0'
          }`}
          strokeWidth={2.4}
        />
        <span>Tools</span>
      </button>
    </nav>
  );
}
