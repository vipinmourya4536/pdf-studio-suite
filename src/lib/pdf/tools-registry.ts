import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Combine,
  Eye,
  FilePlus2,
  FileX,
  Images,
  Layers,
  Lock,
  Minimize2,
  Scissors,
  Stamp,
  Upload,
} from 'lucide-react';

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

/** v2.1 minimal aesthetic: icon + jewel accent per tool, driving frosted-glass
 *  cards (soft corner tint + tinted 36×36 icon pill) instead of loud gradients. */
export interface StudioToolVisual {
  Icon: LucideIcon;
  /** jewel accent hex used on the icon pill and corner tint */
  accent: string;
  /** frost tint class (soft 8–12% radial corner tint on the frost surface) */
  frostTint: string;
  /** icon pill background (subtle tinted glass chip) */
  pillCls: string;
}

export const STUDIO_TOOL_VISUALS: Record<string, StudioToolVisual> = {
  import: {
    Icon: Upload,
    accent: '#FF6B57',
    frostTint: 'frost-tint-coral',
    pillCls: 'bg-[#FF6B57]/14 text-[#FF6B57]',
  },
  create: {
    Icon: FilePlus2,
    accent: '#FF6B57',
    frostTint: 'frost-tint-coral',
    pillCls: 'bg-[#FF6B57]/14 text-[#FF6B57]',
  },
  studio: {
    Icon: Eye,
    accent: '#141416',
    frostTint: 'frost-tint-obsidian',
    pillCls: 'bg-[#141416]/10 text-[#141416]',
  },
  'page-sorter': {
    Icon: Layers,
    accent: '#6C5CE7',
    frostTint: 'frost-tint-violet',
    pillCls: 'bg-[#6C5CE7]/12 text-[#6C5CE7]',
  },
  compress: {
    Icon: Minimize2,
    accent: '#38BDF8',
    frostTint: 'frost-tint-cyan',
    pillCls: 'bg-[#38BDF8]/16 text-[#0284C7]',
  },
  merge: {
    Icon: Combine,
    accent: '#FFBE3D',
    frostTint: 'frost-tint-marigold',
    pillCls: 'bg-[#FFBE3D]/20 text-[#A16207]',
  },
  watermark: {
    Icon: Stamp,
    accent: '#FF6B57',
    frostTint: 'frost-tint-coral',
    pillCls: 'bg-[#FF6B57]/14 text-[#FF6B57]',
  },
  'delete-pages': {
    Icon: FileX,
    accent: '#141416',
    frostTint: 'frost-tint-obsidian',
    pillCls: 'bg-[#141416]/10 text-[#141416]',
  },
  'extract-pages': {
    Icon: Scissors,
    accent: '#38BDF8',
    frostTint: 'frost-tint-cyan',
    pillCls: 'bg-[#38BDF8]/16 text-[#0284C7]',
  },
  'pdf-to-image': {
    Icon: Images,
    accent: '#72B056',
    frostTint: 'frost-tint-sage',
    pillCls: 'bg-[#72B056]/16 text-[#4D7C0F]',
  },
  'image-to-pdf': {
    Icon: Images,
    accent: '#FFBE3D',
    frostTint: 'frost-tint-marigold',
    pillCls: 'bg-[#FFBE3D]/20 text-[#A16207]',
  },
  'pdf-word': {
    Icon: ArrowLeftRight,
    accent: '#6C5CE7',
    frostTint: 'frost-tint-violet',
    pillCls: 'bg-[#6C5CE7]/12 text-[#6C5CE7]',
  },
  'extract-images': {
    Icon: Images,
    accent: '#72B056',
    frostTint: 'frost-tint-sage',
    pillCls: 'bg-[#72B056]/16 text-[#4D7C0F]',
  },
  protect: {
    Icon: Lock,
    accent: '#141416',
    frostTint: 'frost-tint-obsidian',
    pillCls: 'bg-[#141416]/10 text-[#141416]',
  },
};

export function toolVisual(id: string): StudioToolVisual {
  return STUDIO_TOOL_VISUALS[id] ?? STUDIO_TOOL_VISUALS.studio;
}

export const STUDIO_TOOLS: StudioToolMeta[] = [
  {
    id: 'import',
    href: '/import',
    title: 'Import Files',
    shortTitle: 'Import',
    badge: 'Ingest',
    description: 'Import PDFs, Word docs, or images locally',
    glassClass: 'glass-coral',
  },
  {
    id: 'create',
    href: '/create',
    title: 'Create Blank PDF',
    shortTitle: 'Create',
    badge: 'Author',
    description: 'Compose a styled multi-page A4 PDF',
    glassClass: 'glass-hero-coral',
    darkText: true,
  },
  {
    id: 'studio',
    href: '/studio',
    title: 'Studio Reader',
    shortTitle: 'Read',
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
    shortTitle: 'Merge',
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
    shortTitle: 'Extract',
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
  {
    id: 'protect',
    href: '/protect',
    title: 'Protect / Unlock PDF',
    shortTitle: 'Protect PDF',
    badge: 'Secure',
    description: 'AES-256 password encryption or removal',
    glassClass: 'glass-obsidian',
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
