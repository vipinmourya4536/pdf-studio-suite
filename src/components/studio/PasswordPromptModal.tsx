'use client';

import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { useStudio } from './StudioProvider';

export function PasswordPromptModal() {
  const { passwordRequest, submitPasswordPrompt } = useStudio();
  const [password, setPassword] = useState('');

  if (!passwordRequest) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = password;
    setPassword('');
    submitPasswordPrompt(val);
  };

  const handleCancel = () => {
    setPassword('');
    submitPasswordPrompt(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="PDF Password Required"
        className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
      >
        <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-coral text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <span className="inline-block px-2 py-0.5 rounded-[10px] text-[10px] font-extrabold uppercase bg-black/25">
                Encrypted PDF
              </span>
              <h2 className="display-title text-lg font-extrabold truncate mt-0.5">
                {passwordRequest.docName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel"
            className="tactile-press w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <p className="text-xs font-semibold text-[#585A62]">
            {passwordRequest.isRetry
              ? 'That password was incorrect. Enter the document password to unlock viewing:'
              : 'This PDF is password-protected. Enter the password to decrypt it locally:'}
          </p>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter PDF password..."
            className="w-full min-h-[46px] bg-white border border-[#141416]/15 rounded-[14px] px-4 text-sm font-bold text-[#141416] focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-bold border border-[#141416]/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-extrabold"
            >
              Unlock PDF
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
