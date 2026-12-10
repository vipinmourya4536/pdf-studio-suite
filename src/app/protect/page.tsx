'use client';

import React, { useState } from 'react';
import { Lock, LockOpen, ShieldCheck } from 'lucide-react';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf, formatFileSize } from '@/lib/pdf/format';
import {
  protectPdfWithPassword,
  unlockPdfWithPassword,
} from '@/lib/pdf/pdflib-ops';

type ProtectMode = 'protect' | 'unlock';

export default function ProtectPage() {
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    saveNewDocument,
    openDocPicker,
    showToast,
  } = useStudio();

  const [mode, setMode] = useState<ProtectMode>('protect');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [isWorking, setIsWorking] = useState(false);

  const handleProtect = async () => {
    if (!activeDoc || !activeDocBytes) return;
    if (password.length < 4) {
      showToast('Choose a password with at least 4 characters', 'gold');
      return;
    }
    if (password !== confirmPassword) {
      showToast('Passwords do not match', 'coral');
      return;
    }

    setIsWorking(true);
    try {
      const outBytes = await protectPdfWithPassword(activeDocBytes, {
        userPassword: password,
        allowPrinting,
      });
      const outName = `protected_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'protected',
        bytes: outBytes,
        pageCount: activeDoc.pageCount,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Encrypted ${outName} (AES-256)`, 'sage');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error ? err.message : 'Encryption failed',
        'coral'
      );
    } finally {
      setIsWorking(false);
    }
  };

  const handleUnlock = async () => {
    if (!activeDoc || !activeDocBytes) return;
    if (!password) {
      showToast('Enter the current PDF password first', 'gold');
      return;
    }

    setIsWorking(true);
    try {
      const outBytes = await unlockPdfWithPassword(activeDocBytes, password);
      const outName = `unlocked_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'edited',
        bytes: outBytes,
        pageCount: activeDoc.pageCount,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Decrypted ${outName}`, 'sage');
        setPassword('');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Decryption failed',
        'coral'
      );
    } finally {
      setIsWorking(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Protect / Unlock PDF" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Secure"
        title="Protect / Unlock PDF"
        subtitle="AES-256 password encryption or removal — 100% in your browser"
        glassClass="glass-obsidian"
        rightAction={
          activeDoc && (
            <span className="font-mono tabular-nums px-3 py-1.5 rounded-[12px] bg-white text-[#141416] text-xs font-extrabold">
              {formatFileSize(activeDoc.size)}
            </span>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: mode + inputs */}
        <div className="lg:col-span-7 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 bg-[#141416]/6 p-1 rounded-[16px]">
            <button
              type="button"
              onClick={() => setMode('protect')}
              className={`h-10 rounded-[12px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'protect' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Encrypt (Protect)
            </button>
            <button
              type="button"
              onClick={() => setMode('unlock')}
              className={`h-10 rounded-[12px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'unlock' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
              }`}
            >
              <LockOpen className="w-3.5 h-3.5" />
              Remove Password
            </button>
          </div>

          {mode === 'protect' ? (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold uppercase text-[#585A62]">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Open password (min 4 chars)"
                  autoComplete="new-password"
                  className="w-full min-h-[46px] bg-white border border-[#141416]/12 rounded-[14px] px-4 text-sm font-bold text-[#141416]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold uppercase text-[#585A62]">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  autoComplete="new-password"
                  className="w-full min-h-[46px] bg-white border border-[#141416]/12 rounded-[14px] px-4 text-sm font-bold text-[#141416]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-bold text-[#141416] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowPrinting}
                  onChange={(e) => setAllowPrinting(e.target.checked)}
                  className="w-4 h-4 accent-[#6C5CE7] cursor-pointer"
                />
                Allow high-resolution printing for viewers with the password
              </label>

              <div className="rounded-[16px] px-4 py-3 bg-[#141416]/5 border border-[#141416]/10 text-[11px] font-semibold text-[#585A62] leading-relaxed">
                Encryption uses AES-256 (PDF 2.0 revision 6) — the same standard
                used by Acrobat&apos;s strongest protection. Copying text and editing
                are disabled; the password never leaves this device.
              </div>

              <button
                type="button"
                disabled={isWorking}
                onClick={handleProtect}
                className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
              >
                {isWorking ? 'Encrypting…' : 'Encrypt, Save & Download ↓'}
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold uppercase text-[#585A62]">
                  Current PDF Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password this PDF opens with"
                  autoComplete="current-password"
                  className="w-full min-h-[46px] bg-white border border-[#141416]/12 rounded-[14px] px-4 text-sm font-bold text-[#141416]"
                />
              </div>

              <div className="rounded-[16px] px-4 py-3 bg-[#72B056]/10 border border-[#72B056]/25 text-[11px] font-semibold text-[#225014] leading-relaxed">
                Removes encryption completely when you know the password, producing a clean
                editable PDF you can sort, compress, watermark, and annotate freely. Only
                decrypt documents you own or are authorized to modify — never files you
                don&apos;t have rights to.
              </div>

              <button
                type="button"
                disabled={isWorking}
                onClick={handleUnlock}
                className="tactile-press w-full min-h-[48px] rounded-full bg-[#6C5CE7] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
              >
                {isWorking ? 'Decrypting…' : 'Remove Password, Save & Download ↓'}
              </button>
            </div>
          )}
        </div>

        {/* Right: active document + privacy note */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-alabaster rounded-[28px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#141416] shrink-0" />
                <span className="text-xs font-extrabold text-[#141416] truncate">
                  {activeDoc?.name ?? 'No PDF selected'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openDocPicker('Choose PDF to Protect or Unlock')}
                className="text-[11px] font-extrabold text-[#6C5CE7] hover:underline shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>
            <p className="text-[11px] font-semibold text-[#585A62] leading-relaxed">
              The active document will be re-saved into your Library with its new
              security state, and downloaded automatically. Originals stay untouched.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
