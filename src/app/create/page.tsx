'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { ActiveDocBanner } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf, ensurePdfExtension } from '@/lib/pdf/format';
import { createEditorialPdf } from '@/lib/pdf/pdflib-ops';

type AccentTheme = 'coral' | 'violet' | 'gold' | 'cyan';

const ACCENT_PREVIEW_STYLES: Record<AccentTheme, { bg: string; text: string }> = {
  coral: { bg: 'bg-[#FF6B57]', text: 'text-white' },
  violet: { bg: 'bg-[#6C5CE7]', text: 'text-white' },
  gold: { bg: 'bg-[#FFBE3D]', text: 'text-[#141416]' },
  cyan: { bg: 'bg-[#38BDF8]', text: 'text-white' },
};

export default function CreatePdfPage() {
  const router = useRouter();
  const { saveNewDocument, generateSampleDocument, showToast } = useStudio();

  const [filename, setFilename] = useState('Custom_Studio_Doc.pdf');
  const [accent, setAccent] = useState<AccentTheme>('coral');
  const [heading, setHeading] = useState('Design Specification & Notes');
  const [body, setBody] = useState(
    'Crafted inside PDF Studio. Every document is generated locally in your browser with multi-page A4 vector typography and full support for page sorting, watermarking, and image extraction.\n\nKey Highlights:\n- Zero server uploads\n- Persistent IndexedDB storage\n- Instant annotation & compression support'
  );
  const [isBuilding, setIsBuilding] = useState(false);

  const handleGenerate = async () => {
    setIsBuilding(true);
    try {
      const outName = ensurePdfExtension(filename);
      const { bytes, pageCount } = await createEditorialPdf({
        heading,
        body,
        accent,
      });

      const saved = await saveNewDocument({
        name: outName,
        category: 'created',
        bytes,
        pageCount,
        autoSelect: true,
      });

      if (saved) {
        downloadBytesAsPdf(bytes, outName);
        showToast(`Created ${outName}`, 'sage');
        router.push('/studio');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to compile PDF', 'coral');
    } finally {
      setIsBuilding(false);
    }
  };

  const previewStyle = ACCENT_PREVIEW_STYLES[accent];

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Author"
        title="Create Blank PDF"
        subtitle="Compile an editorial multi-page A4 PDF right in your browser"
        glassClass="glass-hero-coral"
        darkText
        showDocSwitcher={false}
        rightAction={
          <button
            type="button"
            onClick={() => generateSampleDocument(true)}
            className="tactile-press min-h-[40px] px-4 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Quick Lookbook</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
                File Name
              </label>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3.5 text-sm font-bold text-[#141416]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
                Header Accent
              </label>
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value as AccentTheme)}
                className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3 text-xs font-bold text-[#141416]"
              >
                <option value="coral">Coral Sunset</option>
                <option value="violet">Electric Violet</option>
                <option value="gold">Marigold Gold</option>
                <option value="cyan">Sky Cyan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
              Headline
            </label>
            <input
              type="text"
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3.5 text-sm font-extrabold text-[#141416]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
              Body Content (auto-paginates across A4 pages)
            </label>
            <textarea
              rows={9}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full bg-white border border-[#141416]/12 rounded-[16px] p-3.5 text-sm font-medium text-[#141416] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
            />
          </div>

          <button
            type="button"
            disabled={isBuilding}
            onClick={handleGenerate}
            className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isBuilding ? 'Compiling A4 PDF...' : 'Generate, Save & Open in Studio ↓'}
          </button>
        </div>

        {/* Live Editorial Sheet Preview */}
        <div className="lg:col-span-5 glass-alabaster rounded-[28px] p-4">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-[11px] font-extrabold uppercase text-[#585A62]">
              Live A4 Preview
            </span>
            <span className="font-mono tabular-nums text-[11px] font-bold text-[#585A62]">
              595 × 842 pt
            </span>
          </div>
          <div className="aspect-[595/842] w-full max-w-[360px] mx-auto bg-white rounded-[14px] shadow-md ring-1 ring-black/8 p-5 flex flex-col gap-4 overflow-hidden">
            <div className={`rounded-[12px] p-4 ${previewStyle.bg} ${previewStyle.text}`}>
              <p className="font-bold text-sm leading-snug line-clamp-2">
                {heading || 'Document'}
              </p>
            </div>
            <div className="text-[11px] text-[#141416]/80 leading-relaxed whitespace-pre-wrap line-clamp-[16] font-medium">
              {body}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
