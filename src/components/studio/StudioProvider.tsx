'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  StorageQuotaError,
  dbFetchAllDocs,
  dbGetDocBytes,
  dbPutDoc,
  dbRemoveDoc,
  dbUpdateDocMeta,
} from '@/lib/pdf/docdb';
import { hasPdfMagicBytes } from '@/lib/pdf/format';
import { generatePdfThumbnail } from '@/lib/pdf/pdfjs';
import {
  buildSampleLookbookPdf,
  inspectPdfPageCount,
  type ImageQueueItem,
} from '@/lib/pdf/pdflib-ops';
import { extractTextFromWordOrPlainFile } from '@/lib/pdf/word-ops';
import type {
  DocumentCategory,
  PdfDocumentMeta,
  ToastAccent,
  ToastItem,
} from '@/lib/pdf/types';

export interface SaveDocumentInput {
  name: string;
  category: DocumentCategory;
  bytes: Uint8Array;
  pageCount: number;
  autoSelect?: boolean;
  lastPage?: number;
}

export interface PendingWordImport {
  title: string;
  body: string;
  filename: string;
}

interface PasswordPromptRequest {
  docName: string;
  isRetry: boolean;
  resolve: (password: string | null) => void;
}

interface DocPickerState {
  isOpen: boolean;
  title: string;
  onSelect?: (docId: string) => void;
}

interface StudioContextValue {
  docs: PdfDocumentMeta[];
  isReady: boolean;
  activeDocId: string | null;
  activeDoc: PdfDocumentMeta | null;
  activeDocBytes: Uint8Array | null;
  isLoadingBytes: boolean;
  passwordsByDocId: Record<string, string>;
  setDocPassword: (docId: string, password: string) => void;
  promptForPdfPassword: (docName: string, isRetry?: boolean) => Promise<string | null>;
  selectDocument: (docId: string) => Promise<Uint8Array | null>;
  loadDocBytes: (docId: string) => Promise<Uint8Array | null>;
  saveNewDocument: (input: SaveDocumentInput) => Promise<PdfDocumentMeta | null>;
  renameDocument: (docId: string, newName: string) => Promise<void>;
  deleteDocument: (docId: string) => Promise<void>;
  updateLastPage: (docId: string, page: number) => Promise<void>;
  generateSampleDocument: (openInStudio?: boolean) => Promise<PdfDocumentMeta | null>;
  importFiles: (files: FileList | File[], options?: { autoOpenFirst?: boolean }) => Promise<string[]>;
  pendingImages: ImageQueueItem[];
  setPendingImages: React.Dispatch<React.SetStateAction<ImageQueueItem[]>>;
  ingestImagesToQueue: (files: FileList | File[]) => Promise<void>;
  pendingWordImport: PendingWordImport | null;
  setPendingWordImport: React.Dispatch<React.SetStateAction<PendingWordImport | null>>;
  toasts: ToastItem[];
  showToast: (message: string, accent?: ToastAccent) => void;
  quotaWarning: string | null;
  dismissQuotaWarning: () => void;
  isActionSheetOpen: boolean;
  openActionSheet: () => void;
  closeActionSheet: () => void;
  toggleActionSheet: () => void;
  docPicker: DocPickerState;
  openDocPicker: (title?: string, onSelect?: (docId: string) => void) => void;
  closeDocPicker: () => void;
  isGlobalDragging: boolean;
  isStudioImmersive: boolean;
  setIsStudioImmersive: (val: boolean) => void;
  /** v2.1 — scroll-aware dock reveal: false hides the main dock (fast scroll
   *  down / reading focus), true slides it back in (scroll up / near top). */
  isMainDockRevealed: boolean;
  setIsMainDockRevealed: React.Dispatch<React.SetStateAction<boolean>>;
  passwordRequest: PasswordPromptRequest | null;
  submitPasswordPrompt: (password: string | null) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudio must be used within StudioProvider');
  }
  return ctx;
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [docs, setDocs] = useState<PdfDocumentMeta[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeDocBytes, setActiveDocBytes] = useState<Uint8Array | null>(null);
  const [isLoadingBytes, setIsLoadingBytes] = useState(false);
  const [passwordsByDocId, setPasswordsByDocId] = useState<Record<string, string>>({});
  const [passwordRequest, setPasswordRequest] = useState<PasswordPromptRequest | null>(null);

  const [pendingImages, setPendingImages] = useState<ImageQueueItem[]>([]);
  const [pendingWordImport, setPendingWordImport] = useState<PendingWordImport | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const [isStudioImmersive, setIsStudioImmersive] = useState(false);
  const [isMainDockRevealed, setIsMainDockRevealed] = useState(true);
  const [docPicker, setDocPicker] = useState<DocPickerState>({
    isOpen: false,
    title: 'Select a PDF',
  });

  const dragDepthRef = useRef(0);
  const initStartedRef = useRef(false);

  const showToast = useCallback((message: string, accent: ToastAccent = 'coral') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, message, accent }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissQuotaWarning = useCallback(() => setQuotaWarning(null), []);

  const setDocPassword = useCallback((docId: string, password: string) => {
    setPasswordsByDocId((prev) => ({ ...prev, [docId]: password }));
  }, []);

  const promptForPdfPassword = useCallback((docName: string, isRetry = false) => {
    return new Promise<string | null>((resolve) => {
      setPasswordRequest({ docName, isRetry, resolve });
    });
  }, []);

  const submitPasswordPrompt = useCallback(
    (password: string | null) => {
      if (passwordRequest) {
        passwordRequest.resolve(password);
        setPasswordRequest(null);
      }
    },
    [passwordRequest]
  );

  const refreshDocs = useCallback(async (): Promise<PdfDocumentMeta[]> => {
    const list = await dbFetchAllDocs();
    setDocs(list);
    return list;
  }, []);

  const loadDocBytes = useCallback(async (docId: string): Promise<Uint8Array | null> => {
    try {
      const bytes = await dbGetDocBytes(docId);
      return bytes;
    } catch (err) {
      console.error('Failed to load PDF bytes', err);
      return null;
    }
  }, []);

  const selectDocument = useCallback(
    async (docId: string): Promise<Uint8Array | null> => {
      setIsLoadingBytes(true);
      try {
        const bytes = await dbGetDocBytes(docId);
        if (!bytes) {
          showToast('Document binary not found in storage', 'coral');
          return null;
        }
        setActiveDocId(docId);
        setActiveDocBytes(bytes);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('pdfstudio_active_doc', docId);
        }
        return bytes;
      } catch (err) {
        console.error('Failed to select document', err);
        showToast('Could not load document', 'coral');
        return null;
      } finally {
        setIsLoadingBytes(false);
      }
    },
    [showToast]
  );

  const saveNewDocument = useCallback(
    async (input: SaveDocumentInput): Promise<PdfDocumentMeta | null> => {
      try {
        const thumbnailDataUrl = await generatePdfThumbnail(input.bytes).catch(() => undefined);
        const now = Date.now();
        const meta: PdfDocumentMeta = {
          id: `doc_${now}_${Math.random().toString(36).slice(2, 6)}`,
          name: input.name,
          size: input.bytes.byteLength,
          pageCount: input.pageCount,
          category: input.category,
          createdAt: now,
          updatedAt: now,
          lastPage: input.lastPage ?? 1,
          thumbnailDataUrl,
        };
        await dbPutDoc(meta, input.bytes);
        await refreshDocs();
        if (input.autoSelect !== false) {
          setActiveDocId(meta.id);
          setActiveDocBytes(new Uint8Array(input.bytes));
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('pdfstudio_active_doc', meta.id);
          }
        }
        setQuotaWarning(null);
        return meta;
      } catch (err) {
        if (err instanceof StorageQuotaError) {
          setQuotaWarning(err.message);
          showToast('Storage full — delete old PDFs in Library', 'coral');
          return null;
        }
        console.error('Failed to save PDF', err);
        showToast('Failed to save PDF locally', 'coral');
        return null;
      }
    },
    [refreshDocs, showToast]
  );

  const renameDocument = useCallback(
    async (docId: string, rawName: string) => {
      const trimmed = rawName.trim();
      if (!trimmed) return;
      const finalName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
      await dbUpdateDocMeta(docId, { name: finalName, updatedAt: Date.now() });
      await refreshDocs();
      showToast(`Renamed to ${finalName}`, 'sage');
    },
    [refreshDocs, showToast]
  );

  const deleteDocument = useCallback(
    async (docId: string) => {
      await dbRemoveDoc(docId);
      const remaining = await refreshDocs();
      if (activeDocId === docId) {
        if (remaining.length > 0) {
          await selectDocument(remaining[0].id);
        } else {
          setActiveDocId(null);
          setActiveDocBytes(null);
        }
      }
      showToast('Deleted PDF', 'coral');
    },
    [activeDocId, refreshDocs, selectDocument, showToast]
  );

  const updateLastPage = useCallback(async (docId: string, page: number) => {
    try {
      await dbUpdateDocMeta(docId, { lastPage: page });
      setDocs((prev) => prev.map((d) => (d.id === docId ? { ...d, lastPage: page } : d)));
    } catch {
      // Non-fatal metadata update
    }
  }, []);

  const generateSampleDocument = useCallback(
    async (openInStudio = false): Promise<PdfDocumentMeta | null> => {
      const sample = await buildSampleLookbookPdf(docs.length + 1);
      const saved = await saveNewDocument({
        name: sample.fileName,
        category: 'created',
        bytes: sample.bytes,
        pageCount: sample.pageCount,
        autoSelect: true,
      });
      if (saved) {
        showToast(`Created ${sample.fileName}`, 'sage');
        if (openInStudio) {
          router.push('/studio');
        }
      }
      return saved;
    },
    [docs.length, router, saveNewDocument, showToast]
  );

  const ingestImagesToQueue = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const added: ImageQueueItem[] = [];

      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read image'));
          reader.readAsDataURL(file);
        });

        const isJpg = file.type === 'image/jpeg' || file.type === 'image/jpg';
        let bytes: Uint8Array;
        let type: 'PNG' | 'JPG';

        if (isJpg || file.type === 'image/png') {
          bytes = new Uint8Array(await file.arrayBuffer());
          type = isJpg ? 'JPG' : 'PNG';
        } else {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Invalid image'));
            el.src = dataUrl;
          });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx?.drawImage(img, 0, 0);
          const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
          if (!blob) continue;
          bytes = new Uint8Array(await blob.arrayBuffer());
          type = 'PNG';
        }

        added.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          type,
          dataUrl,
          bytes,
        });
      }

      if (added.length > 0) {
        setPendingImages((prev) => [...prev, ...added]);
        showToast(`Queued ${added.length} image${added.length > 1 ? 's' : ''}`, 'gold');
      }
    },
    [showToast]
  );

  const importFiles = useCallback(
    async (
      fileList: FileList | File[],
      options: { autoOpenFirst?: boolean } = {}
    ): Promise<string[]> => {
      const files = Array.from(fileList);
      const pdfs = files.filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      const imgs = files.filter((f) => f.type.startsWith('image/'));
      const wordDocs = files.filter((f) => /\.(docx|txt|md)$/i.test(f.name));

      const importedIds: string[] = [];

      for (const file of pdfs) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!hasPdfMagicBytes(bytes)) {
            showToast(`Invalid PDF header: ${file.name}`, 'coral');
            continue;
          }
          const info = await inspectPdfPageCount(bytes);
          const saved = await saveNewDocument({
            name: file.name,
            category: 'imported',
            bytes,
            pageCount: info.pageCount,
            autoSelect: importedIds.length === 0,
          });
          if (saved) {
            importedIds.push(saved.id);
            if (info.isEncrypted) {
              showToast(`Imported encrypted PDF: ${file.name}`, 'gold');
            }
          }
        } catch (err) {
          console.error(err);
          showToast(`Could not parse PDF: ${file.name}`, 'coral');
        }
      }

      if (importedIds.length > 0) {
        showToast(
          `Imported ${importedIds.length} PDF${importedIds.length > 1 ? 's' : ''}`,
          'sage'
        );
        if (options.autoOpenFirst) {
          router.push('/studio');
        }
      }

      if (imgs.length > 0) {
        await ingestImagesToQueue(imgs);
        if (pdfs.length === 0) {
          router.push('/image-to-pdf');
        }
      }

      if (wordDocs.length > 0) {
        try {
          const f = wordDocs[0];
          const body = await extractTextFromWordOrPlainFile(f);
          setPendingWordImport({
            title: f.name.replace(/\.(docx|txt|md)$/i, ''),
            body: body || 'No readable text found in document.',
            filename: f.name,
          });
          showToast(`Loaded ${f.name}`, 'violet');
          if (pdfs.length === 0 && imgs.length === 0) {
            router.push('/pdf-word');
          }
        } catch {
          showToast(`Could not read ${wordDocs[0].name}`, 'coral');
        }
      }

      return importedIds;
    },
    [ingestImagesToQueue, router, saveNewDocument, showToast]
  );

  // Initialize IndexedDB & load active document on mount
  useEffect(() => {
    if (initStartedRef.current) return;
    initStartedRef.current = true;

    (async () => {
      try {
        const list = await refreshDocs();
        // v2.1: never auto-seed fake sample PDFs — an empty workspace shows a
        // clean minimal empty state instead of pre-populated dummy content.
        if (list.length > 0) {
          const savedId =
            typeof window !== 'undefined' ? window.localStorage.getItem('pdfstudio_active_doc') : null;
          const target = list.find((d) => d.id === savedId) ?? list[0];
          await selectDocument(target.id);
        }
      } catch (err) {
        console.error('Initialization failed', err);
      } finally {
        setIsReady(true);
      }
    })();
  }, [refreshDocs, saveNewDocument, selectDocument]);

  // Global drag-and-drop file import overlay
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsGlobalDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsGlobalDragging(false);
      }
    };

    const onDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsGlobalDragging(false);
      await importFiles(e.dataTransfer.files, { autoOpenFirst: true });
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importFiles]);

  const openActionSheet = useCallback(() => setIsActionSheetOpen(true), []);
  const closeActionSheet = useCallback(() => setIsActionSheetOpen(false), []);
  const toggleActionSheet = useCallback(
    () => setIsActionSheetOpen((prev) => !prev),
    []
  );

  const openDocPicker = useCallback(
    (title = 'Switch Active PDF', onSelect?: (docId: string) => void) => {
      setDocPicker({ isOpen: true, title, onSelect });
    },
    []
  );

  const closeDocPicker = useCallback(() => {
    setDocPicker((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? null,
    [docs, activeDocId]
  );

  const value: StudioContextValue = {
    docs,
    isReady,
    activeDocId,
    activeDoc,
    activeDocBytes,
    isLoadingBytes,
    passwordsByDocId,
    setDocPassword,
    promptForPdfPassword,
    selectDocument,
    loadDocBytes,
    saveNewDocument,
    renameDocument,
    deleteDocument,
    updateLastPage,
    generateSampleDocument,
    importFiles,
    pendingImages,
    setPendingImages,
    ingestImagesToQueue,
    pendingWordImport,
    setPendingWordImport,
    toasts,
    showToast,
    quotaWarning,
    dismissQuotaWarning,
    isActionSheetOpen,
    openActionSheet,
    closeActionSheet,
    toggleActionSheet,
    docPicker,
    openDocPicker,
    closeDocPicker,
    isGlobalDragging,
    isStudioImmersive,
    setIsStudioImmersive,
    isMainDockRevealed,
    setIsMainDockRevealed,
    passwordRequest,
    submitPasswordPrompt,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}
