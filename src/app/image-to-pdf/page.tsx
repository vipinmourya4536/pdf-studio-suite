'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Sparkles, Upload, X } from 'lucide-react';
import { ActiveDocBanner } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf } from '@/lib/pdf/format';
import { compileImagesToPdf, type ImageQueueItem } from '@/lib/pdf/pdflib-ops';

export default function ImageToPdfPage() {
  const router = useRouter();
  const {
    pendingImages,
    setPendingImages,
    ingestImagesToQueue,
    saveNewDocument,
    showToast,
  } = useStudio();

  const [sizeMode, setSizeMode] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [marginPt, setMarginPt] = useState(24);
  const [isCompiling, setIsCompiling] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= pendingImages.length) return;
    setPendingImages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleSeedSamples = async () => {
    const samples = [
      { title: 'Coral Aura Plate', c1: '#FF6B57', c2: '#FFBE3D' },
      { title: 'Violet Glass Plate', c1: '#6C5CE7', c2: '#38BDF8' },
    ];
    const items: ImageQueueItem[] = [];
    for (const s of samples) {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 480;
      const ctx = c.getContext('2d');
      if (!ctx) continue;
      const g = ctx.createLinearGradient(0, 0, 640, 480);
      g.addColorStop(0, s.c1);
      g.addColorStop(1, s.c2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(s.title, 40, 405);

      const dataUrl = c.toDataURL('image/png');
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
      if (!blob) continue;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      items.push({
        id: `sample_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${s.title}.png`,
        type: 'PNG',
        dataUrl,
        bytes,
      });
    }
    setPendingImages((prev) => [...prev, ...items]);
    showToast('Added 2 sample plates', 'gold');
  };

  const handleCompile = async () => {
    if (pendingImages.length === 0) return;
    setIsCompiling(true);
    try {
      const outBytes = await compileImagesToPdf(pendingImages, sizeMode, marginPt);
      const outName = `Images_PDF_${Date.now().toString().slice(-4)}.pdf`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'created',
        bytes: outBytes,
        pageCount: pendingImages.length,
        autoSelect: true,
      });
      if (saved) {
        setPendingImages([]);
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Created ${outName}`, 'gold');
        router.push('/studio');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to compile images', 'coral');
    } finally {
      setIsCompiling(false);
    }
  };

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Convert"
        title="Image → PDF"
        subtitle="Queue PNG, JPG, or WebP images, reorder, and compile to PDF"
        glassClass="glass-marigold"
        darkText
        showDocSwitcher={false}
        rightAction={
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              multiple
              className="hidden"
              onChange={async (e) => {
                if (e.target.files?.length) {
                  await ingestImagesToQueue(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={handleSeedSamples}
              className="tactile-press min-h-[40px] px-3.5 rounded-full bg-[#141416]/12 text-[#141416] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sample</span>
            </button>
          </div>
        }
      />

      <div className="glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-4">
        {pendingImages.length === 0 ? (
          <div className="rounded-[20px] p-10 bg-white/80 text-center space-y-2">
            <p className="text-sm font-extrabold text-[#141416]">Image queue is empty</p>
            <p className="text-xs font-medium text-[#585A62]">
              Upload PNG, JPG, or WebP images above or add Sample plates to test.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {pendingImages.map((img, idx) => (
              <div
                key={img.id}
                className="rounded-[18px] p-2.5 bg-white border border-[#141416]/10 flex flex-col gap-2"
              >
                <div className="relative aspect-[4/3] rounded-[12px] overflow-hidden bg-black/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-[8px] bg-[#141416] text-white font-mono tabular-nums text-[10px] font-bold">
                    #{idx + 1}
                  </span>
                </div>
                <p className="text-[11px] font-bold text-[#141416] truncate">{img.name}</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    aria-label="Move left"
                    className="flex-1 h-8 rounded-[10px] bg-[#F4F1EA] text-[#141416] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pendingImages.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    aria-label="Move right"
                    className="flex-1 h-8 rounded-[10px] bg-[#F4F1EA] text-[#141416] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove image"
                    className="w-8 h-8 rounded-[10px] bg-[#EB4D4B]/15 text-[#EB4D4B] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
              Page Size
            </label>
            <select
              value={sizeMode}
              onChange={(e) => setSizeMode(e.target.value as 'a4' | 'letter' | 'fit')}
              className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3 text-xs font-bold text-[#141416]"
            >
              <option value="a4">A4 (595 × 842 pt)</option>
              <option value="letter">Letter (612 × 792 pt)</option>
              <option value="fit">Fit Image Dimensions</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1">
              Margin
            </label>
            <select
              value={marginPt}
              onChange={(e) => setMarginPt(parseInt(e.target.value, 10))}
              className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3 text-xs font-bold text-[#141416]"
            >
              <option value={0}>None (0 pt)</option>
              <option value={24}>Compact (24 pt)</option>
              <option value={48}>Wide (48 pt)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={pendingImages.length === 0 || isCompiling}
          onClick={handleCompile}
          className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold disabled:opacity-40 shadow-lg cursor-pointer"
        >
          {isCompiling
            ? 'Compiling PDF...'
            : `Create PDF (${pendingImages.length} images) ↓`}
        </button>
      </div>
    </div>
  );
}
