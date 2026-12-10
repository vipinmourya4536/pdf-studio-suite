'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf, formatFileSize } from '@/lib/pdf/format';
import {
  PdfPasswordError,
  loadPdfJsDocument,
  renderPdfPageToCanvas,
} from '@/lib/pdf/pdfjs';
import {
  compressPdfByRasterizing,
  optimizePdfLosslessly,
} from '@/lib/pdf/pdflib-ops';

type PresetId = 'lossless' | 'high' | 'balanced' | 'extreme' | 'custom';

const PRESETS: Array<{
  id: Exclude<PresetId, 'custom'>;
  label: string;
  sub: string;
  quality: number;
  scale: number;
}> = [
  {
    id: 'lossless',
    label: 'Smart Lossless',
    sub: 'Text stays selectable',
    quality: 0,
    scale: 0,
  },
  { id: 'high', label: 'Low / High Quality', sub: '85% · 1.4× DPI', quality: 0.85, scale: 1.4 },
  { id: 'balanced', label: 'Balanced', sub: '62% · 1.1× DPI', quality: 0.62, scale: 1.1 },
  { id: 'extreme', label: 'Max Compression', sub: '40% · 0.85× DPI', quality: 0.4, scale: 0.85 },
];

export default function CompressPage() {
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    saveNewDocument,
    showToast,
  } = useStudio();

  const [preset, setPreset] = useState<PresetId>('lossless');
  const [quality, setQuality] = useState(0.62);
  const [scale, setScale] = useState(1.1);
  const [isCompressing, setIsCompressing] = useState(false);
  const [result, setResult] = useState<{
    origSize: number;
    newSize: number;
    savedPct: number;
    outName: string;
    mode: PresetId;
  } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);

    if (!activeDoc || !activeDocBytes || !previewCanvasRef.current) return;

    (async () => {
      try {
        const pwd = passwordsByDocId[activeDoc.id];
        const proxy = await loadPdfJsDocument(activeDocBytes, pwd);
        if (!cancelled && previewCanvasRef.current) {
          await renderPdfPageToCanvas(proxy, 1, previewCanvasRef.current, {
            scale: 0.45,
            whiteBackground: true,
          });
        }
        await proxy.destroy().catch(() => undefined);
      } catch {
        // Preview skipped if locked until compression prompt
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDoc, activeDocBytes, passwordsByDocId]);

  const handleSelectPreset = (p: (typeof PRESETS)[number]) => {
    setPreset(p.id);
    if (p.id !== 'lossless') {
      setQuality(p.quality);
      setScale(p.scale);
    }
  };

  const handleCompress = async () => {
    if (!activeDoc || !activeDocBytes) return;
    setIsCompressing(true);

    try {
      let outBytes: Uint8Array;

      if (preset === 'lossless') {
        // Non-destructive: object-stream compression + unused-object cleanup.
        // Text stays selectable, links stay intact.
        outBytes = await optimizePdfLosslessly(activeDocBytes);
      } else {
        let pwd = passwordsByDocId[activeDoc.id];

        while (true) {
          try {
            outBytes = await compressPdfByRasterizing(activeDocBytes, {
              quality,
              scale,
              title: `Compressed_${activeDoc.name}`,
              password: pwd,
            });
            break;
          } catch (err) {
            if (err instanceof PdfPasswordError) {
              const entered = await promptForPdfPassword(
                activeDoc.name,
                err.code === 'incorrect'
              );
              if (entered === null) return;
              pwd = entered;
              setDocPassword(activeDoc.id, entered);
            } else {
              throw err;
            }
          }
        }
      }

      const origSize = activeDocBytes.byteLength;
      const newSize = outBytes.byteLength;
      const savedPct = Math.max(0, Math.round(((origSize - newSize) / origSize) * 100));
      const outName =
        preset === 'lossless'
          ? `optimized_${activeDoc.name}`
          : `compressed_${activeDoc.name}`;

      setResult({ origSize, newSize, savedPct, outName, mode: preset });

      const saved = await saveNewDocument({
        name: outName,
        category: 'compressed',
        bytes: outBytes,
        pageCount: activeDoc.pageCount,
        autoSelect: false,
      });

      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(
          savedPct > 0
            ? `${preset === 'lossless' ? 'Optimized' : 'Compressed'} to ${formatFileSize(newSize)}`
            : 'No further savings — file already optimal',
          'cyan'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Compression failed', 'coral');
    } finally {
      setIsCompressing(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Compress PDF" />
      </div>
    );
  }

  const estRatio = Math.min(0.98, Math.max(0.18, quality * (scale / 1.35)));
  const estSize = activeDoc
    ? preset === 'lossless'
      ? Math.round(activeDoc.size * 0.72)
      : Math.round(activeDoc.size * estRatio)
    : 0;

  return (
    <div className="space-y-5">
      <ActiveDocBanner
        badge="Optimize"
        title="Compress PDF"
        subtitle="Lossless structural optimize or DPI-aware rasterize to shrink PDFs locally"
        glassClass="glass-cyan"
        rightAction={
          activeDoc && (
            <span className="font-mono tabular-nums px-3 py-1.5 rounded-[12px] bg-white text-[#141416] text-xs font-extrabold">
              {formatFileSize(activeDoc.size)}
            </span>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Presets + Fine Sliders */}
        <div className="lg:col-span-7 glass-alabaster rounded-[28px] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRESETS.map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p)}
                  className={`tactile-press min-h-[64px] rounded-[16px] p-2.5 text-center border text-xs font-bold cursor-pointer ${
                    active
                      ? 'bg-[#141416] text-white border-[#141416]'
                      : 'bg-white text-[#141416] border-[#141416]/10'
                  }`}
                >
                  <div>{p.label}</div>
                  <div
                    className={`font-mono tabular-nums text-[10px] mt-1 ${
                      active ? 'text-white/75' : 'text-[#585A62]'
                    }`}
                  >
                    {p.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {preset === 'lossless' ? (
            <div className="rounded-[20px] p-4 bg-[#38BDF8]/10 border border-[#38BDF8]/30 space-y-2">
              <div className="text-xs font-extrabold text-[#004C75]">
                Smart Lossless Optimize — non-destructive
              </div>
              <p className="text-[11px] font-semibold text-[#585A62] leading-relaxed">
                Rebuilds the document with object-stream compression and removes unused objects
                left behind by previous edits. Text remains selectable, links and bookmarks stay
                intact — unlike rasterize mode. Best for text documents; rasterize gives smaller
                files for scan/image-heavy PDFs.
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-[20px] p-4 bg-white/80 border border-[#141416]/8">
              <div className="text-[10px] font-extrabold uppercase text-[#585A62]">
                Rasterize (Max Savings) — pages become JPEG images
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>JPEG Quality</span>
                  <span className="font-mono tabular-nums">{Math.round(quality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={Math.round(quality * 100)}
                  onChange={(e) => {
                    setPreset('custom');
                    setQuality(parseInt(e.target.value, 10) / 100);
                  }}
                  className="studio-slider w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>Raster Resolution Scale</span>
                  <span className="font-mono tabular-nums">{scale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={200}
                  step={5}
                  value={Math.round(scale * 100)}
                  onChange={(e) => {
                    setPreset('custom');
                    setScale(parseInt(e.target.value, 10) / 100);
                  }}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {result && (
            <div className="rounded-[20px] p-4 bg-[#72B056]/15 border border-[#72B056]/30 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-[#5C9A42]">
                  {result.mode === 'lossless' ? 'Lossless Output' : 'Compressed Output'} ({result.outName})
                </span>
                <p className="font-mono tabular-nums text-sm font-extrabold text-[#141416] mt-0.5">
                  {formatFileSize(result.origSize)} → {formatFileSize(result.newSize)}
                </p>
              </div>
              <span className="font-mono tabular-nums px-3 py-1 rounded-full bg-[#72B056] text-white text-xs font-extrabold">
                {result.savedPct > 0 ? `-${result.savedPct}%` : 'Optimized'}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={isCompressing}
            onClick={handleCompress}
            className="tactile-press w-full min-h-[48px] rounded-full bg-[#141416] text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isCompressing
              ? preset === 'lossless'
                ? 'Optimizing Structure...'
                : 'Compressing Pages...'
              : preset === 'lossless'
                ? 'Optimize Losslessly, Save & Download ↓'
                : 'Compress, Save & Download ↓'}
          </button>
        </div>

        {/* Right: Size Estimate & Page 1 Preview */}
        <div className="lg:col-span-5 glass-alabaster rounded-[28px] p-4 space-y-3">
          <div className="rounded-[18px] p-3.5 bg-white border border-[#141416]/10 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase text-[#585A62]">
                {preset === 'lossless' ? 'Typical Lossless Output' : 'Estimated Output'}
              </span>
              <p className="font-mono tabular-nums text-base font-extrabold text-[#141416]">
                {preset === 'lossless' ? 'varies by doc' : `~${formatFileSize(estSize)}`}
              </p>
            </div>
            <span className="font-mono tabular-nums px-2.5 py-1 rounded-full bg-[#38BDF8]/18 text-[#004C75] text-xs font-extrabold">
              {activeDoc?.pageCount ?? 1} pages
            </span>
          </div>

          <div className="rounded-[20px] bg-[#EAE6DD]/70 p-4 flex justify-center">
            <canvas
              ref={previewCanvasRef}
              className="max-w-full rounded-[8px] shadow-md bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
