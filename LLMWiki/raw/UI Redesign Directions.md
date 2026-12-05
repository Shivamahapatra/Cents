# UI Redesign Directions — Cents

**Related:** [[Cents Index]] · [[Impeccable UI Audit]] · [[Money Model]] · `seed:7aa6eb14f40e82a0`

**Goal:** Replace Cents' dark-navy SaaS aesthetic (`#051424`, frosted bars, cobalt buttons, uniform `rounded-2xl` cards, pill clutter, and Roboto/system sans) with a calm, warm, human-designed Indian rupee ledger tuned primarily for one-handed phone use and effortless read-only CA review.

**Hard Exclusions:**
- Zero purple/blue gradients, glassmorphism, or neon accents
- Zero Inter / Roboto font defaults
- Zero identical rounded cards stacked monotonously
- Zero emoji icons in UI chrome or pill badges everywhere

---

## Direction 1 — "Bahi Khata" (Warm Editorial Paper & Ink)

- **Mood:** Grounded, literary, intimate, unhurried — inspired by traditional Indian account books and fine stationery distilled into clean, non-skeuomorphic mobile typography.
- **Colour Palette:**
  - **Light:** Background `#F7F4EE`, Surface `#FFFDF9`, Text `#1E1B18` (muted `#645D55`, border `#E5DFD3`), Accent `#9E3B2E` (terracotta ink), Positive `#1E6B4B`, Negative `#B42318`, Warning `#A15C07`
  - **Dark:** Background `#141210`, Surface `#1E1B18`, Text `#F3EFE7` (muted `#A9A196`, border `#2E2924`), Accent `#D97757`, Positive `#4FA87D`, Negative `#E56B6F`, Warning `#E2A03F`
- **Type Pairing (Google Fonts):** Heading **`Fraunces`** + Body & Numeric **`IBM Plex Sans`** (`tabular-nums`)
- **Shape Language:** Minimal crisp corners (`4px`–`6px`), zero drop shadows, zero floating cards — sections separated by `1px` accounting hairlines, solid rectangular buttons, and plain uppercase micro-labels instead of pill chips.
- **Dashboard Hero:** Opens straight onto warm paper with a monumental `44px` tabular **Net Spendable** figure above a thin `1px` rule, paired with today's safe-to-spend pace on the right. Directly underneath sits a calibrated horizontal **floor-runway bar** plotting safety floor, emergency reserve, and upcoming commitments as clean tick marks, followed by a tight borderless accounting strip for `Opening + Income − Spending + Lendings (net) = Total`.

---

## Direction 2 — "Monsoon Slate & Brass" (Calm Architectural Utility)

- **Mood:** Composed, architectural, quietly confident — inspired by Kotah stone, shaded courtyard light, and brushed brass hardware with crisp Swiss numerical clarity.
- **Colour Palette:**
  - **Light:** Background `#F2F3F0`, Surface `#FFFFFF`, Text `#18201E` (muted `#576360`, border `#DDE2DF`), Accent `#1F5C55` (monsoon slate-teal), Positive `#1D6F42`, Negative `#B83227`, Warning `#9A6300`
  - **Dark:** Background `#111615`, Surface `#19211F`, Text `#ECEFE9` (muted `#98A6A2`, border `#283330`), Accent `#4EA89B`, Positive `#52B788`, Negative `#E06C65`, Warning `#D9A043`
- **Type Pairing (Google Fonts):** Heading **`Bricolage Grotesque`** + Body & Numeric **`Source Sans 3`** (`tabular-nums`)
- **Shape Language:** Clean architectural corners (`8px`–`10px`), sharp `1px` structural dividers and flat surfaces at rest (soft elevation only on active modal sheets), asymmetric shell combining a colored header band with clean borderless utility strips rather than identical card boxes.
- **Dashboard Hero:** Anchored by a solid monsoon-slate header band holding the month switcher and a sharp split readout—**Usable Balance** and **Safe to Spend / Day**—immediately above a single segmented **balance-allocation bar** partitioning Total Balance into Emergency Reserve, Upcoming Bills & Borrowed Dues, Safety Floor, and free Net Spendable, followed by the transparent monthly cash-flow equation beneath.

---

## Direction 3 — "Khadi & Ochre" (Warm Civic Minimal)

- **Mood:** Quiet, domestic, approachable, reassuring — warm handloom paper tones paired with generous whitespace and unhurried print restraint.
- **Colour Palette:**
  - **Light:** Background `#F6F2EA`, Surface `#EFE9DD` (inputs `#FBF9F4`), Text `#231F1A` (muted `#6B6258`, border `#E0D7C6`), Accent `#B45309` (warm ochre), Positive `#2E6F40`, Negative `#A62626`, Warning `#9A5804`
  - **Dark:** Background `#171411`, Surface `#221E19`, Text `#F2ECE1` (muted `#A89E90`, border `#352E26`), Accent `#E08E45`, Positive `#5DB075`, Negative `#E0635A`, Warning `#EAB34B`
- **Type Pairing (Google Fonts):** Heading **`Newsreader`** + Body & Numeric **`Public Sans`** (`tabular-nums`)
- **Shape Language:** Gentle tactile curves (`12px` for primary surfaces and sheets, `6px` for inputs and buttons), tonal sand-on-cream layering with minimal borders and no ambient glows, and plain text + crisp line icons (`1.5px` stroke) in place of emojis and pills.
- **Dashboard Hero:** A calm serif month heading opens onto a side-by-side split canvas—**Total Balance** beside **Net Spendable** separated by a single vertical hairline—flowing straight into a compact **"What's spoken for"** list connecting labels (Emergency Reserve, Recurring Bills, Borrowed Dues, Safety Floor) to right-aligned `₹` amounts with subtle dotted leader lines for a two-second phone scan before showing the daily pace.
