'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf } from '@/lib/pdf/format';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '@/lib/pdf/pdfjs';
import {
  EncryptedPdfModificationError,
  applyWatermarkToPdf,
} from '@/lib/pdf/pdflib-ops';
import type { WatermarkAnchor } from '@/lib/pdf/types';

const ANCHORS: Array<{ id: WatermarkAnchor; label: string; symbol: string; flex: string }> = [
  { id: 'top-left', label: 'Top left', symbol: '↖', flex: 'items-start justify-start' },
  { id: 'top-center', label: 'Top center', symbol: '↑', flex: 'items-start justify-center' },
  { id: 'top-right', label: 'Top right', symbol: '↗', flex: 'items-start justify-end' },
  { id: 'middle-left', label: 'Middle left', symbol: '←', flex: 'items-center justify-start' },
  { id: 'center', label: 'Center', symbol: '•', flex: 'items-center justify-center' },
  { id: 'middle-right', label: 'Middle right', symbol: '→', flex: 'items-center justify-end' },
  { id: 'bottom-left', label: 'Bottom left', symbol: '↙', flex: 'items-end justify-start' },
  { id: 'bottom-center', label: 'Bottom center', symbol: '↓', flex: 'items-end justify-center' },
  { id: 'bottom-right', label: 'Bottom right', symbol: '↘', flex: 'items-end justify-end' },
];

const QUICK_STAMPS = ['CONFIDENTIAL', 'DRAFT', 'INTERNAL', 'APPROVED'];
const COLOR_SWATCHES = ['#141416', '#B4281F', '#FF6B57', '#6C5CE7', '#0EA5E9'];

export default function WatermarkPage() {
  const router = useRouter();
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    saveNewDocument,
    showToast,
  } = useStudio();

  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [colorHex, setColorHex] = useState('#FF6B57');
  const [opacityPct, setOpacityPct] = useState(38);
  const [anchor, setAnchor] = useState<WatermarkAnchor>('center');
  const [placement, setPlacement] = useState<'diagonal' | 'center' | 'tiled' | 'custom'>(
    'diagonal'
  );
  const [customAngle, setCustomAngle] = useState(-32);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoBytes, setLogoBytes] = useState<Uint8Array | null>(null);
  const [logoMime, setLogoMime] = useState<'png' | 'jpg'>('png');
  const [isApplying, setIsApplying] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!activeDoc || !activeDocBytes || !previewCanvasRef.current) return;

    (async () => {
      try {
        const pwd = passwordsByDocId[activeDoc.id];
        const proxy = await loadPdfJsDocument(activeDocBytes, pwd);
        if (!cancelled && previewCanvasRef.current) {
          await renderPdfPageToCanvas(proxy, 1, previewCanvasRef.current, {
            scale: 0.55,
            whiteBackground: true,
          });
        }
        await proxy.destroy().catch(() => undefined);
      } catch {
        // Ignore if encrypted before unlock
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDoc, activeDocBytes, passwordsByDocId]);

  const handleUploadLogo = async (file: File | undefined) => {
    if (!file) return;
    const isJpg = file.type === 'image/jpeg' || file.type === 'image/jpg';
    let bytes: Uint8Array;
    let mime: 'png' | 'jpg';
    const dataUrl = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(file);
    });

    if (isJpg || file.type === 'image/png') {
      bytes = new Uint8Array(await file.arrayBuffer());
      mime = isJpg ? 'jpg' : 'png';
    } else {
      const img = await new Promise<HTMLImageElement>((res) => {
        const el = new Image();
        el.onload = () => res(el);
        el.src = dataUrl;
      });
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')?.drawImage(img, 0, 0);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
      if (!blob) return;
      bytes = new Uint8Array(await blob.arrayBuffer());
      mime = 'png';
    }

    setLogoPreviewUrl(dataUrl);
    setLogoBytes(bytes);
    setLogoMime(mime);
    setMode('image');
  };

  const handleApply = async () => {
    if (!activeDoc || !activeDocBytes) return;
    if (mode === 'image' && !logoBytes) {
      showToast('Upload a PNG or JPG watermark logo first', 'gold');
      return;
    }

    setIsApplying(true);
    try {
      const outBytes = await applyWatermarkToPdf(activeDocBytes, {
        mode,
        text,
        imageBytes: logoBytes ?? undefined,
        imageMime: logoMime,
        colorHex,
        opacity: opacityPct / 100,
        anchor,
        placement,
        customAngleDeg: -customAngle,
      });

      const outName = `watermarked_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'watermarked',
        bytes: outBytes,
        pageCount: activeDoc.pageCount,
        autoSelect: true,
      });

      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Watermarked ${outName}`, 'coral');
        router.push('/studio');
      }
    } catch (err) {
      if (err instanceof EncryptedPdfModificationError) {
        showToast(err.message, 'coral');
      } else {
        console.error(err);
        showToast('Watermark failed', 'coral');
      }
    } finally {
      setIsApplying(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Watermark PDF" />
      </div>
    );
  }

  const activeAnchorFlex =
    ANCHORS.find((a) => a.id === anchor)?.flex ?? 'items-center justify-center';
  const cssRotation =
    placement === 'diagonal'
      ? -32
      : placement === 'center'
        ? 0
        : placement === 'tiled'
          ? -24
          : customAngle;

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Stamp"
        title="Watermark PDF"
        subtitle="Stamp text or a logo across every page with 9-point anchor control"
        glassClass="glass-coral"
        rightAction={
          <button
            type="button"
            disabled={isApplying}
            onClick={handleApply}
            className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
          >
            {isApplying ? 'Stamping...' : 'Apply & Save ↓'}
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Watermark Controls */}
        <div className="lg:col-span-6 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-4">
          {/* Type Switcher */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#141416]/6 p-1 rounded-[16px]">
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`h-9 rounded-[12px] text-xs font-extrabold cursor-pointer ${
                mode === 'text' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
              }`}
            >
              Text Stamp
            </button>
            <button
              type="button"
              onClick={() => setMode('image')}
              className={`h-9 rounded-[12px] text-xs font-extrabold cursor-pointer ${
                mode === 'image' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
              }`}
            >
              Image Logo
            </button>
          </div>

          {mode === 'text' ? (
            <div className="space-y-2">
              <label className="block text-[11px] font-extrabold uppercase text-[#585A62]">
                Stamp Text
              </label>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full min-h-[44px] bg-white border border-[#141416]/12 rounded-[14px] px-3.5 text-sm font-extrabold text-[#141416]"
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_STAMPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setText(chip)}
                    className="h-7 px-2.5 rounded-[10px] bg-white border border-[#141416]/10 font-mono text-[11px] font-bold text-[#141416] hover:bg-[#141416] hover:text-white transition-colors cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  handleUploadLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="tactile-press w-full min-h-[48px] rounded-[16px] bg-white border border-dashed border-[#141416]/25 text-xs font-extrabold text-[#141416] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{logoPreviewUrl ? 'Change Logo Image' : 'Upload PNG / JPG Logo'}</span>
              </button>
            </div>
          )}

          {/* Placement Mode */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase text-[#585A62]">
              Placement
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['diagonal', 'center', 'tiled', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlacement(p)}
                  className={`h-9 rounded-[12px] text-xs font-extrabold capitalize cursor-pointer ${
                    placement === p
                      ? 'bg-[#141416] text-white'
                      : 'bg-white text-[#141416] border border-[#141416]/10'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {placement === 'custom' && (
            <div>
              <div className="flex items-center justify-between text-xs font-bold mb-1">
                <span>Custom Angle</span>
                <span className="font-mono tabular-nums">{customAngle}°</span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                value={customAngle}
                onChange={(e) => setCustomAngle(parseInt(e.target.value, 10))}
                className="studio-slider w-full"
              />
            </div>
          )}

          {/* 9-Point Anchor Grid + Color + Opacity */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-1">
            <div className="sm:col-span-5 flex flex-col items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold text-[#585A62]">Anchor</span>
              <div className="grid grid-cols-3 gap-1.5 bg-[#EAE6DD]/80 p-2 rounded-[18px] border border-[#141416]/10 w-[148px]">
                {ANCHORS.map((a) => {
                  const selected = anchor === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      aria-label={a.label}
                      disabled={placement === 'tiled'}
                      onClick={() => setAnchor(a.id)}
                      className={`h-10 rounded-[12px] text-sm font-extrabold flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
                        selected
                          ? 'bg-[#B4281F] text-white shadow-sm'
                          : 'bg-white text-[#141416] hover:bg-[#141416]/8'
                      }`}
                    >
                      {a.symbol}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-7 space-y-3.5">
              {mode === 'text' && (
                <div>
                  <span className="block text-[11px] font-extrabold uppercase text-[#585A62] mb-1.5">
                    Color
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Color ${hex}`}
                        onClick={() => setColorHex(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-7 h-7 rounded-full cursor-pointer ${
                          colorHex.toLowerCase() === hex.toLowerCase()
                            ? 'ring-2 ring-offset-2 ring-[#141416]'
                            : ''
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom watermark color"
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="w-7 h-7 rounded-full overflow-hidden border border-[#141416]/15 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>Opacity</span>
                  <span className="font-mono tabular-nums">{opacityPct}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={85}
                  value={opacityPct}
                  onChange={(e) => setOpacityPct(parseInt(e.target.value, 10))}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isApplying}
            onClick={handleApply}
            className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isApplying ? 'Applying Watermark...' : 'Apply Watermark & Save PDF ↓'}
          </button>
        </div>

        {/* Right: Live Page-1 Preview */}
        <div className="lg:col-span-6 glass-alabaster rounded-[28px] p-4">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-[11px] font-extrabold uppercase text-[#585A62]">
              Live Page-1 Preview
            </span>
            <span className="font-mono tabular-nums text-[11px] font-bold text-[#585A62]">
              {placement === 'tiled' ? 'Tiled Grid' : anchor}
            </span>
          </div>

          <div className="rounded-[20px] bg-[#EAE6DD]/70 p-4 flex justify-center overflow-hidden">
            <div className="relative bg-white rounded-[8px] shadow-md overflow-hidden inline-block">
              <canvas ref={previewCanvasRef} className="block max-w-full" />

              {placement === 'tiled' ? (
                <div
                  className="absolute inset-0 grid grid-cols-3 grid-rows-4 place-items-center pointer-events-none select-none overflow-hidden"
                  style={{ opacity: opacityPct / 100 }}
                >
                  {Array.from({ length: 12 }).map((_, i) =>
                    mode === 'image' && logoPreviewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={i}
                        src={logoPreviewUrl}
                        alt=""
                        className="w-12 h-12 object-contain"
                        style={{ transform: `rotate(${cssRotation}deg)` }}
                      />
                    ) : (
                      <span
                        key={i}
                        className="font-extrabold text-[11px] tracking-widest uppercase whitespace-nowrap"
                        style={{
                          color: colorHex,
                          transform: `rotate(${cssRotation}deg)`,
                        }}
                      >
                        {text || 'WATERMARK'}
                      </span>
                    )
                  )}
                </div>
              ) : (
                <div
                  className={`absolute inset-0 p-5 flex pointer-events-none select-none ${activeAnchorFlex}`}
                >
                  {mode === 'image' && logoPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreviewUrl}
                      alt=""
                      className="max-w-[36%] max-h-[36%] object-contain"
                      style={{
                        opacity: opacityPct / 100,
                        transform: `rotate(${cssRotation}deg)`,
                      }}
                    />
                  ) : (
                    <span
                      className="font-extrabold tracking-widest uppercase text-center text-xl sm:text-2xl"
                      style={{
                        color: colorHex,
                        opacity: opacityPct / 100,
                        transform: `rotate(${cssRotation}deg)`,
                      }}
                    >
                      {text || 'CONFIDENTIAL'}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
