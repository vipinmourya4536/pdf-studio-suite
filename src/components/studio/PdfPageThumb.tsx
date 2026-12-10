'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { renderPdfPageToCanvas } from '@/lib/pdf/pdfjs';

/**
 * Lazy-rendering PDF page thumbnail (v2):
 *  - IntersectionObserver defers render until the thumb scrolls near view,
 *    so 50+ page documents don't render every canvas up front.
 *  - Shows a skeleton shimmer instead of a blank white box while rendering.
 *  - DPR capped at 2 inside renderPdfPageToCanvas to avoid mobile Safari
 *    memory crashes on large documents.
 */
export function PdfPageThumb({
  pdfDoc,
  pageNumber,
  scale = 0.34,
  className = '',
  onRendered,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale?: number;
  className?: string;
  onRendered?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isRendered, setIsRendered] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || isRendered) return;
    let active = true;
    (async () => {
      if (!canvasRef.current || !active) return;
      try {
        await renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current, {
          scale,
          whiteBackground: true,
        });
        if (active) {
          setIsRendered(true);
          onRendered?.();
        }
      } catch {
        // Ignore cancelled renders
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible, isRendered, pdfDoc, pageNumber, scale]);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {!isRendered && (
        <div
          className="skeleton-thumb absolute inset-0 rounded-[8px]"
          aria-hidden="true"
        />
      )}
      <canvas
        ref={canvasRef}
        className={`max-w-full max-h-full object-contain block ${isRendered ? '' : 'opacity-0'}`}
      />
    </div>
  );
}
