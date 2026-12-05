'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Download,
  Eraser,
  Eye,
  Highlighter,
  Maximize2,
  PanelLeft,
  Pen,
  Plus,
  Search,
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
import type { AnnotationTool, AnnotationsMap, PageAnnotation } from '@/lib/pdf/types';

const INK_SWATCHES = [
  { hex: '#141416', label: 'Obsidian Ink' },
  { hex: '#FFBE3D', label: 'Marigold Yellow' },
  { hex: '#FF6B57', label: 'Coral Red' },
  { hex: '#6C5CE7', label: 'Electric Violet' },
  { hex: '#38BDF8', label: 'Sky Cyan' },
  { hex: '#72B056', label: 'Sage Green' },
];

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
  } = useStudio();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpVal, setPageJumpVal] = useState('1');
  const [zoom, setZoom] = useState(1.0);
  const [fitWidthMode, setFitWidthMode] = useState(true);

  // Sidebar & Search
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'pages' | 'search'>('pages');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Annotations
  const [activeTool, setActiveTool] = useState<AnnotationTool>('pan');
  const [inkColor, setInkColor] = useState('#141416');
  const [annotations, setAnnotations] = useState<AnnotationsMap>({});
  const [textModalPos, setTextModalPos] = useState<{ x: number; y: number } | null>(null);
  const [textNoteInput, setTextNoteInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const paperCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const annotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{ active: boolean; strokeId: string | null }>({
    active: false,
    strokeId: null,
  });

  // Load PDF.js document whenever activeDocBytes changes
  useEffect(() => {
    let cancelled = false;
    let loadedProxy: PDFDocumentProxy | null = null;

    setPdfDoc(null);
    setLoadError(null);
    setAnnotations({});
    setSearchHits([]);
    setSearchQuery('');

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
      if (item.type === 'pen' || item.type === 'highlighter') {
        if (!item.points.length) continue;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = item.color;
        ctx.globalAlpha = item.type === 'highlighter' ? 0.34 : 0.95;
        ctx.lineWidth =
          item.type === 'highlighter' ? Math.max(18, w * 0.028) : Math.max(3, w * 0.0045);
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
    renderCurrentPage().catch((err) => console.warn('Page render failed', err));
  }, [renderCurrentPage]);

  useEffect(() => {
    const onResize = () => {
      if (fitWidthMode) {
        renderCurrentPage().catch(() => undefined);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitWidthMode, renderCurrentPage]);

  useEffect(() => {
    redrawAnnotations();
  }, [redrawAnnotations]);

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

  // Desktop keyboard shortcuts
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
        else if (isStudioImmersive) setIsStudioImmersive(false);
        return;
      }

      if (isTyping) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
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
  }, [adjustZoom, handleUndo, isStudioImmersive, setIsStudioImmersive, stepPage, textModalPos]);

  const selectTool = (tool: AnnotationTool) => {
    setActiveTool(tool);
    if (tool === 'highlighter' && inkColor === '#141416') {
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
        return !item.points.some((pt) => Math.hypot(pt.x - nx, pt.y - ny) < 0.035);
      });
      if (filtered.length === list.length) return prev;
      return { ...prev, [pageIdx]: filtered };
    });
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
      drawingRef.current = { active: true, strokeId: null };
      eraseAt(pageIdx, pos.x, pos.y);
      return;
    }

    const strokeId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    drawingRef.current = { active: true, strokeId };
    e.currentTarget.setPointerCapture(e.pointerId);

    const newStroke: PageAnnotation = {
      id: strokeId,
      type: activeTool,
      color: inkColor,
      points: [pos],
    };

    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: [...(prev[pageIdx] ?? []), newStroke],
    }));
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

    setAnnotations((prev) => {
      const list = prev[pageIdx] ?? [];
      const idx = list.findIndex((item) => item.id === sid);
      if (idx === -1) return prev;
      const target = list[idx];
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
    drawingRef.current = { active: false, strokeId: null };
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

  if (isReady && !activeDoc) {
    return (
      <div className="pt-6">
        <EmptyActiveDocCard toolName="Studio Reader" />
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Sticky Minimalist Reader Topbar */}
      {!isStudioImmersive && (
        <header className="sticky top-0 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[#F4F1EA]/88 backdrop-blur-xl border-b border-[#141416]/8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              aria-label="Back to Home"
              className="tactile-press w-10 h-10 rounded-full hover:bg-[#141416]/8 text-[#141416] flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle pages and search sidebar"
              title="Pages & Search"
              className={`tactile-press w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                sidebarOpen
                  ? 'bg-[#141416] text-white'
                  : 'hover:bg-[#141416]/8 text-[#141416]'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => openDocPicker('Switch Active PDF')}
              className="min-w-0 text-left flex items-center gap-2 cursor-pointer"
            >
              <h1 className="display-title text-[16px] sm:text-lg font-extrabold text-[#141416] truncate max-w-[140px] sm:max-w-[280px]">
                {activeDoc?.name ?? 'Document.pdf'}
              </h1>
            </button>

            {/* Page Jump Pill */}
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
              className="flex items-center gap-1 px-2 py-1 rounded-full bg-[#141416]/8 text-[#141416] font-mono tabular-nums text-[11px] font-bold shrink-0"
            >
              <input
                type="number"
                min={1}
                max={pdfDoc?.numPages ?? 1}
                aria-label="Jump to page"
                value={pageJumpVal}
                onChange={(e) => setPageJumpVal(e.target.value)}
                className="w-8 bg-transparent text-center focus:outline-none"
              />
              <span className="opacity-60">/ {pdfDoc?.numPages ?? activeDoc?.pageCount ?? 1}</span>
            </form>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Zoom Controls */}
            <div className="hidden sm:flex items-center bg-white/85 border border-[#141416]/10 rounded-full px-1 h-9">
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
                className={`px-2 h-7 rounded-full text-[10px] font-extrabold ml-0.5 cursor-pointer ${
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
              className="tactile-press w-10 h-10 rounded-full hover:bg-[#141416]/8 text-[#141416] flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAnnotatedPdf}
              aria-label="Save and Export PDF"
              title="Save & Export PDF"
              className="tactile-press min-h-[40px] px-3.5 rounded-full bg-[#141416] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
          <aside className="w-64 sm:w-72 shrink-0 glass-alabaster rounded-[24px] p-3 space-y-3 max-h-[75dvh] flex flex-col">
            <div className="grid grid-cols-2 gap-1 bg-[#141416]/6 p-1 rounded-full">
              <button
                type="button"
                onClick={() => setSidebarTab('pages')}
                className={`h-8 rounded-full text-xs font-extrabold cursor-pointer ${
                  sidebarTab === 'pages' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
                }`}
              >
                Pages ({pdfDoc.numPages})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('search')}
                className={`h-8 rounded-full text-xs font-extrabold cursor-pointer ${
                  sidebarTab === 'search' ? 'bg-[#141416] text-white' : 'text-[#585A62]'
                }`}
              >
                Search
              </button>
            </div>

            {sidebarTab === 'pages' ? (
              <div className="overflow-y-auto space-y-2 pr-1">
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
            ) : (
              <div className="space-y-2.5 overflow-y-auto flex-1">
                <form onSubmit={handleRunSearch} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#585A62] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find text..."
                      className="w-full h-9 pl-8 pr-2.5 rounded-full bg-white border border-[#141416]/12 text-xs font-bold text-[#141416]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="h-9 px-3 rounded-full bg-[#141416] text-white text-xs font-extrabold cursor-pointer"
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
                      className={`w-full rounded-[14px] p-2.5 text-left border transition-colors cursor-pointer ${
                        hit.pageNumber === currentPage
                          ? 'bg-[#6C5CE7] text-white border-[#6C5CE7]'
                          : 'bg-white text-[#141416] border-[#141416]/10'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] font-bold mb-1">
                        <span>Page {hit.pageNumber}</span>
                        <span>{hit.matchCount} match{hit.matchCount > 1 ? 'es' : ''}</span>
                      </div>
                      <p className="text-[11px] font-medium line-clamp-2 opacity-90">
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
          className="flex-1 min-w-0 flex flex-col items-center justify-start overflow-auto pb-8"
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
            <div className="w-full max-w-[680px] aspect-[612/792] rounded-[16px] bg-white/75 animate-pulse shadow-sm" />
          ) : (
            <>
              <div className="relative bg-white shadow-[0_12px_36px_rgba(20,20,22,0.12)] ring-1 ring-black/8 overflow-hidden my-1">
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
                  className="absolute inset-0 w-full h-full block touch-none"
                />
              </div>

              {/* Page Turner Pill */}
              <div
                className={`mt-3 flex items-center gap-1 p-1 rounded-full bg-[#141416]/84 backdrop-blur-xl text-white shadow-md transition-opacity duration-300 ${
                  isStudioImmersive ? 'opacity-40 hover:opacity-100' : 'opacity-100'
                }`}
              >
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => stepPage(-1)}
                  className="tactile-press min-h-[36px] px-3.5 rounded-full hover:bg-white/15 text-xs font-bold disabled:opacity-35 cursor-pointer"
                >
                  ← Prev
                </button>
                <span className="font-mono tabular-nums text-[11px] font-bold px-2 text-white/80">
                  {currentPage} / {pdfDoc.numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pdfDoc.numPages}
                  onClick={() => stepPage(1)}
                  className="tactile-press min-h-[36px] px-3.5 rounded-full hover:bg-white/15 text-xs font-bold disabled:opacity-35 cursor-pointer"
                >
                  Next →
                </button>
              </div>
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
                placeholder="Type note..."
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

      {/* Morphing Studio Annotation Smoked-Glass Dock */}
      {!isStudioImmersive ? (
        <div
          aria-label="Studio Annotation & Reader Dock"
          style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
          className="fixed left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2.5"
        >
          {(activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'text') && (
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

          <div className="flex items-center gap-2.5">
            <div className="nav-smoked-dock flex items-center gap-1 px-2.5">
              <button
                type="button"
                onClick={() => selectTool('pan')}
                title="Read & Scroll"
                aria-label="Read & Scroll"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  activeTool === 'pan'
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Eye className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => selectTool('pen')}
                title="Pen"
                aria-label="Pen"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  activeTool === 'pen'
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Pen className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => selectTool('highlighter')}
                title="Highlighter"
                aria-label="Highlighter"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  activeTool === 'highlighter'
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Highlighter className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => selectTool('text')}
                title="Add Text"
                aria-label="Add Text"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  activeTool === 'text'
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <span className="font-serif text-[19px] font-bold leading-none">T</span>
              </button>

              <button
                type="button"
                onClick={() => selectTool('eraser')}
                title="Eraser"
                aria-label="Eraser"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  activeTool === 'eraser'
                    ? 'bg-white/22 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Eraser className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleUndo}
                title="Undo Annotation (Ctrl+Z)"
                aria-label="Undo"
                className="w-11 h-11 rounded-full flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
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
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[#FF6B57] hover:bg-white/10 cursor-pointer"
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
              className="detached-plus-orb flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-6 h-6 text-[#141416]" strokeWidth={2.4} />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsStudioImmersive(false)}
          aria-label="Show Studio Tools"
          style={{ bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-5 z-40 h-12 px-4 rounded-full bg-[#141416]/88 text-white backdrop-blur-2xl border border-white/20 shadow-[0_14px_32px_rgba(20,20,22,0.32)] flex items-center gap-2 text-xs font-extrabold cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Tools</span>
        </button>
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!canvasRef.current) return;
      try {
        await renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current, {
          scale: 0.28,
          whiteBackground: true,
        });
      } catch {
        // Ignore cancelled renders
      }
    })();
    return () => {
      active = false;
      void active;
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-[14px] p-2 border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
        isActive
          ? 'bg-[#141416] text-white border-[#141416]'
          : 'bg-white text-[#141416] border-[#141416]/10 hover:border-[#6C5CE7]/50'
      }`}
    >
      <div className="w-10 h-14 rounded-[8px] overflow-hidden bg-white border border-black/10 flex items-center justify-center shrink-0">
        <canvas ref={canvasRef} className="max-w-full max-h-full object-contain block" />
      </div>
      <div className="font-mono tabular-nums text-xs font-extrabold">
        Page {pageNumber}
      </div>
    </button>
  );
}
