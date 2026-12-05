export interface StudioToolMeta {
  id: string;
  href: string;
  title: string;
  shortTitle: string;
  badge: string;
  description: string;
  glassClass: string;
  darkText?: boolean;
  requiresActivePdf?: boolean;
}

export const STUDIO_TOOLS: StudioToolMeta[] = [
  {
    id: 'import',
    href: '/import',
    title: 'Import Files',
    shortTitle: 'Import PDF',
    badge: 'Ingest',
    description: 'Import PDFs, Word docs, or images locally',
    glassClass: 'glass-coral',
  },
  {
    id: 'create',
    href: '/create',
    title: 'Create Blank PDF',
    shortTitle: 'Create PDF',
    badge: 'Author',
    description: 'Compose a styled multi-page A4 PDF',
    glassClass: 'glass-hero-coral',
    darkText: true,
  },
  {
    id: 'studio',
    href: '/studio',
    title: 'Studio Reader',
    shortTitle: 'Read PDF',
    badge: 'Annotate',
    description: 'Read, search, zoom & draw annotations',
    glassClass: 'glass-obsidian',
    requiresActivePdf: true,
  },
  {
    id: 'page-sorter',
    href: '/page-sorter',
    title: 'Edit & Page Sorter',
    shortTitle: 'Edit & Sort',
    badge: 'Sort & Edit',
    description: 'Drag to reorder, rotate ±90° & remove pages',
    glassClass: 'glass-violet',
    requiresActivePdf: true,
  },
  {
    id: 'compress',
    href: '/compress',
    title: 'Compress PDF',
    shortTitle: 'Compress',
    badge: 'Optimize',
    description: 'Shrink file size with DPI & JPEG presets',
    glassClass: 'glass-cyan',
    requiresActivePdf: true,
  },
  {
    id: 'merge',
    href: '/merge',
    title: 'Merge PDFs',
    shortTitle: 'Merge PDF',
    badge: 'Combine',
    description: 'Combine multiple PDFs in custom order',
    glassClass: 'glass-marigold',
    darkText: true,
  },
  {
    id: 'watermark',
    href: '/watermark',
    title: 'Watermark PDF',
    shortTitle: 'Watermark',
    badge: 'Stamp',
    description: '9-point anchor text or logo stamp',
    glassClass: 'glass-coral',
    requiresActivePdf: true,
  },
  {
    id: 'delete-pages',
    href: '/delete-pages',
    title: 'Delete Pages',
    shortTitle: 'Delete Pages',
    badge: 'Trim',
    description: 'Select unwanted pages & export trimmed PDF',
    glassClass: 'glass-obsidian',
    requiresActivePdf: true,
  },
  {
    id: 'extract-pages',
    href: '/extract-pages',
    title: 'Extract Pages',
    shortTitle: 'Extract Pages',
    badge: 'Split',
    description: 'Extract page ranges into a new PDF',
    glassClass: 'glass-cyan',
    requiresActivePdf: true,
  },
  {
    id: 'pdf-to-image',
    href: '/pdf-to-image',
    title: 'PDF to Image',
    shortTitle: 'PDF to Image',
    badge: 'Export',
    description: 'Render pages at 72–300 DPI or ZIP',
    glassClass: 'glass-sage',
    requiresActivePdf: true,
  },
  {
    id: 'image-to-pdf',
    href: '/image-to-pdf',
    title: 'Image to PDF',
    shortTitle: 'Image to PDF',
    badge: 'Convert',
    description: 'Compile PNG, JPG & WebP into PDF',
    glassClass: 'glass-marigold',
    darkText: true,
  },
  {
    id: 'pdf-word',
    href: '/pdf-word',
    title: 'PDF ↔ Word',
    shortTitle: 'PDF ↔ Word',
    badge: 'Text Sync',
    description: 'Convert between PDF text & .docx / .txt',
    glassClass: 'glass-violet',
  },
  {
    id: 'extract-images',
    href: '/extract-images',
    title: 'Extract Embedded Images',
    shortTitle: 'Extract Images',
    badge: 'Assets',
    description: 'Inspect & download embedded PDF artwork',
    glassClass: 'glass-sage',
    requiresActivePdf: true,
  },
];

export const HOME_BENTO_IDS = [
  'page-sorter',
  'compress',
  'merge',
  'watermark',
  'extract-pages',
  'pdf-to-image',
  'image-to-pdf',
  'pdf-word',
];
