---
name: Cents — Bahi Khata (Ink Indigo)
description: Warm editorial paper-and-ink Indian personal finance ledger with Ink Indigo accents, Fraunces headings, IBM Plex Sans tabular numerals, and automatic light/dark system themes.
colors:
  bg-light: "#F7F4EE"
  surface-light: "#FFFDF9"
  surface-alt-light: "#EFEAE0"
  border-light: "#DDD6C8"
  text-light: "#1E1B18"
  text-muted-light: "#5A534B"
  accent-light: "#2B3A67"
  positive-light: "#1B6345"
  negative-light: "#A9221A"
  warning-light: "#8C4F06"
  bg-dark: "#141210"
  surface-dark: "#1D1A17"
  surface-alt-dark: "#26221E"
  border-dark: "#342F29"
  text-dark: "#F3EFE7"
  text-muted-dark: "#B0A89C"
  accent-dark: "#8FA3D9"
  positive-dark: "#5EC295"
  negative-dark: "#F07A76"
  warning-dark: "#E8AE4E"
typography:
  display:
    fontFamily: "var(--font-fraunces), Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "var(--font-fraunces), Georgia, serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "var(--font-fraunces), Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "var(--font-ibm-plex-sans), 'IBM Plex Sans', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "var(--font-ibm-plex-sans), 'IBM Plex Sans', sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
rounded:
  sm: "4px"
  md: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-light}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  card-surface:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-light}"
    rounded: "{rounded.md}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-light}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
  badge-tag:
    backgroundColor: "{colors.surface-alt-light}"
    textColor: "{colors.text-muted-light}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
---

# Design System: Cents — Bahi Khata (Ink Indigo)

## Overview

**Creative North Star: "Bahi Khata — Warm Editorial Paper & Ink Indigo"**

Cents adopts a calm, literary Indian account-book aesthetic rooted in warm paper, crisp `1px` accounting hairlines, serif headings (`Fraunces`), tabular humanist numbers (`IBM Plex Sans`), and Ink Indigo primary actions (`#2B3A67` light / `#8FA3D9` dark). It adapts automatically to the viewer's operating system light or dark preference (`prefers-color-scheme`) while preserving at least `4.5:1` WCAG AA contrast across every foreground/background combination.

**Key Characteristics:**
- Warm light paper (`#F7F4EE`) paired with crisp folio surfaces (`#FFFDF9`) and warm charcoal-brown ink dark mode (`#141210` / `#1D1A17`)
- Ink Indigo reserved for primary buttons, active navigation states, focus indicators, and selection states
- Red reserved strictly for negative currency balances, overdue bills, and error alerts—never used as a primary brand accent or decoration
- Minimal rectangular corners (`4px`–`6px`), zero drop shadows on cards/buttons/inputs (shadows appear ONLY on modal dialogs and mobile bottom sheets), zero glassmorphism, zero gradients, and zero emoji chrome

## Colors

All colors resolve through semantic CSS custom properties in `:root` (Light) and `@media (prefers-color-scheme: dark)` (Dark), with every pair verified `>= 5.9:1` contrast.

### Primary
- **Ink Indigo Light** (`#2B3A67`, 10.86:1 on white paper) & **Ink Indigo Dark** (`#8FA3D9`, 7.48:1 on dark ground): Primary buttons (`text-on-indigo-ink` `#FFFDF9` light / `#121622` dark), active tabs, focus rings, and interactive links.
- **Indigo Wash** (`#ECEFF7` light / `#1E2538` dark): Selected row highlights and active secondary indicators.

### Positive, Negative & Warning
- **Forest Ink** (`#1B6345` light / `#5EC295` dark, tints `#EAF4EE` / `#162A22`): Positive savings, income inflows, and healthy safe-to-spend pace.
- **Ledger Crimson (Negative & Errors Only)** (`#A9221A` light / `#F07A76` dark, tints `#FBECEB` / `#2E1918`): Exclusively negative rupee figures, breached floors, overdue items, and validation errors.
- **Ochre Ink** (`#8C4F06` light / `#E8AE4E` dark, tints `#FDF4E3` / `#2B2214`): Warning buffers, emergency reserve usage, and paused/demo notices.

### Neutral
- **Paper Ground** (`#F7F4EE` light / `#141210` dark): Root canvas.
- **Folio Surface** (`#FFFDF9` light / `#1D1A17` dark): Primary content panes, tables, and form sheets.
- **Toned Inset** (`#EFEAE0` light / `#26221E` dark): Nested stat cells, table headers, and summary strips.
- **Accounting Hairline** (`#DDD6C8` light / `#342F29` dark): `1px` crisp dividers and container borders.
- **Primary Ink** (`#1E1B18` light / `#F3EFE7` dark) & **Muted Ink** (`#5A534B` light / `#B0A89C` dark): High-legibility body copy and tabular numbers.

**The Crimson Restraint Rule.** Red (`negative`) appears ONLY on negative money values, overdue obligations, breached safety floors, and error alerts—never as a decorative fill or general CTA.

## Typography

**Display Font (Headings Only):** `Fraunces` (`next/font/google`, serif)
**Body & Numeric Font:** `IBM Plex Sans` (`next/font/google`, `400`, `500`, `600`, `700` with `latin-ext` coverage)

**Character:** Editorial warmth in headings (`Fraunces` strictly on `<h1>`, `<h2>`, `<h3>`, and `.font-display`) balanced against crisp, straight-sided `IBM Plex Sans` across every form input, ledger table, label, and currency figure (`₹` + `font-variant-numeric: tabular-nums`).

### Hierarchy
- **Display** (`Fraunces`, 700, `1.5rem`–`1.75rem`, `1.15`): Page headlines (`Dashboard`, `Recurring Bills`, `Lendings & Borrowings`).
- **Headline & Title** (`Fraunces`, 600, `1rem`–`1.25rem`, `1.3`): Section headings.
- **Numeric Hero** (`IBM Plex Sans`, 700, `1.75rem`–`2.5rem`, `tabular-nums`): Primary balance and Net Spendable figures.
- **Body & Table Cells** (`IBM Plex Sans`, 400–600, `0.875rem`, `1.5`): Transactions, descriptions, notes, and ledger figures.
- **Label** (`IBM Plex Sans`, 600, `0.6875rem`, `0.06em` uppercase): Column headers and structural micro-labels.

**The Single Numeric Voice Rule.** All rupee totals and figures—including hero balances, daily allowance, tables, and inputs—use `IBM Plex Sans` with `tabular-nums`, never decorative serif numerals or monospace overrides.

## Layout

Desktop left sidebar (`256px` / `288px` on `xl`), sticky solid top bar (`64px`), `max-w-6xl` readable container width, generous vertical spacing, and a `>= 44px` touch-friendly mobile bottom bar. Respects `prefers-reduced-motion` and keeps pinch-zoom enabled.

## Elevation & Depth

**The Flat Ledger Rule.** Surfaces at rest carry ZERO drop shadows and zero backdrop blur (`backdrop-blur` is banned). Hierarchy comes strictly from warm tonal shifts (`canvas` -> `paper` -> `paper-inset`) and crisp `1px` accounting hairlines. Soft shadows (`--shadow-dialog`, `--shadow-sheet`) are reserved exclusively for elevated modal dialogs and mobile bottom sheets.

## Shapes

Architectural rectangular precision: `4px` (`--radius-sm`) on buttons, inputs, selects, checkboxes, and status tags; `6px` (`--radius-md`) on cards, panels, dialogs, and summary containers. Oversized pill badges (`rounded-full`) on status labels are avoided in favor of crisp `4px` bordered tags or inline text indicators.

## Components

### Buttons
- **Shape:** `4px` radius (`min-h-[44px]` touch target on mobile).
- **Primary (`.bh-btn-primary`):** Solid Ink Indigo (`#2B3A67` light / `#8FA3D9` dark), high-contrast inverse text, zero glow shadow.
- **Secondary (`.bh-btn-secondary`):** Paper fill with `1px` hairline border and ink text.
- **Danger (`.bh-btn-danger`):** Reserved exclusively for destructive confirmation (`Negative Tint` background, `Negative` text & hairline border).

### Inputs & Selects
- **Style (`.bh-input`, `.bh-select`):** Crisp paper surface fill, `1px` `hairline-strong` border, `4px` radius, `IBM Plex Sans` `tabular-nums` text, `2px` Ink Indigo focus outline.

### Cards, Tables, Tabs, Toasts & Badges
- **Cards (`.bh-card`):** `1px` `hairline` border, `6px` radius, `shadow: none`, clean internal spacing.
- **Tables (`.bh-table`):** Solid `paper-inset` header row, `1px` hairline horizontal rules between rows, `tabular-nums` numeric alignment.
- **Tabs (`.bh-tabs` / `.bh-tab`):** Segmented `4px`–`6px` toggle container with `1px` border and solid Ink Indigo active state.
- **Toasts (`.bh-toast`):** Flat hairline notice banner (`positive`, `negative`, or `warning` tint) with icon + text.
- **Badges (`.bh-badge`):** Rectangular `4px` micro-labels (never full pills) paired with plain text and crisp `1.5px` stroke icons.

## Do's and Don'ts

### Do:
- **Do** preserve `4.5:1+` contrast in both system Light and Dark modes using semantic CSS tokens.
- **Do** use `Fraunces` solely for headings and `IBM Plex Sans` (`tabular-nums`) for all numbers, `₹` amounts, and body text.
- **Do** keep every card, button, and input flat with `1px` hairlines (`4px`–`6px` radius), reserving shadows solely for dialogs and bottom sheets.

### Don't:
- **Don't** use purple/blue gradients, glassmorphism (`backdrop-blur`), neon glow shadows, Inter/Roboto fonts, or emoji icons in UI chrome.
- **Don't** use red anywhere except negative amounts, overdue commitments, floor breaches, and errors.
- **Don't** hardcode dark-only Tailwind colors (`bg-red-950`, `text-red-200`, `bg-[#...]`) without theme-aware semantic tokens.
