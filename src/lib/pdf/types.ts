export type DocumentCategory =
  | 'imported'
  | 'created'
  | 'edited'
  | 'compressed'
  | 'merged'
  | 'watermarked';

export interface PdfDocumentMeta {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  category: DocumentCategory;
  createdAt: number;
  updatedAt: number;
  lastPage: number;
  thumbnailDataUrl?: string;
}

export interface PdfDocumentRecord extends PdfDocumentMeta {
  bytes: Uint8Array;
}

export type AnnotationTool = 'pan' | 'pen' | 'highlighter' | 'text' | 'eraser';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export type PageAnnotation =
  | {
      id: string;
      type: 'pen' | 'highlighter';
      color: string;
      points: NormalizedPoint[];
      strokeWidth?: number;
    }
  | {
      id: string;
      type: 'text';
      color: string;
      text: string;
      x: number;
      y: number;
      fontSize?: number;
    };

export type AnnotationsMap = Record<number, PageAnnotation[]>;

export interface PageSortEntry {
  id: string;
  originalIndex: number;
  extraRotation: number;
}

export type WatermarkAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ToastAccent = 'coral' | 'violet' | 'gold' | 'sage' | 'cyan';

export interface ToastItem {
  id: string;
  message: string;
  accent: ToastAccent;
}
