import type { PdfDocumentMeta } from './types';

const DB_NAME = 'PDFStudioSuiteDB_v1';
const DB_VERSION = 1;
const META_STORE = 'documents';
const BLOB_STORE = 'blobs';

export class StorageQuotaError extends Error {
  constructor(message = 'Browser storage is full. Delete older PDFs from Library to free space.') {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

function assertBrowserIndexedDb(): void {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is only available in browser environments.');
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const domErr = err as { name?: string; code?: number };
  return (
    domErr.name === 'QuotaExceededError' ||
    domErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    domErr.code === 22 ||
    domErr.code === 1014
  );
}

function openDatabase(): Promise<IDBDatabase> {
  assertBrowserIndexedDb();
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function dbFetchAllDocs(): Promise<PdfDocumentMeta[]> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return [];
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as PdfDocumentMeta[]) || [];
      items.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read documents'));
  });
}

export async function dbGetDocMeta(id: string): Promise<PdfDocumentMeta | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return null;
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get(id);
    req.onsuccess = () => resolve((req.result as PdfDocumentMeta | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read document metadata'));
  });
}

export async function dbGetDocBytes(id: string): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return null;
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readonly');
    const req = tx.objectStore(BLOB_STORE).get(id);
    req.onsuccess = () => {
      const row = req.result as { id: string; bytes: Uint8Array | ArrayBuffer } | undefined;
      if (!row || !row.bytes) {
        resolve(null);
        return;
      }
      if (row.bytes instanceof Uint8Array) {
        resolve(new Uint8Array(row.bytes));
      } else {
        resolve(new Uint8Array(row.bytes));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read document bytes'));
  });
}

export async function dbPutDoc(meta: PdfDocumentMeta, bytes: Uint8Array): Promise<PdfDocumentMeta> {
  const db = await openDatabase();
  const safeBytes = new Uint8Array(bytes);

  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
    tx.oncomplete = () => resolve(meta);
    tx.onabort = () => {
      if (isQuotaError(tx.error)) {
        reject(new StorageQuotaError());
      } else {
        reject(tx.error ?? new Error('Transaction aborted while saving document'));
      }
    };
    tx.onerror = () => {
      if (isQuotaError(tx.error)) {
        reject(new StorageQuotaError());
      } else {
        reject(tx.error ?? new Error('Failed to save document'));
      }
    };

    try {
      tx.objectStore(META_STORE).put(meta);
      tx.objectStore(BLOB_STORE).put({ id: meta.id, bytes: safeBytes });
    } catch (err) {
      if (isQuotaError(err)) {
        reject(new StorageQuotaError());
      } else {
        reject(err);
      }
    }
  });
}

export async function dbUpdateDocMeta(
  id: string,
  patch: Partial<PdfDocumentMeta>
): Promise<PdfDocumentMeta | null> {
  const existing = await dbGetDocMeta(id);
  if (!existing) return null;
  const updated: PdfDocumentMeta = {
    ...existing,
    ...patch,
    id: existing.id,
  };
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => {
      if (isQuotaError(tx.error)) {
        reject(new StorageQuotaError());
      } else {
        reject(tx.error ?? new Error('Failed to update document metadata'));
      }
    };
    tx.objectStore(META_STORE).put(updated);
  });
}

export async function dbRemoveDoc(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete document'));
    tx.objectStore(META_STORE).delete(id);
    tx.objectStore(BLOB_STORE).delete(id);
  });
}
