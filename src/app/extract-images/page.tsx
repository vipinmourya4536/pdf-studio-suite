'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Archive, RefreshCw } from 'lucide-react';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBlob, stripPdfExtension } from '@/lib/pdf/format';
import {
  PdfPasswordError,
  extractEmbeddedImagesFromPdf,
  loadPdfJsDocument,
  type ExtractedImageItem,
} from '@/lib/pdf/pdfjs';
import { createZipArchive } from '@/lib/pdf/zip-export';

export default function ExtractImagesPage() {
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    showToast,
  } = useStudio();

  const [images, setImages] = useState<ExtractedImageItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const runScan = useCallback(async () => {
    if (!activeDoc || !activeDocBytes) return;
    setIsScanning(true);
    setImages([]);

    let pwd = passwordsByDocId[activeDoc.id];
    let proxy: Awaited<ReturnType<typeof loadPdfJsDocument>> | null = null;

    try {
      while (true) {
        try {
          proxy = await loadPdfJsDocument(activeDocBytes, pwd);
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

      const found = await extractEmbeddedImagesFromPdf(proxy, activeDoc.name);
      setImages(found);
    } catch (err) {
      console.error(err);
      showToast('Failed to scan embedded images', 'coral');
    } finally {
      if (proxy) {
        await proxy.destroy().catch(() => undefined);
      }
      setIsScanning(false);
    }
  }, [
    activeDoc,
    activeDocBytes,
    passwordsByDocId,
    promptForPdfPassword,
    setDocPassword,
    showToast,
  ]);

  useEffect(() => {
    if (activeDoc && activeDocBytes) {
      runScan().catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, activeDocBytes]);

  const handleDownloadZip = async () => {
    if (!activeDoc || images.length === 0) return;
    setIsZipping(true);
    try {
      const zipBlob = await createZipArchive(
        images.map((item) => ({
          filename: item.filename,
          data: item.dataUrl,
          isBase64DataUrl: true,
        }))
      );
      downloadBlob(zipBlob, `${stripPdfExtension(activeDoc.name)}_embedded_images.zip`);
      showToast(`Exported ${images.length} images as ZIP`, 'sage');
    } catch (err) {
      console.error(err);
      showToast('ZIP export failed', 'coral');
    } finally {
      setIsZipping(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Embedded Image Extractor" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ActiveDocBanner
        badge="Assets"
        title="Extract Embedded Images"
        subtitle="Inspect PDF operator lists to recover embedded bitmaps & artwork"
        glassClass="glass-obsidian"
        rightAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={runScan}
              className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>Re-Scan</span>
            </button>
            {images.length > 0 && (
              <button
                type="button"
                disabled={isZipping}
                onClick={handleDownloadZip}
                className="tactile-press min-h-[40px] px-4 rounded-full bg-[#72B056] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{isZipping ? 'Zipping...' : 'Download All ZIP'}</span>
              </button>
            )}
          </div>
        }
      />

      <div className="glass-alabaster rounded-[28px] p-4">
        {isScanning ? (
          <div className="py-12 text-center text-xs font-bold text-[#585A62]">
            Scanning PDF operator lists for embedded XObjects & inline bitmaps...
          </div>
        ) : images.length === 0 ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm font-extrabold text-[#141416]">
              No embedded bitmap images found in this PDF
            </p>
            <p className="text-xs font-medium text-[#585A62]">
              If your pages use vector shapes, you can rasterize full pages instead.
            </p>
            <Link
              href="/pdf-to-image"
              className="tactile-press inline-flex items-center min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-bold"
            >
              Export Full Pages as Images ↗
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="font-mono tabular-nums text-xs font-extrabold text-[#141416]">
                {images.length} Embedded Image{images.length > 1 ? 's' : ''} Found
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {images.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[20px] p-2.5 bg-white border border-[#141416]/10 flex flex-col gap-2"
                >
                  <div className="aspect-square rounded-[12px] bg-[#F4F1EA] overflow-hidden flex items-center justify-center p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.dataUrl}
                      alt={item.filename}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums text-[10px] font-bold text-[#585A62] px-1">
                    <span>Page {item.pageNum}</span>
                    <span>
                      {item.width}×{item.height}
                    </span>
                  </div>
                  <a
                    href={item.dataUrl}
                    download={item.filename}
                    onClick={() => showToast(`Downloaded ${item.filename}`, 'sage')}
                    className="tactile-press min-h-[38px] rounded-[12px] bg-[#141416] text-white text-xs font-bold flex items-center justify-center"
                  >
                    Download PNG ↓
                  </a>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
