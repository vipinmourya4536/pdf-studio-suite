export type DocumentCategory =
  | 'imported'
  | 'created'
  | 'edited'
  | 'compressed'
  | 'merged'
  | 'watermarked'
  | 'protected';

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

export type AnnotationTool =
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'text'
  | 'eraser'
  | 'signature'
  | 'rect'
  | 'line'
  | 'arrow'
  | 'redact';

export type ShapeKind = 'rectangle' | 'line' | 'arrow' | 'redaction';

export type ReadingTheme = 'crisp' | 'sepia' | 'dark';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export type PageAnnotation =
  | {
      id: string;
      type: 'pen' | 'highlighter' | 'signature';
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
    }
  | {
      id: string;
      type: 'shape';
      shape: ShapeKind;
      color: string;
      start: NormalizedPoint;
      end: NormalizedPoint;
      strokeWidth?: number;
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

/** PDF outline / bookmark entry from PDF.js getOutline(). */
export interface OutlineItem {
  title: string;
  pageNumber?: number;
  children?: OutlineItem[];
}
