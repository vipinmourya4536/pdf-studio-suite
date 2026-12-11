'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Download,
  Eraser,
  Eye,
  Highlighter,
  Maximize2,
  Minus,
  MoveUpRight,
  PanelLeft,
  Pen,
  PenLine,
  Plus,
  Printer,
  Search,
  Shapes,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf } from '@/lib/pdf/format';
import {
  PdfPasswordError,
  loadPdfJsDocument,
  renderPdfPageToCanvas,
  searchPdfText,
  type PdfSearchHit,
} from '@/lib/pdf/pdfjs';
import {
  EncryptedPdfModificationError,
  burnAnnotationsIntoPdf,
} from '@/lib/pdf/pdflib-ops';
import type {
  AnnotationTool,
  AnnotationsMap,
  NormalizedPoint,
  OutlineItem,
  PageAnnotation,
  ReadingTheme,
  ShapeKind,
} from '@/lib/pdf/types';

const INK_SWATCHES = [
  { hex: '#141416', label: 'Obsidian Ink' },
  { hex: '#FFBE3D', label: 'Marigold Yellow' },
  { hex: '#FF6B57', label: 'Coral Red' },
  { hex: '#6C5CE7', label: 'Electric Violet' },
  { hex: '#38BDF8', label: 'Sky Cyan' },
  { hex: '#72B056', label: 'Sage Green' },
];

const THEMES: Array<{ id: ReadingTheme; label: string; dot: string }> = [
  { id: 'crisp', label: 'Crisp Paper', dot: 'bg-white border border-black/20' },
  { id: 'sepia', label: 'Warm Sepia', dot: 'bg-[#E8DCC0]' },
  { id: 'dark', label: 'Dark Invert', dot: 'bg-[#2A2A2E]' },
];

const SHAPE_TOOLS: Array<{ id: AnnotationTool; shape: ShapeKind; label: string; Icon: typeof Square }> = [
  { id: 'rect', shape: 'rectangle', label: 'Rectangle', Icon: Square },
  { id: 'line', shape: 'line', label: 'Line', Icon: Minus },
  { id: 'arrow', shape: 'arrow', label: 'Arrow', Icon: MoveUpRight },
  { id: 'redact', shape: 'redaction', label: 'Redaction', Icon: Square },
];

/** Resolve a PDF.js outline destination to a 1-based page number. */
async function resolveOutlinePages(
  pdfDoc: PDFDocumentProxy,
  outline: Array<Record<string, unknown>>
): Promise<OutlineItem[]> {
  const items: OutlineItem[] = [];
  for (const raw of outline) {
    const title = typeof raw.title === 'string' ? raw.title : 'Untitled';
    let pageNumber: number | undefined;
    try {
      const dest = raw.dest;
      if (dest && typeof dest === 'object' && 'num' in (dest as object)) {
        const idx = await pdfDoc.getPageIndex(dest as never);
        pageNumber = idx + 1;
      } else if (typeof dest === 'string') {
        const page = await pdfDoc.getPage(dest as never);
        pageNumber = page.pageNumber;
      } else if (Array.isArray(dest) && dest.length > 0) {
        const first = dest[0];
        if (first && typeof first === 'object') {
          const idx = await pdfDoc.getPageIndex(first as never);
          pageNumber = idx + 1;
        }
      }
    } catch {
      pageNumber = undefined;
    }
    const rawChildren = raw.items;
    const children =
      Array.isArray(rawChildren) && rawChildren.length > 0
        ? await resolveOutlinePages(pdfDoc, rawChildren as Array<Record<string, unknown>>)
        : undefined;
    items.push({ title, pageNumber, children });
  }
  return items;
}

export default function StudioReaderPage() {
  const {
    activeDoc,
    activeDocBytes,
    isReady,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    saveNewDocument,
    updateLastPage,
    openActionSheet,
    openDocPicker,
    showToast,
    isStudioImmersive,
    setIsStudioImmersive,
    isMainDockRevealed,
    setIsMainDockRevealed,
  } = useStudio();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpVal, setPageJumpVal] = useState('1');
  const [zoom, setZoom] = useState(1.0);
  const [fitWidthMode, setFitWidthMode] = useState(true);

  // Sidebar & Search & Outline
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'pages' | 'search' | 'outline'>('pages');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [outline, setOutline] = useState<OutlineItem[] | null>(null);

  // Reader v2 state
  const [scrollMode, setScrollMode] = useState<'single' | 'continuous'>('single');
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>('crisp');

  // Annotations
  const [activeTool, setActiveTool] = useState<AnnotationTool>('pan');
  const [inkColor, setInkColor] = useState('#141416');
  const [annotations, setAnnotations] = useState<AnnotationsMap>({});
  const [textModalPos, setTextModalPos] = useState<{ x: number; y: number } | null>(null);
  const [textNoteInput, setTextNoteInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // v2.1 — expandable secondary tools (Shapes / Redact / Signature) sub-pill
  const [secondaryToolsOpen, setSecondaryToolsOpen] = useState(false);

  // Signature pad
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [signatureMode, setSignatureMode] = useState<'draw' | 'type'>('draw');
  const [typedSignature, setTypedSignature] = useState('');
  const [pendingSignaturePoints, setPendingSignaturePoints] = useState<NormalizedPoint[] | null>(
    null
  );

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const paperCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const annotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{
    active: boolean;
    strokeId: string | null;
    shapeStart: NormalizedPoint | null;
    lastRender: number;
  }>({ active: false, strokeId: null, shapeStart: null, lastRender: 0 });

  // Load PDF.js document whenever activeDocBytes changes
  useEffect(() => {
    let cancelled = false;
    let loadedProxy: PDFDocumentProxy | null = null;

    setPdfDoc(null);
    setLoadError(null);
    setAnnotations({});
    setSearchHits([]);
    setSearchQuery('');
    setOutline(null);

    if (!activeDoc || !activeDocBytes) {
      return;
    }

    (async () => {
      let pwd = passwordsByDocId[activeDoc.id];
      let retry = false;

      while (!cancelled) {
        try {
          loadedProxy = await loadPdfJsDocument(activeDocBytes, pwd);
          if (cancelled) {
            await loadedProxy.destroy().catch(() => undefined);
            return;
          }
          setPdfDoc(loadedProxy);
          const initialPage = Math.min(
            Math.max(1, activeDoc.lastPage || 1),
            loadedProxy.numPages
          );
          setCurrentPage(initialPage);
          setPageJumpVal(String(initialPage));

          // Load outline/bookmarks (best-effort)
          try {
            const rawOutline = await loadedProxy.getOutline();
            if (rawOutline && rawOutline.length > 0) {
              const resolved = await resolveOutlinePages(
                loadedProxy,
                rawOutline as unknown as Array<Record<string, unknown>>
              );
              if (!cancelled) setOutline(resolved);
            }
          } catch {
            // Outline unavailable — drawer stays hidden
          }
          return;
        } catch (err) {
          if (err instanceof PdfPasswordError) {
            const entered = await promptForPdfPassword(
              activeDoc.name,
              retry || err.code === 'incorrect'
            );
            if (entered === null || cancelled) {
              setLoadError('Password required to open this encrypted PDF.');
              return;
            }
            pwd = entered;
            retry = true;
            setDocPassword(activeDoc.id, entered);
          } else {
            console.error('PDF load error', err);
            setLoadError('Could not render this PDF document.');
            return;
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      setIsStudioImmersive(false);
      if (loadedProxy) {
        loadedProxy.destroy().catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, activeDocBytes]);

  // Persist last reading page
  useEffect(() => {
    setPageJumpVal(String(currentPage));
    if (activeDoc && pdfDoc) {
      updateLastPage(activeDoc.id, currentPage);
    }
  }, [currentPage, activeDoc, pdfDoc, updateLastPage]);

  const redrawAnnotations = useCallback(() => {
    const annotCanvas = annotCanvasRef.current;
    if (!annotCanvas) return;
    const ctx = annotCanvas.getContext('2d');
    if (!ctx) return;
    const w = annotCanvas.width;
    const h = annotCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const items = annotations[currentPage - 1] ?? [];
    for (const item of items) {
      if (
        (item.type === 'pen' || item.type === 'highlighter' || item.type === 'signature') &&
        'points' in item &&
        item.points.length
      ) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = item.color;
        if (item.type === 'highlighter') {
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = Math.max(18, w * 0.028);
        } else if (item.type === 'signature') {
          ctx.globalAlpha = 0.98;
          ctx.lineWidth = Math.max(3.5, (item.strokeWidth ?? 2.6) * (w / 900));
        } else {
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = Math.max(3, w * 0.0045);
        }
        ctx.beginPath();
        ctx.moveTo(item.points[0].x * w, item.points[0].y * h);
        for (let i = 1; i < item.points.length; i++) {
          ctx.lineTo(item.points[i].x * w, item.points[i].y * h);
        }
        if (item.points.length === 1) {
          ctx.lineTo(item.points[0].x * w + 0.5, item.points[0].y * h + 0.5);
        }
        ctx.stroke();
        ctx.restore();
      } else if (item.type === 'text' && item.text) {
        ctx.save();
        ctx.fillStyle = item.color || '#141416';
        const fontSize = Math.max(16, Math.round(w * 0.024));
        ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.fillText(item.text, item.x * w, item.y * h);
        ctx.restore();
      } else if (item.type === 'shape') {
        ctx.save();
        const sx = item.start.x * w;
        const sy = item.start.y * h;
        const ex = item.end.x * w;
        const ey = item.end.y * h;
        const strokeW = Math.max(2, (item.strokeWidth ?? 2.4) * (w / 900));

        if (item.shape === 'redaction') {
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#0A0A0C';
          ctx.fillRect(
            Math.min(sx, ex),
            Math.min(sy, ey),
            Math.abs(ex - sx),
            Math.abs(ey - sy)
          );
        } else if (item.shape === 'rectangle') {
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = item.color;
          ctx.lineWidth = strokeW;
          ctx.strokeRect(
            Math.min(sx, ex),
            Math.min(sy, ey),
            Math.abs(ex - sx),
            Math.abs(ey - sy)
          );
        } else if (item.shape === 'line') {
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = item.color;
          ctx.lineWidth = strokeW;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        } else if (item.shape === 'arrow') {
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = item.color;
          ctx.fillStyle = item.color;
          ctx.lineWidth = strokeW;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          const angle = Math.atan2(ey - sy, ex - sx);
          const headLen = strokeW * 4.5;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(
            ex - headLen * Math.cos(angle - Math.PI / 7),
            ey - headLen * Math.sin(angle - Math.PI / 7)
          );
          ctx.lineTo(
            ex - headLen * Math.cos(angle + Math.PI / 7),
            ey - headLen * Math.sin(angle + Math.PI / 7)
          );
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }, [annotations, currentPage]);

  // Render active page onto paper canvas & sync annotation canvas dimensions
  const renderCurrentPage = useCallback(async () => {
    if (!pdfDoc || !paperCanvasRef.current || !annotCanvasRef.current) return;

    const containerWidth = viewportRef.current?.clientWidth ?? window.innerWidth - 32;
    const targetMaxWidth = fitWidthMode
      ? Math.min(Math.max(280, containerWidth - 24), 880)
      : undefined;

    await renderPdfPageToCanvas(pdfDoc, currentPage, paperCanvasRef.current, {
      scale: zoom,
      maxWidth: targetMaxWidth,
    });

    annotCanvasRef.current.width = paperCanvasRef.current.width;
    annotCanvasRef.current.height = paperCanvasRef.current.height;
    redrawAnnotations();
  }, [pdfDoc, currentPage, zoom, fitWidthMode, redrawAnnotations]);

  useEffect(() => {
    if (scrollMode === 'single') {
      renderCurrentPage().catch((err) => console.warn('Page render failed', err));
    }
  }, [renderCurrentPage, scrollMode]);

  useEffect(() => {
    const onResize = () => {
      if (fitWidthMode && scrollMode === 'single') {
        renderCurrentPage().catch(() => undefined);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitWidthMode, renderCurrentPage, scrollMode]);

  useEffect(() => {
    redrawAnnotations();
  }, [redrawAnnotations]);

  // v2.1 — YouTube-style scroll-aware dock inside Studio: the reading viewport
  // is an inner scroll container, so watch it (not window). Fast downward
  // scroll tucks the main nav away (editing pill rests at bottom); upward
  // scroll reveals the nav and the editing pill stacks above it.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    let lastY = 0;
    let lastTime = performance.now();

    const onScroll = () => {
      const y = vp.scrollTop;
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const dy = y - lastY;
      const velocity = dy / dt;

      if (y < 24) {
        setIsMainDockRevealed(true);
      } else if (dy > 6 && velocity > 0.35) {
        setIsMainDockRevealed(false);
      } else if (dy < -4) {
        setIsMainDockRevealed(true);
      }

      lastY = y;
      lastTime = now;
    };

    vp.addEventListener('scroll', onScroll, { passive: true });
    return () => vp.removeEventListener('scroll', onScroll);
  }, [pdfDoc, setIsMainDockRevealed]);

  const handleUndo = useCallback(() => {
    const pageIdx = currentPage - 1;
    setAnnotations((prev) => {
      const list = prev[pageIdx];
      if (!list || list.length === 0) return prev;
      return { ...prev, [pageIdx]: list.slice(0, -1) };
    });
    showToast('Undid last annotation', 'cyan');
  }, [currentPage, showToast]);

  const stepPage = useCallback(
    (delta: number) => {
      if (!pdfDoc) return;
      setCurrentPage((prev) => Math.min(pdfDoc.numPages, Math.max(1, prev + delta)));
    },
    [pdfDoc]
  );

  const adjustZoom = useCallback((delta: number) => {
    setZoom((prev) =>
      Math.max(0.5, Math.min(2.4, Math.round((prev + delta) * 100) / 100))
    );
  }, []);

  const handlePrint = useCallback(() => {
    document.body.classList.add('printing-reader');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => document.body.classList.remove('printing-reader'), 400);
    }, 60);
  }, []);

  // Desktop keyboard shortcuts (v2: print added)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (textModalPos) setTextModalPos(null);
        else if (showSignaturePad) setShowSignaturePad(false);
        else if (isStudioImmersive) setIsStudioImmersive(false);
        return;
      }

      if (isTyping) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPage(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        adjustZoom(0.15);
      } else if (e.key === '-') {
        e.preventDefault();
        adjustZoom(-0.15);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    adjustZoom,
    handlePrint,
    handleUndo,
    isStudioImmersive,
    setIsStudioImmersive,
    showSignaturePad,
    stepPage,
    textModalPos,
  ]);

  const selectTool = (tool: AnnotationTool) => {
    setActiveTool(tool);
    if ((tool === 'highlighter' || tool === 'signature') && inkColor === '#141416' && tool === 'highlighter') {
      setInkColor('#FFBE3D');
    }
  };

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const eraseAt = (pageIdx: number, nx: number, ny: number) => {
    setAnnotations((prev) => {
      const list = prev[pageIdx];
      if (!list || list.length === 0) return prev;
      const filtered = list.filter((item) => {
        if (item.type === 'text') {
          return Math.hypot(item.x - nx, item.y - ny) > 0.06;
        }
        if (item.type === 'shape') {
          const cx = (item.start.x + item.end.x) / 2;
          const cy = (item.start.y + item.end.y) / 2;
          const rad = Math.max(
            0.05,
            Math.hypot(item.end.x - item.start.x, item.end.y - item.start.y) / 2
          );
          return Math.hypot(cx - nx, cy - ny) > rad;
        }
        if (!('points' in item) || item.points.length === 0) return true;
        return !item.points.some((pt) => Math.hypot(pt.x - nx, pt.y - ny) < 0.035);
      });
      if (filtered.length === list.length) return prev;
      return { ...prev, [pageIdx]: filtered };
    });
  };

  const shapeForTool = (tool: AnnotationTool): ShapeKind | null => {
    switch (tool) {
      case 'rect':
        return 'rectangle';
      case 'line':
        return 'line';
      case 'arrow':
        return 'arrow';
      case 'redact':
        return 'redaction';
      default:
        return null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'pan') return;
    const pos = getNormPos(e);
    const pageIdx = currentPage - 1;

    if (activeTool === 'text') {
      setTextNoteInput('');
      setTextModalPos(pos);
      return;
    }

    if (activeTool === 'eraser') {
      drawingRef.current = { active: true, strokeId: null, shapeStart: null, lastRender: 0 };
      eraseAt(pageIdx, pos.x, pos.y);
      return;
    }

    const shape = shapeForTool(activeTool);
    if (shape) {
      const shapeId = `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      drawingRef.current = {
        active: true,
        strokeId: shapeId,
        shapeStart: pos,
        lastRender: 0,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      const newShape: PageAnnotation = {
        id: shapeId,
        type: 'shape',
        shape,
        color: shape === 'redaction' ? '#0A0A0C' : inkColor,
        start: pos,
        end: pos,
        strokeWidth: 2.4,
      };
      setAnnotations((prev) => ({
        ...prev,
        [pageIdx]: [...(prev[pageIdx] ?? []), newShape],
      }));
      return;
    }

    // pen / highlighter / signature strokes (text is handled via modal above,
    // and shape tools return before this point)
    const strokeId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    drawingRef.current = { active: true, strokeId, shapeStart: null, lastRender: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);

    let points: NormalizedPoint[] = [pos];
    if (activeTool === 'signature' && pendingSignaturePoints) {
      /* v2.1 — signature giant-scale fix: normalize the drawn signature's
         aspect ratio to a sensible stamp size (25% of page width, max 12% of
         page height), centered at the tap point — never full-page. The pad
         stores points in 0–1 space of the signature box; we measure the
         stroke's natural bounds, scale it to the stamp size, and re-center. */
      const sig = pendingSignaturePoints;
      const xs = sig.map((p) => p.x);
      const ys = sig.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const w = Math.max(1e-6, maxX - minX);
      const h = Math.max(1e-6, maxY - minY);

      const targetW = 0.25; // 25% of page width (spec: 22–28%)
      const targetHMax = 0.12; // max 12% of page height
      const scale = Math.min(targetW / w, targetHMax / h);

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      points = sig.map((p) => ({
        x: pos.x + (p.x - cx) * scale,
        y: pos.y + (p.y - cy) * scale,
      }));
    }

    const strokeType =
      activeTool === 'signature'
        ? 'signature'
        : activeTool === 'highlighter'
          ? 'highlighter'
          : 'pen';
    const newStroke: PageAnnotation = {
      id: strokeId,
      type: strokeType,
      color: inkColor,
      points,
      strokeWidth: 2.6,
    };

    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: [...(prev[pageIdx] ?? []), newStroke],
    }));
    if (activeTool === 'signature') {
      setPendingSignaturePoints(null);
      setActiveTool('pan');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active) return;
    const pos = getNormPos(e);
    const pageIdx = currentPage - 1;

    if (activeTool === 'eraser') {
      eraseAt(pageIdx, pos.x, pos.y);
      return;
    }

    const sid = drawingRef.current.strokeId;
    if (!sid) return;
    const shapeStart = drawingRef.current.shapeStart;

    setAnnotations((prev) => {
      const list = prev[pageIdx] ?? [];
      const idx = list.findIndex((item) => item.id === sid);
      if (idx === -1) return prev;
      const target = list[idx];

      if (shapeStart && target.type === 'shape') {
        const now = performance.now();
        if (now - drawingRef.current.lastRender < 16) {
          // Throttle shape live-resize updates to one per frame
          return prev;
        }
        drawingRef.current.lastRender = now;
        const updated: PageAnnotation = { ...target, end: pos };
        const nextList = [...list];
        nextList[idx] = updated;
        return { ...prev, [pageIdx]: nextList };
      }

      if (target.type !== 'pen' && target.type !== 'highlighter') return prev;
      const updated: PageAnnotation = {
        ...target,
        points: [...target.points, pos],
      };
      const nextList = [...list];
      nextList[idx] = updated;
      return { ...prev, [pageIdx]: nextList };
    });
  };

  const handlePointerUp = () => {
    drawingRef.current = { active: false, strokeId: null, shapeStart: null, lastRender: 0 };
  };

  const handleCommitTextNote = (e: React.FormEvent) => {
    e.preventDefault();
    const val = textNoteInput.trim();
    if (val && textModalPos) {
      const pageIdx = currentPage - 1;
      const note: PageAnnotation = {
        id: `txt_${Date.now()}`,
        type: 'text',
        color: inkColor,
        text: val,
        x: textModalPos.x,
        y: textModalPos.y,
      };
      setAnnotations((prev) => ({
        ...prev,
        [pageIdx]: [...(prev[pageIdx] ?? []), note],
      }));
    }
    setTextModalPos(null);
    setTextNoteInput('');
  };

  const handleCommitSignature = () => {
    if (signatureMode === 'draw') {
      if (!pendingSignaturePoints || pendingSignaturePoints.length < 2) {
        showToast('Draw a signature first', 'gold');
        return;
      }
      setShowSignaturePad(false);
      setActiveTool('signature');
      showToast('Tap where you want to place the signature', 'violet');
      return;
    }

    // Typed signature: convert text to stroke-like annotation via text item
    const trimmed = typedSignature.trim();
    if (!trimmed) {
      showToast('Type your signature first', 'gold');
      return;
    }
    const pageIdx = currentPage - 1;
    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: [
        ...(prev[pageIdx] ?? []),
        {
          id: `sig_${Date.now()}`,
          type: 'text',
          color: inkColor === '#FFBE3D' ? '#141416' : inkColor,
          text: trimmed,
          x: 0.62,
          y: 0.82,
          fontSize: 28,
        } as PageAnnotation,
      ],
    }));
    setShowSignaturePad(false);
    setTypedSignature('');
    showToast('Signature placed on page bottom-right', 'sage');
  };

  const handleSaveAnnotatedPdf = async () => {
    if (!activeDoc || !activeDocBytes) return;
    const hasAnnotations = Object.values(annotations).some((arr) => arr && arr.length > 0);
    if (!hasAnnotations) {
      downloadBytesAsPdf(activeDocBytes, activeDoc.name);
      showToast(`Exported ${activeDoc.name}`, 'sage');
      return;
    }

    setIsSaving(true);
    try {
      const outBytes = await burnAnnotationsIntoPdf(activeDocBytes, annotations);
      const outName = activeDoc.name.startsWith('annotated_')
        ? activeDoc.name
        : `annotated_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'edited',
        bytes: outBytes,
        pageCount: pdfDoc?.numPages ?? activeDoc.pageCount,
        autoSelect: true,
        lastPage: currentPage,
      });
      if (saved) {
        setAnnotations({});
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Saved ${outName}`, 'sage');
      }
    } catch (err) {
      if (err instanceof EncryptedPdfModificationError) {
        showToast(err.message, 'coral');
      } else {
        console.error(err);
        showToast('Failed to burn annotations into PDF', 'coral');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDoc || !searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    setIsSearching(true);
    try {
      const hits = await searchPdfText(pdfDoc, searchQuery);
      setSearchHits(hits);
      if (hits.length === 0) {
        showToast('No text matches found', 'gold');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const flattenOutline = useMemo(() => {
    const flat: Array<OutlineItem & { depth: number }> = [];
    const walk = (items: OutlineItem[], depth: number) => {
      for (const item of items) {
        flat.push({ ...item, depth });
        if (item.children) walk(item.children, depth + 1);
      }
    };
    if (outline) walk(outline, 0);
    return flat;
  }, [outline]);

  if (isReady && !activeDoc) {
    return (
      <div className="pt-6">
        <EmptyActiveDocCard toolName="Studio Reader" />
      </div>
    );
  }

  const paperWrapperClass = `reader-paper bg-white shadow-[0_12px_36px_rgba(20,20,22,0.12)] ring-1 ring-black/8 overflow-hidden my-1`;

  // v2.1 — real full-shell dark mode: the whole Studio shell (page background,
  // top bar, sidebar, text) adopts dark surface variables, not just the canvas.
  const shellDark = readingTheme === 'dark';

  return (
    <div
      className={`relative reader-theme-${readingTheme} ${
        shellDark ? 'reader-shell-dark rounded-[24px]' : ''
      }`}
    >
      {/* Sticky Minimalist Reader Topbar */}
      {!isStudioImmersive && (
        <header className="app-no-print studio-topbar sticky top-0 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[#F4F1EA]/88 backdrop-blur-xl border-b border-[#141416]/8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              aria-label="Back to Home"
              className="studio-topbar-hover tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle pages, search and outline sidebar"
              title="Pages · Search · Outline"
              className={`studio-topbar-hover tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                sidebarOpen ? 'bg-[#141416] text-white' : ''
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => openDocPicker('Switch Active PDF')}
              className="min-w-0 text-left flex items-center gap-2 cursor-pointer"
            >
              <h1 className="studio-topbar-text display-title text-[16px] sm:text-lg font-semibold truncate max-w-[120px] sm:max-w-[280px]">
                {activeDoc?.name ?? 'Document.pdf'}
              </h1>
            </button>

            {/* Page Jump Pill — v2.1: explicit min-width, centered tabular
                numerals on a visible bg-black/5 chip so the current page
                number is always crisp and readable (was an invisible `[ ]/29`) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pdfDoc) return;
                const parsed = parseInt(pageJumpVal, 10);
                if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= pdfDoc.numPages) {
                  setCurrentPage(parsed);
                } else {
                  setPageJumpVal(String(currentPage));
                }
              }}
              className="flex items-center gap-1 shrink-0"
            >
              <input
                type="number"
                min={1}
                max={pdfDoc?.numPages ?? 1}
                aria-label="Jump to page"
                value={pageJumpVal}
                onChange={(e) => setPageJumpVal(e.target.value)}
                className="font-mono tabular-nums text-[11px] font-bold text-center text-[#141416] bg-black/5 border border-[#141416]/10 rounded-full min-w-[36px] px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]/35 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#585A62]">
                / {pdfDoc?.numPages ?? activeDoc?.pageCount ?? 1}
              </span>
            </form>

            {/* v2.1 — page stepping lives in the top bar (edge-tap zones stay
                swipe-free), so the overlay pill never covers document text.
                Visible on mobile too — single tap to step pages. */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => stepPage(-1)}
                aria-label="Previous page"
                className="studio-topbar-hover tactile-press w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!pdfDoc || currentPage >= pdfDoc.numPages}
                onClick={() => stepPage(1)}
                aria-label="Next page"
                className="studio-topbar-hover tactile-press w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4 -rotate-90" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Reading Theme Cycler */}
            <button
              type="button"
              onClick={() => {
                const order: ReadingTheme[] = ['crisp', 'sepia', 'dark'];
                const next = order[(order.indexOf(readingTheme) + 1) % order.length];
                setReadingTheme(next);
              }}
              title={`Theme: ${THEMES.find((t) => t.id === readingTheme)?.label}`}
              className="studio-topbar-hover tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded-full ${
                  THEMES.find((t) => t.id === readingTheme)?.dot ?? 'bg-white'
                }`}
              />
            </button>

            {/* Scroll Mode Toggle */}
            <button
              type="button"
              onClick={() => setScrollMode((m) => (m === 'single' ? 'continuous' : 'single'))}
              title={scrollMode === 'single' ? 'Switch to Continuous Scroll' : 'Switch to Single Page'}
              className={`studio-topbar-hover tactile-press min-h-[40px] px-3 rounded-full text-[11px] font-semibold cursor-pointer hidden sm:block ${
                scrollMode === 'continuous' ? 'bg-[#141416] text-white' : ''
              }`}
            >
              {scrollMode === 'single' ? 'Single' : 'Scroll'}
            </button>

            {/* Print */}
            <button
              type="button"
              onClick={handlePrint}
              aria-label="Print document"
              title="Print (Ctrl+P)"
              className="studio-topbar-hover tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Printer className="w-4.5 h-4.5" />
            </button>

            {/* Zoom Controls */}
            <div className="hidden md:flex items-center bg-white/85 border border-[#141416]/10 rounded-full px-1 h-9">
              <button
                type="button"
                onClick={() => adjustZoom(-0.15)}
                aria-label="Zoom Out"
                className="w-7 h-7 rounded-full hover:bg-[#141416]/8 font-bold text-sm text-[#141416] cursor-pointer"
              >
                −
              </button>
              <span className="font-mono tabular-nums text-[11px] font-bold px-1.5 text-[#141416]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(0.15)}
                aria-label="Zoom In"
                className="w-7 h-7 rounded-full hover:bg-[#141416]/8 font-bold text-sm text-[#141416] cursor-pointer"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitWidthMode((v) => !v);
                  setZoom(1.0);
                }}
                title="Toggle Fit Width"
                className={`px-2 h-7 rounded-full text-[10px] font-semibold ml-0.5 cursor-pointer ${
                  fitWidthMode ? 'bg-[#141416] text-white' : 'text-[#585A62]'
                }`}
              >
                Fit
              </button>
            </div>

            <button
              type="button"
              onClick={openActionSheet}
              aria-label="All PDF Tools"
              title="All PDF Tools"
              className="studio-topbar-hover tactile-press w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAnnotatedPdf}
              aria-label="Save and Export PDF"
              title="Save & Export PDF"
              className="tactile-press min-h-[40px] px-3.5 rounded-full bg-[#141416] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isSaving ? 'Saving…' : 'Save'}</span>
            </button>
          </div>
        </header>
      )}

      {/* Workspace Body: Collapsible Sidebar + Crisp Paper Canvas */}
      <div className="pt-3 flex gap-4 items-start">
        {sidebarOpen && !isStudioImmersive && pdfDoc && (
          /* v2.1 — compact sidebar: 2-column thumbnail grid instead of an
             oversized single-column "Page 1, Page 2…" list */
          <aside className="studio-sidebar app-no-print w-64 sm:w-72 shrink-0 rounded-[24px] p-3 space-y-3 max-h-[75dvh] flex flex-col bg-white/72 backdrop-blur-2xl border border-white/85">
            <div className="grid grid-cols-3 gap-1 bg-[#141416]/6 p-1 rounded-full">
              {(['pages', 'search', 'outline'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSidebarTab(tab)}
                  className={`studio-sidebar-tab h-8 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                    sidebarTab === tab ? 'studio-sidebar-tab-active bg-[#141416] text-white' : ''
                  }`}
                >
                  {tab === 'pages' ? `Pages (${pdfDoc.numPages})` : tab}
                </button>
              ))}
            </div>

            {sidebarTab === 'pages' ? (
              <div className="overflow-y-auto pr-1">
                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pageNum) => (
                    <StudioPageThumb
                      key={pageNum}
                      pdfDoc={pdfDoc}
                      pageNumber={pageNum}
                      isActive={pageNum === currentPage}
                      onSelect={() => setCurrentPage(pageNum)}
                    />
                  ))}
                </div>
              </div>
            ) : sidebarTab === 'outline' ? (
              <div className="overflow-y-auto flex-1 space-y-1 pr-1">
                {flattenOutline.length === 0 ? (
                  <p className="text-xs font-medium text-[#585A62] px-1 py-4">
                    This PDF has no embedded outline or bookmarks.
                  </p>
                ) : (
                  flattenOutline.map((item, idx) => (
                    <button
                      key={`${item.title}_${idx}`}
                      type="button"
                      disabled={!item.pageNumber}
                      onClick={() => item.pageNumber && setCurrentPage(item.pageNumber)}
                      style={{ paddingLeft: `${Math.min(item.depth, 4) * 12 + 8}px` }}
                      className={`studio-sidebar-btn w-full rounded-[12px] py-2 pr-2 text-left text-xs font-medium truncate transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        item.pageNumber === currentPage
                          ? 'bg-[#6C5CE7] text-white'
                          : 'text-[#141416] hover:bg-[#141416]/6'
                      }`}
                    >
                      {item.pageNumber ? (
                        <span className="font-mono tabular-nums opacity-70 mr-1.5">
                          {item.pageNumber}
                        </span>
                      ) : null}
                      {item.title}
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto flex-1">
                <form onSubmit={handleRunSearch} className="flex gap-1.5">
                  <div className="relative flex-1">
                    {/* v2.1 — pl-9 keeps the magnifier icon clear of the
                        placeholder text (was overlapping "Find text...") */}
                    <Search className="studio-sidebar-search-icon w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find text..."
                      className="w-full h-9 pl-9 pr-2.5 rounded-full bg-white border border-[#141416]/12 text-xs font-medium text-[#141416] focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]/35"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="h-9 px-3 rounded-full bg-[#141416] text-white text-xs font-semibold cursor-pointer"
                  >
                    Go
                  </button>
                </form>

                <div className="space-y-1.5">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.pageNumber}
                      type="button"
                      onClick={() => setCurrentPage(hit.pageNumber)}
                      className={`studio-sidebar-panel w-full rounded-[14px] p-2.5 text-left border transition-colors cursor-pointer ${
                        hit.pageNumber === currentPage
                          ? 'bg-[#6C5CE7] text-white border-[#6C5CE7]'
                          : 'bg-white text-[#141416] border-[#141416]/10'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] font-bold mb-1">
                        <span>Page {hit.pageNumber}</span>
                        <span>{hit.matchCount} match{hit.matchCount > 1 ? 'es' : ''}</span>
                      </div>
                      <p className="text-[11px] font-normal line-clamp-2 opacity-90">
                        {hit.snippet}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Main Paper Viewport */}
        <div
          ref={viewportRef}
          className={`reader-print-region flex-1 min-w-0 flex flex-col items-center justify-start ${
            scrollMode === 'continuous' ? 'overflow-auto' : 'overflow-auto'
          } pb-8`}
        >
          {loadError ? (
            <div className="glass-alabaster rounded-[28px] p-8 text-center max-w-md my-8 space-y-3">
              <p className="text-sm font-extrabold text-[#141416]">{loadError}</p>
              <button
                type="button"
                onClick={() => openDocPicker('Choose Another PDF')}
                className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-extrabold cursor-pointer"
              >
                Switch PDF
              </button>
            </div>
          ) : !pdfDoc ? (
            <div className="w-full max-w-[680px] aspect-[612/792] rounded-[16px] skeleton-thumb shadow-sm" />
          ) : scrollMode === 'continuous' && pdfDoc.numPages > 1 ? (
            <ContinuousScrollPages
              pdfDoc={pdfDoc}
              currentPage={currentPage}
              onVisiblePageChange={setCurrentPage}
            />
          ) : (
            <>
              <div className={`relative ${paperWrapperClass}`}>
                <canvas ref={paperCanvasRef} className="block" />
                <canvas
                  ref={annotCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    pointerEvents: activeTool === 'pan' ? 'none' : 'auto',
                    cursor:
                      activeTool === 'text'
                        ? 'text'
                        : activeTool === 'eraser'
                          ? 'cell'
                          : activeTool === 'pan'
                            ? 'default'
                            : 'crosshair',
                  }}
                  className="annotate-surface absolute inset-0 w-full h-full block touch-none"
                />
              </div>

              {/* v2.1 — page stepping moved into the top bar; the old overlay
                  pill that covered document text is gone. On mobile the
                  swipable canvas area doubles as edge-tap navigation via the
                  top-bar buttons. */}
            </>
          )}
        </div>
      </div>

      {/* Inline Text Note Modal */}
      {textModalPos && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTextModalPos(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-obsidian text-white">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase mb-1 bg-[#FFBE3D] text-[#141416]">
                  Text Note
                </span>
                <h2 className="display-title text-xl font-extrabold leading-none">
                  Add Text on Page
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTextModalPos(null)}
                className="w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCommitTextNote} className="p-4 space-y-4">
              <input
                type="text"
                autoFocus
                value={textNoteInput}
                onChange={(e) => setTextNoteInput(e.target.value)}
                placeholder="Type note... Unicode, ₹, and smart quotes are safe"
                className="w-full min-h-[46px] bg-white border border-[#141416]/15 rounded-[16px] px-4 text-sm font-bold text-[#141416]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTextModalPos(null)}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-bold"
                >
                  Place Text
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signature Pad Modal */}
      {showSignaturePad && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#141416]/45 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSignaturePad(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Signature pad"
            className="w-full max-w-lg rounded-[28px] p-2 bg-[#F4F1EA] border border-white shadow-[0_28px_72px_rgba(20,20,22,0.38)]"
          >
            <div className="rounded-[20px] p-4 flex items-center justify-between gap-3 glass-obsidian text-white">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-[12px] text-[10px] font-extrabold uppercase mb-1 bg-[#6C5CE7] text-white">
                  Signature
                </span>
                <h2 className="display-title text-xl font-extrabold leading-none">
                  Draw or Type Signature
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSignaturePad(false)}
                className="w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-1.5 bg-[#141416]/6 p-1 rounded-[16px]">
                <button
                  type="button"
                  onClick={() => setSignatureMode('draw')}
                  className={`h-9 rounded-[12px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                    signatureMode === 'draw' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  Draw
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureMode('type')}
                  className={`h-9 rounded-[12px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                    signatureMode === 'type' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
                  }`}
                >
                  <span className="font-serif font-bold text-sm">Aa</span>
                  Type
                </button>
              </div>

              {signatureMode === 'draw' ? (
                <SignatureDrawPad
                  color={inkColor === '#FFBE3D' ? '#141416' : inkColor}
                  onChangePoints={setPendingSignaturePoints}
                />
              ) : (
                <input
                  type="text"
                  autoFocus
                  value={typedSignature}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder="Type your full name..."
                  className="w-full min-h-[64px] text-2xl italic bg-white border border-[#141416]/15 rounded-[18px] px-4 text-[#141416]"
                />
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSignaturePoints(null);
                    setTypedSignature('');
                  }}
                  className="tactile-press min-h-[42px] px-4 rounded-full bg-white text-[#141416] text-xs font-bold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleCommitSignature}
                  className="tactile-press min-h-[42px] px-5 rounded-full bg-[#141416] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  {signatureMode === 'draw' ? 'Use Signature' : 'Place Signature'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* v2.1 — Morphing Studio Editing Bar with YouTube-style stacking:
          while reading, the main nav dock stays tucked away and this pill
          rests at the bottom; when the nav reveals (scroll up), the pill
          glides up -72px to sit right above it — zero overlap. */}
      {!isStudioImmersive ? (
        <div
          aria-label="Studio Annotation & Reader Dock"
          style={{
            bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
            transform: isMainDockRevealed
              ? 'translateY(-72px)'
              : 'translateY(0)',
            transition: 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)',
          }}
          className="app-no-print fixed left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2.5"
        >
          {needsSwatches(activeTool) && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#141416]/90 backdrop-blur-2xl border border-white/16 shadow-lg">
              {INK_SWATCHES.map((sw) => {
                const selected = inkColor === sw.hex;
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    aria-label={sw.label}
                    onClick={() => setInkColor(sw.hex)}
                    style={{ backgroundColor: sw.hex }}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                      selected ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/40'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2.5 max-w-[calc(100vw-24px)]">
            {/* v2.1 — compact single-row editing bar; secondary tools
                (Shapes / Redact / Signature) live in an expandable sub-pill
                instead of an endlessly scrolling strip. */}
            <div className="nav-smoked-dock flex items-center gap-0.5 px-2">
              <DockButton
                tool="pan"
                activeTool={activeTool}
                onSelect={selectTool}
                title="Read & Scroll"
                Icon={Eye}
              />
              <DockButton
                tool="pen"
                activeTool={activeTool}
                onSelect={selectTool}
                title="Pen"
                Icon={Pen}
              />
              <DockButton
                tool="highlighter"
                activeTool={activeTool}
                onSelect={selectTool}
                title="Highlighter"
                Icon={Highlighter}
              />
              <DockButton
                tool="text"
                activeTool={activeTool}
                onSelect={selectTool}
                title="Add Text"
                iconOverride={<span className="font-serif text-[19px] font-bold leading-none">T</span>}
              />
              <DockButton
                tool="eraser"
                activeTool={activeTool}
                onSelect={selectTool}
                title="Eraser"
                Icon={Eraser}
              />

              <div className="w-px h-8 bg-white/16 mx-1 shrink-0" />

              {/* Expandable secondary tools sub-pill */}
              <button
                type="button"
                onClick={() => setSecondaryToolsOpen((v) => !v)}
                aria-label="Shapes, redact and signature tools"
                aria-expanded={secondaryToolsOpen}
                title="Shapes · Redact · Signature"
                className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  secondaryToolsOpen || activeTool === 'signature' || shapeForTool(activeTool)
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Shapes className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleUndo}
                title="Undo Annotation (Ctrl+Z)"
                aria-label="Undo"
                className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
              >
                <Undo2 className="w-5 h-5" />
              </button>

              {(annotations[currentPage - 1]?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setAnnotations((prev) => ({ ...prev, [currentPage - 1]: [] }))
                  }
                  title="Clear Page Annotations"
                  aria-label="Clear Page Annotations"
                  className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-[#FF6B57] hover:bg-white/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsStudioImmersive(true)}
              aria-label="Minimize Studio Controls"
              title="Full-Screen Reader"
              className="detached-plus-orb hidden sm:flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-6 h-6 text-[#141416]" strokeWidth={2.4} />
            </button>
          </div>

          {/* Secondary tools compact popover (2-row pill), spring-synchronized
              with the main bar — never hides Undo/Clear off-screen */}
          <AnimatePresence>
            {secondaryToolsOpen && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
                className="nav-smoked-dock grid grid-cols-4 gap-0.5 px-2"
              >
                {SHAPE_TOOLS.map(({ id, label, Icon }) => (
                  <DockButton
                    key={id}
                    tool={id}
                    activeTool={activeTool}
                    onSelect={(t) => {
                      selectTool(t);
                      setSecondaryToolsOpen(false);
                    }}
                    title={label}
                    Icon={Icon}
                  />
                ))}
                <DockButton
                  tool="signature"
                  activeTool={activeTool}
                  onSelect={(t) => {
                    if (t === 'signature') {
                      setShowSignaturePad(true);
                      setSecondaryToolsOpen(false);
                    }
                  }}
                  title="Signature"
                  Icon={PenLine}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsStudioImmersive(false)}
          aria-label="Show Studio Tools"
          style={{ bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
          className="app-no-print fixed right-5 z-40 h-12 px-4 rounded-full bg-[#141416]/88 text-white backdrop-blur-2xl border border-white/20 shadow-[0_14px_32px_rgba(20,20,22,0.32)] flex items-center gap-2 text-xs font-extrabold cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Tools</span>
        </button>
      )}
    </div>
  );
}

function needsSwatches(tool: AnnotationTool): boolean {
  return (
    tool === 'pen' ||
    tool === 'highlighter' ||
    tool === 'text' ||
    tool === 'signature' ||
    tool === 'rect' ||
    tool === 'line' ||
    tool === 'arrow'
  );
}

function DockButton({
  tool,
  activeTool,
  onSelect,
  title,
  Icon,
  iconOverride,
}: {
  tool: AnnotationTool;
  activeTool: AnnotationTool;
  onSelect: (tool: AnnotationTool) => void;
  title: string;
  Icon?: typeof Eye;
  iconOverride?: React.ReactNode;
}) {
  const isActive = activeTool === tool;
  return (
    <button
      type="button"
      onClick={() => onSelect(tool)}
      title={title}
      aria-label={title}
      className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
        isActive
          ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
          : 'text-white/65 hover:text-white'
      }`}
    >
      {iconOverride ??
        (Icon ? <Icon className="w-5 h-5" /> : null)}
    </button>
  );
}

function SignatureDrawPad({
  color,
  onChangePoints,
}: {
  color: string;
  onChangePoints: (points: NormalizedPoint[] | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<NormalizedPoint[]>([]);
  const drawingActive = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.clientWidth * 2;
    canvas.height = 200 * 2;
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const redraw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pts = pointsRef.current;
    if (pts.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x * canvas.width, pts[0].y * canvas.height);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x * canvas.width, pts[i].y * canvas.height);
    }
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x * canvas.width + 1, pts[0].y * canvas.height + 1);
    }
    ctx.stroke();
  };

  return (
    <div className="relative rounded-[18px] border-2 border-dashed border-[#141416]/25 bg-white h-[200px]">
      <canvas
        ref={canvasRef}
        className="annotate-surface absolute inset-0 w-full h-full touch-none cursor-crosshair"
        onPointerDown={(e) => {
          drawingActive.current = true;
          pointsRef.current = [getPos(e)];
          redraw();
          onChangePoints([...pointsRef.current]);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawingActive.current) return;
          pointsRef.current.push(getPos(e));
          redraw();
          onChangePoints([...pointsRef.current]);
        }}
        onPointerUp={() => {
          drawingActive.current = false;
        }}
        onPointerCancel={() => {
          drawingActive.current = false;
        }}
      />
      {pointsRef.current.length === 0 && (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#141416]/30 pointer-events-none select-none">
          Sign inside this box with your finger or mouse
        </span>
      )}
    </div>
  );
}

function StudioPageThumb({
  pdfDoc,
  pageNumber,
  isActive,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  onSelect: () => void;
}) {
  return (
    /* v2.1 — compact 2-column grid cell: thumbnail on top, page number below */
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-[14px] p-1.5 border flex flex-col items-stretch gap-1.5 text-left transition-colors cursor-pointer ${
        isActive
          ? 'bg-[#141416] text-white border-[#141416]'
          : 'bg-white text-[#141416] border-[#141416]/10 hover:border-[#6C5CE7]/50'
      }`}
    >
      <div className="w-full aspect-[612/792] rounded-[10px] overflow-hidden bg-white border border-black/10 flex items-center justify-center relative">
        <PdfPageThumbLazyBody pdfDoc={pdfDoc} pageNumber={pageNumber} />
      </div>
      <div className="font-mono tabular-nums text-[11px] font-semibold text-center py-0.5">
        {pageNumber}
      </div>
    </button>
  );
}

function PdfPageThumbLazyBody({
  pdfDoc,
  pageNumber,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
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
      {rootMargin: '600px 0px'}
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
          scale: 0.28,
          whiteBackground: true,
        });
        if (active) setIsRendered(true);
      } catch {
        // Ignore cancelled renders
      }
    })();
    return () => {
      active = false;
    };
  }, [isVisible, isRendered, pdfDoc, pageNumber]);

  return (
    <div ref={wrapRef} className="w-full h-full relative">
      {!isRendered && <div className="skeleton-thumb absolute inset-0" aria-hidden="true" />}
      <canvas
        ref={canvasRef}
        className={`max-w-full max-h-full object-contain block ${isRendered ? '' : 'opacity-0'}`}
      />
    </div>
  );
}

function ContinuousScrollPages({
  pdfDoc,
  currentPage,
  onVisiblePageChange,
}: {
  pdfDoc: PDFDocumentProxy;
  currentPage: number;
  onVisiblePageChange: (page: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([1]));

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pageNum = parseInt(
            (entry.target as HTMLElement).dataset.page ?? '0',
            10
          );
          if (!pageNum) continue;
          if (entry.isIntersecting) {
            setVisiblePages((prev) => new Set(prev).add(pageNum));
            if (entry.intersectionRatio > 0.35) {
              onVisiblePageChange(pageNum);
            }
          }
        }
      },
      { root: container, threshold: [0, 0.35, 0.7] }
    );

    for (const [, el] of pageRefs.current) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [onVisiblePageChange, pdfDoc]);

  useEffect(() => {
    // Scroll the current page into view when it changes from the sidebar/turner
    const el = pageRefs.current.get(currentPage);
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [currentPage]);

  return (
    <div
      ref={containerRef}
      className="w-full flex flex-col items-center gap-5"
      style={{ scrollBehavior: 'smooth' }}
    >
      {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pageNum) => (
        <div
          key={pageNum}
          data-page={pageNum}
          ref={(el) => {
            if (el) pageRefs.current.set(pageNum, el);
            else pageRefs.current.delete(pageNum);
          }}
          className="relative reader-paper bg-white shadow-[0_12px_36px_rgba(20,20,22,0.12)] ring-1 ring-black/8 overflow-hidden max-w-full"
        >
          {visiblePages.has(pageNum) || pageNum <= 2 ? (
            <ContinuousPageCanvas pdfDoc={pdfDoc} pageNumber={pageNum} />
          ) : (
            <div className="w-full max-w-[680px] aspect-[612/792] skeleton-thumb" />
          )}
          <span className="app-no-print absolute bottom-2 right-3 font-mono tabular-nums text-[10px] font-bold text-[#141416]/50 select-none">
            {pageNum} / {pdfDoc.numPages}
          </span>
        </div>
      ))}
    </div>
  );
}

function ContinuousPageCanvas({
  pdfDoc,
  pageNumber,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!canvasRef.current || !active) return;
      try {
        const containerWidth =
          canvasRef.current.parentElement?.clientWidth ?? 680;
        await renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current, {
          scale: 1.0,
          maxWidth: Math.min(880, Math.max(280, containerWidth)),
          whiteBackground: true,
        });
      } catch {
        // Ignore cancelled renders
      }
    })();
    return () => {
      active = false;
    };
  }, [pdfDoc, pageNumber]);

  return <canvas ref={canvasRef} className="block max-w-full" />;
}
