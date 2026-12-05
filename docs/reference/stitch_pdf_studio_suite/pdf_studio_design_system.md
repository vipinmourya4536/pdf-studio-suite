---
name: "PDF Studio — Chromatic Liquid Glass"
description: "Warm alabaster editorial canvas paired with smoked-obsidian docks, jewel-toned liquid glass surfaces, and crisp tabular precision."
---

## Overview

PDF Studio is a tactile, mobile-first PDF workspace and reader built around a warm alabaster editorial canvas (`#F4F1EA`) with drifting ambient color auras and a subtle architectural grid. Primary navigation and annotation tools live inside smoked-obsidian floating pill docks, while quick-launch actions and document cards use jewel-toned translucent glass with specular rim highlights. The interface balances playful chromatic energy with sharp typographic hierarchy and zero-clutter reading focus.

## Colors

The palette pairs a warm alabaster paper ground with deep obsidian ink and five jewel-toned liquid glass accents—Electric Violet for editing and sorting, Sky Cyan for compression and extraction, Marigold Gold for merging and conversion, Coral Sunset for watermarking and imports, and Sage Green for exports and completion. Semantic light and dark roles ensure every text-on-surface pair clears WCAG AA contrast.

```yaml
colors:
  alabaster: "#F4F1EA"
  obsidian: "#141416"
  ink-secondary: "#585A62"
  violet: "#6C5CE7"
  coral: "#FF6B57"
  marigold: "#FFBE3D"
  cyan: "#38BDF8"
  sage: "#72B056"
  light:
    primary: "#3F2ABE"
    on-primary: "#FFFFFF"
    primary-container: "#5848D6"
    on-primary-container: "#DBD6FF"
    secondary: "#B4281F"
    on-secondary: "#FFFFFF"
    secondary-container: "#FD5D4D"
    on-secondary-container: "#610002"
    tertiary: "#004C75"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#00659A"
    on-tertiary-container: "#BDDEFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FCF9F2"
    on-background: "#1C1C18"
    surface: "#FCF9F2"
    surface-dim: "#DCDAD3"
    surface-bright: "#FCF9F2"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F6F3EC"
    surface-container: "#F1EEE7"
    surface-container-high: "#EBE8E1"
    surface-container-highest: "#E5E2DB"
    on-surface: "#1C1C18"
    surface-variant: "#E4E0F3"
    on-surface-variant: "#474554"
    outline: "#787586"
    outline-variant: "#C8C4D7"
    inverse-surface: "#31312C"
    inverse-on-surface: "#F3F0E9"
    inverse-primary: "#C6C0FF"
  dark:
    primary: "#C6C0FF"
    on-primary: "#2700A1"
    primary-container: "#5848D6"
    on-primary-container: "#DBD6FF"
    secondary: "#FFB4A9"
    on-secondary: "#690002"
    secondary-container: "#940D0C"
    on-secondary-container: "#FF9F92"
    tertiary: "#93CCFF"
    on-tertiary: "#003351"
    tertiary-container: "#00659A"
    on-tertiary-container: "#BDDEFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#131410"
    on-background: "#E5E2DB"
    surface: "#131410"
    surface-dim: "#131410"
    surface-bright: "#3A3935"
    surface-container-lowest: "#0E0E0B"
    surface-container-low: "#1C1C18"
    surface-container: "#20201C"
    surface-container-high: "#2A2A26"
    surface-container-highest: "#353530"
    on-surface: "#E5E2DB"
    surface-variant: "#474554"
    on-surface-variant: "#C8C4D7"
    outline: "#928FA0"
    outline-variant: "#474554"
    inverse-surface: "#E5E2DB"
    inverse-on-surface: "#31312C"
    inverse-primary: "#5747D5"
```

## Typography

**Plus Jakarta Sans** anchors all display titles, navigation labels, and body copy with tight display tracking (`-0.03em`) and crisp geometric counters. **JetBrains Mono** handles page counters, file sizes, zoom percentages, and timestamps with `tabular-nums` alignment so numeric readouts never jitter.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 800
    lineHeight: 40px
    letterSpacing: -0.9px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 30px
    fontWeight: 800
    lineHeight: 34px
    letterSpacing: -0.75px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 800
    lineHeight: 30px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 800
    lineHeight: 24px
    letterSpacing: -0.3px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: -0.15px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 800
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0px
    fontFeature: '"tnum" 1'
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0px
    fontFeature: '"tnum" 1'
```

## Layout & Spacing

Mobile screens use a single-column fluid container (`max-w-[480px]`) with `16px` horizontal page margins and `136px` bottom clearance so content scrolls cleanly above the floating smoked-glass pill dock. Card grids use `12px` gutters (`gutter-md`), and internal card padding steps down cleanly (`8px` outer shell + `16px` inner chamber).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is built through **Glassmorphism** and **Tinted Ambient Shadows**:
- **Canvas Ground**: Warm alabaster (`#F4F1EA`) overlaid with a 2.5% architectural hairline grid and soft, blurred ambient color auras.
- **Liquid Glass Cards**: `backdrop-filter: blur(28px) saturate(185%)`, `0.5px` white specular rim borders, top inner highlight (`rgba(255,255,255,0.78)`), and diffused `0 14px 34px -10px` shadows.
- **Smoked-Glass Floating Docks**: High-blur obsidian glass (`rgba(20,20,22,0.88)`) that floats `18px` above the bottom safe area, paired with a detached luminous alabaster action orb.
- **Paper Sheet**: Crisp white `#FFFFFF` sheet inside Studio Reader with a subtle `ring-1` hairline and soft elevation shadow so the document stands apart from the warm alabaster workspace.

## Shapes

Nested concentric radii create a cohesive hardware-like feel: outer Bento and Hero cards use `28px` (`xl`), inner chambers use `20px` (`lg`), nested badges and inputs use `12px` (`DEFAULT`), and navigation docks, action pills, and swatches use full `9999px` capsules.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Motion follows spring-loaded tactile curves (`cubic-bezier(0.32, 0.72, 0, 1)` for docks and sheets, `cubic-bezier(0.22, 1, 0.36, 1)` for press feedback). Interactive cards and buttons compress slightly (`scale(0.965)`) on press, while drawers slide smoothly with backdrop dimming. All motion respects `prefers-reduced-motion` and animates only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-enter:
    duration: 380ms
    delay: 0ms
    timingFunction: cubic-bezier(0.32, 0.72, 0, 1)
  surface-exit:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.32, 0.72, 0, 1)
```

## Voice & Content Strategy

Copy is concise, action-oriented, and free of technical jargon.
- **Tone**: Confident, crisp, and utility-first—labels describe the exact document outcome (`Edit PDF`, `Compress`, `Save & Export`).
- **Capitalisation**: Title Case for screen titles, Bento cards, and navigation tabs; UPPERCASE for compact 10px–11px category badges (`SORT & EDIT`, `RECENT`).
- **Numbers & Units**: File sizes (`2.4 MB`), page counts (`3 / 12`), and zoom levels (`100%`) always use `JetBrains Mono` with `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html`: `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html`: `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html`: `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html`: `typography-display`, `typography-body`, `typography-label`
