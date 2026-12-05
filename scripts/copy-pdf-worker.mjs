import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcWorker = path.join(rootDir, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const publicDir = path.join(rootDir, 'public');
const destWorker = path.join(publicDir, 'pdf.worker.min.mjs');

if (!fs.existsSync(srcWorker)) {
  console.warn('[copy-pdf-worker] Source worker not found at:', srcWorker);
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(srcWorker, destWorker);
console.log('[copy-pdf-worker] Copied pdf.worker.min.mjs to public/pdf.worker.min.mjs');
