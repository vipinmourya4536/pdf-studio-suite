'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocBanner, EmptyActiveDocCard } from '@/components/studio/ActiveDocBanner';
import { useStudio } from '@/components/studio/StudioProvider';
import { downloadBytesAsPdf } from '@/lib/pdf/format';
import {
  PdfPasswordError,
  loadPdfJsDocument,
  renderPdfPageToCanvas,
} from '@/lib/pdf/pdfjs';
import {
  EncryptedPdfModificationError,
  reorderAndRotatePdf,
} from '@/lib/pdf/pdflib-ops';
import type { PageSortEntry } from '@/lib/pdf/types';

export default function PageSorterPage() {
  const router = useRouter();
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

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PageSortEntry[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const initPagesFromCount = (count: number) => {
    setPages(
      Array.from({ length: count }, (_, idx) => ({
        id: `page_${idx}_${Date.now()}`,
        originalIndex: idx,
        extraRotation: 0,
      }))
    );
  };

  useEffect(() => {
    let cancelled = false;
    let proxy: PDFDocumentProxy | null = null;
    setPdfDoc(null);
    setPages([]);

    if (!activeDoc || !activeDocBytes) return;

    (async () => {
      let pwd = passwordsByDocId[activeDoc.id];
      while (!cancelled) {
        try {
          proxy = await loadPdfJsDocument(activeDocBytes, pwd);
          if (cancelled) {
            await proxy.destroy().catch(() => undefined);
            return;
          }
          setPdfDoc(proxy);
          initPagesFromCount(proxy.numPages);
          return;
        } catch (err) {
          if (err instanceof PdfPasswordError) {
            const entered = await promptForPdfPassword(
              activeDoc.name,
              err.code === 'incorrect'
            );
            if (entered === null || cancelled) return;
            pwd = entered;
            setDocPassword(activeDoc.id, entered);
          } else {
            showToast('Could not load PDF pages', 'coral');
            return;
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (proxy) proxy.destroy().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, activeDocBytes]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPages((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return items;
      showToast(`Moved page ${oldIndex + 1} → position ${newIndex + 1}`, 'violet');
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleJumpMove = (fromIdx: number, target1Based: number) => {
    if (
      Number.isNaN(target1Based) ||
      target1Based < 1 ||
      target1Based > pages.length
    ) {
      showToast(`Enter 1 to ${pages.length}`, 'coral');
      return;
    }
    const toIdx = target1Based - 1;
    if (fromIdx === toIdx) return;
    setPages((prev) => arrayMove(prev, fromIdx, toIdx));
    showToast(`Moved page ${fromIdx + 1} → position ${toIdx + 1}`, 'violet');
  };

  const handleRotate = (index: number, deltaDeg: number) => {
    setPages((prev) =>
      prev.map((p, idx) =>
        idx === index
          ? { ...p, extraRotation: (((p.extraRotation + deltaDeg) % 360) + 360) % 360 }
          : p
      )
    );
  };

  const handleRemove = (index: number) => {
    if (pages.length <= 1) {
      showToast('At least 1 page must remain', 'gold');
      return;
    }
    setPages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleReset = () => {
    if (!pdfDoc) return;
    initPagesFromCount(pdfDoc.numPages);
    showToast('Reset page order & rotations', 'cyan');
  };

  const handleExport = async () => {
    if (!activeDoc || !activeDocBytes || pages.length === 0) return;
    setIsExporting(true);
    try {
      const outBytes = await reorderAndRotatePdf(activeDocBytes, pages);
      const outName = activeDoc.name.startsWith('edited_')
        ? activeDoc.name
        : `edited_${activeDoc.name}`;
      const saved = await saveNewDocument({
        name: outName,
        category: 'edited',
        bytes: outBytes,
        pageCount: pages.length,
        autoSelect: true,
      });
      if (saved) {
        downloadBytesAsPdf(outBytes, outName);
        showToast(`Saved ${outName}`, 'sage');
        router.push('/studio');
      }
    } catch (err) {
      if (err instanceof EncryptedPdfModificationError) {
        showToast(err.message, 'coral');
      } else {
        console.error(err);
        showToast('Export failed', 'coral');
      }
    } finally {
      setIsExporting(false);
    }
  };

  if (isReady && !activeDoc) {
    return (
      <div className="pt-4">
        <EmptyActiveDocCard toolName="Page Sorter" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ActiveDocBanner
        badge="Sort & Edit"
        title="Drag & Drop Page Sorter"
        subtitle="Drag handles to reorder, jump to any slot, rotate ±90°, or remove pages"
        glassClass="glass-violet"
        rightAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="tactile-press min-h-[40px] px-3.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={isExporting || pages.length === 0}
              onClick={handleExport}
              className="tactile-press min-h-[40px] px-4 rounded-full bg-white text-[#141416] text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
            >
              {isExporting ? 'Saving...' : 'Save & Export ↓'}
            </button>
          </div>
        }
      />

      <div className="glass-alabaster rounded-[28px] p-3 sm:p-4">
        {!pdfDoc ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-[20px] bg-white/70 animate-pulse" />
            ))}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={pages.map((p) => p.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {pages.map((entry, idx) => (
                  <SortablePageCard
                    key={entry.id}
                    entry={entry}
                    slotIndex={idx}
                    totalPages={pages.length}
                    pdfDoc={pdfDoc}
                    onRotate={(deg) => handleRotate(idx, deg)}
                    onRemove={() => handleRemove(idx)}
                    onJumpMove={(target) => handleJumpMove(idx, target)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}

function SortablePageCard({
  entry,
  slotIndex,
  totalPages,
  pdfDoc,
  onRotate,
  onRemove,
  onJumpMove,
}: {
  entry: PageSortEntry;
  slotIndex: number;
  totalPages: number;
  pdfDoc: PDFDocumentProxy;
  onRotate: (deg: number) => void;
  onRemove: () => void;
  onJumpMove: (target1Based: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: entry.id });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [jumpVal, setJumpVal] = useState(String(slotIndex + 1));

  useEffect(() => {
    setJumpVal(String(slotIndex + 1));
  }, [slotIndex]);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderPdfPageToCanvas(pdfDoc, entry.originalIndex + 1, canvasRef.current, {
      scale: 0.35,
      extraRotation: entry.extraRotation,
      whiteBackground: true,
    }).catch(() => undefined);
  }, [pdfDoc, entry.originalIndex, entry.extraRotation]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`glass-alabaster rounded-[22px] p-2.5 flex flex-col gap-2 ${
        isDragging ? 'opacity-60 ring-2 ring-[#6C5CE7] scale-[0.98] z-20' : ''
      }`}
    >
      {/* Drag Handle + Thumbnail Frame */}
      <div className="relative w-full aspect-[3/4] bg-white rounded-[14px] overflow-hidden flex items-center justify-center border border-black/10">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-full object-contain block pointer-events-none"
        />

        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag page ${slotIndex + 1}`}
          style={{ touchAction: 'none' }}
          className="absolute top-2 left-2 h-7 px-2 rounded-[10px] bg-[#141416] text-white font-mono tabular-nums text-[11px] font-extrabold shadow flex items-center gap-1 cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="w-3 h-3 opacity-80" />
          <span>#{slotIndex + 1}</span>
        </button>

        {entry.extraRotation !== 0 && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-[10px] bg-[#FFBE3D] text-[#141416] font-mono tabular-nums text-[10px] font-extrabold">
            {entry.extraRotation}°
          </span>
        )}
      </div>

      {/* Numeric Slot-Jump Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onJumpMove(parseInt(jumpVal, 10));
        }}
        className="flex items-center gap-1"
      >
        <input
          type="number"
          min={1}
          max={totalPages}
          aria-label="Target page position"
          value={jumpVal}
          onChange={(e) => setJumpVal(e.target.value)}
          className="w-12 h-8 rounded-[10px] bg-white border border-[#141416]/12 text-center font-mono tabular-nums text-xs font-bold text-[#141416]"
        />
        <button
          type="submit"
          className="flex-1 h-8 rounded-[10px] bg-[#6C5CE7]/15 hover:bg-[#6C5CE7] hover:text-white text-[#6C5CE7] text-[11px] font-extrabold transition-colors cursor-pointer"
        >
          Move
        </button>
      </form>

      {/* Rotate ±90° & Delete */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onRotate(-90)}
          title="Rotate -90°"
          className="flex-1 h-8 rounded-[10px] bg-white hover:bg-[#141416] hover:text-white text-[#141416] text-xs font-bold border border-[#141416]/10 flex items-center justify-center gap-1 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>90°</span>
        </button>
        <button
          type="button"
          onClick={() => onRotate(90)}
          title="Rotate +90°"
          className="flex-1 h-8 rounded-[10px] bg-white hover:bg-[#141416] hover:text-white text-[#141416] text-xs font-bold border border-[#141416]/10 flex items-center justify-center gap-1 transition-colors cursor-pointer"
        >
          <RotateCw className="w-3 h-3" />
          <span>90°</span>
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Delete page ${slotIndex + 1}`}
          className="w-8 h-8 rounded-[10px] bg-white hover:bg-[#EB4D4B] hover:text-white text-[#EB4D4B] border border-[#EB4D4B]/20 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
