'use client';

import React, { useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { renderPdfPageToCanvas } from '@/lib/pdf/pdfjs';

export function PdfPageThumb({
  pdfDoc,
  pageNumber,
  scale = 0.34,
  className = '',
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!canvasRef.current || !active) return;
      try {
        await renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current, {
          scale,
          whiteBackground: true,
        });
      } catch {
        // Ignore cancelled renders
      }
    })();
    return () => {
      active = false;
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <canvas
      ref={canvasRef}
      className={`max-w-full max-h-full object-contain block ${className}`}
    />
  );
}
