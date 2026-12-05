import JSZip from 'jszip';

export interface ZipFileEntry {
  filename: string;
  data: Blob | string;
  isBase64DataUrl?: boolean;
}

export async function createZipArchive(entries: ZipFileEntry[]): Promise<Blob> {
  const zip = new JSZip();

  for (const entry of entries) {
    if (entry.isBase64DataUrl && typeof entry.data === 'string') {
      const commaIdx = entry.data.indexOf(',');
      const base64 = commaIdx !== -1 ? entry.data.slice(commaIdx + 1) : entry.data;
      zip.file(entry.filename, base64, { base64: true });
    } else {
      zip.file(entry.filename, entry.data);
    }
  }

  return zip.generateAsync({ type: 'blob' });
}
