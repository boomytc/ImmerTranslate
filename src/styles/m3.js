const M3_COLORS = {
  light: {
    primary: "#0F5C9E",
    onPrimary: "#FFFFFF",
    primaryContainer: "#E3F0FC",
    onPrimaryContainer: "#093257",
    error: "#B42318",
    errorContainer: "#FEE4E2",
    onErrorContainer: "#7A271A",
    warning: "#92400E",
    onWarning: "#FFFFFF",
    warningContainer: "#FEF3C7",
    onWarningContainer: "#5C2806",
    success: "#166534",
    successContainer: "#DCFCE7",
    onSuccessContainer: "#14532D",
    background: "#F4F5F7",
    surface: "#FFFFFF",
    surfaceLow: "#EFF1F5",
    surfaceContainer: "#E8ECF2",
    surfaceHigh: "#DEE4EC",
    surfaceHighest: "#D0D8E3",
    onSurface: "#14181F",
    onSurfaceVariant: "#525B69",
    outline: "#7D8796",
    outlineVariant: "#DCE2EA",
    scrollbarThumb: "#8690A0",
    inverseSurface: "#171B22",
    onInverseSurface: "#EDF1F7",
  },
  dark: {
    primary: "#72BEF8",
    onPrimary: "#08243D",
    primaryContainer: "#133A5C",
    onPrimaryContainer: "#D6ECFE",
    error: "#F8A39D",
    errorContainer: "#531B18",
    onErrorContainer: "#FEE4E2",
    warning: "#F5C15C",
    onWarning: "#3E2400",
    warningContainer: "#453008",
    onWarningContainer: "#FDE68A",
    success: "#6EE7A8",
    successContainer: "#123826",
    onSuccessContainer: "#C6F6D5",
    background: "#101318",
    surface: "#171B22",
    surfaceLow: "#1D222B",
    surfaceContainer: "#242B36",
    surfaceHigh: "#2D3543",
    surfaceHighest: "#394354",
    onSurface: "#EDF1F7",
    onSurfaceVariant: "#9AA6B8",
    outline: "#637083",
    outlineVariant: "#2A313E",
    scrollbarThumb: "#687488",
    inverseSurface: "#EDF1F7",
    onInverseSurface: "#101318",
  },
};

export function resolveM3Colors(mode = "light") {
  return {
    ...(M3_COLORS[mode] || M3_COLORS.light),
  };
}

export function resolveM3ThemeMode(mode = "auto", prefersDark = false) {
  return mode === "dark" || (mode === "auto" && prefersDark) ? "dark" : "light";
}

export function createM3CssVariables(colors) {
  return {
    "--kt-pri": colors.primary,
    "--kt-onpri": colors.onPrimary,
    "--kt-pric": colors.primaryContainer,
    "--kt-onpric": colors.onPrimaryContainer,
    "--kt-grn": colors.success,
    "--kt-grnc": colors.successContainer,
    "--kt-ongrnc": colors.onSuccessContainer,
    "--kt-warn": colors.warning,
    "--kt-onwarn": colors.onWarning,
    "--kt-warnc": colors.warningContainer,
    "--kt-onwarnc": colors.onWarningContainer,
    "--kt-err": colors.error,
    "--kt-errc": colors.errorContainer,
    "--kt-onerrc": colors.onErrorContainer,
    "--kt-bg": colors.background,
    "--kt-sf0": colors.surface,
    "--kt-sf1": colors.surfaceLow,
    "--kt-sf2": colors.surfaceContainer,
    "--kt-sf3": colors.surfaceHigh,
    "--kt-sf4": colors.surfaceHighest,
    "--kt-on": colors.onSurface,
    "--kt-onv": colors.onSurfaceVariant,
    "--kt-line": colors.outline,
    "--kt-linev": colors.outlineVariant,
    "--kt-scrollbar-thumb": colors.scrollbarThumb,
    "--kt-inv": colors.inverseSurface,
    "--kt-oninv": colors.onInverseSurface,
  };
}

export const M3_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans CJK SC", system-ui, sans-serif';

const M3_MONO_FONT_FAMILY =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

// Strict 3-step body scale (15 / 14 / 13 px).
export const M3_TEXT_HEADING = 15;
export const M3_TEXT_BODY = 14;
export const M3_TEXT_SM = 13;

// Desktop motion stays inside 150-220ms with smooth ease-out and zero overshoot.
export const M3_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
export const M3_DURATION = "150ms";
const M3_DURATION_SLOW = "220ms";

// Unified 4-step radius scale: 6 (sm) / 10 (control) / 12 (surface) / 16 (panel).
export const M3_RADIUS_SM = 6;
export const M3_RADIUS_CONTROL = 10;
export const M3_RADIUS_SURFACE = 12;
export const M3_RADIUS_PANEL = 16;

// 4pt chrome spacing scale shared across Options, Popup, and in-page overlays.
const M3_SPACE_XS = 8;
const M3_SPACE_SM = 12;
const M3_SPACE_MD = 16;

export const M3_GLOBAL_CSS = String.raw`
:root[data-kt-m3-root],
:host,
.kt-m3-root {
  --kt-font-sans: ${M3_FONT_FAMILY};
  --kt-font-mono: ${M3_MONO_FONT_FAMILY};
  --kt-text-heading: 0.9375rem;
  --kt-text-body: 0.875rem;
  --kt-text-sm: 0.8125rem;
  --kt-ease: ${M3_EASE};
  --kt-dur: ${M3_DURATION};
  --kt-dur-slow: ${M3_DURATION_SLOW};
  --kt-radius-sm: ${M3_RADIUS_SM}px;
  --kt-radius-control: ${M3_RADIUS_CONTROL}px;
  --kt-radius-surface: ${M3_RADIUS_SURFACE}px;
  --kt-radius-panel: ${M3_RADIUS_PANEL}px;
  --kt-space-xs: ${M3_SPACE_XS}px;
  --kt-space-sm: ${M3_SPACE_SM}px;
  --kt-space-md: ${M3_SPACE_MD}px;
  --kt-chrome-inset: ${M3_SPACE_MD}px;
  --kt-scrim: rgb(17 22 29 / 0.34);
  --kt-glass-blur: blur(18px) saturate(1.4);
  --kt-glass: var(--kt-sf0);
  --kt-liquid: var(--kt-sf0);
  --kt-liquid-tint: var(--kt-pric);
  --kt-liquid-blur: none;
  --kt-shadow-card: 0 1px 2px rgb(20 24 31 / 0.06), 0 4px 12px rgb(20 24 31 / 0.04);
  --kt-shadow-menu: 0 2px 6px rgb(20 24 31 / 0.07), 0 14px 36px rgb(20 24 31 / 0.11);
  --kt-seg-track: var(--kt-sf2);
  --kt-seg-active: var(--kt-sf0);
  --kt-seg-active-border: rgb(20 24 31 / 0.06);
  --kt-seg-active-shadow: 0 1px 2px rgb(20 24 31 / 0.08), 0 1px 1px rgb(20 24 31 / 0.04);
  --kt-shadow-1: 0 1px 3px rgb(20 24 31 / 0.10), 0 2px 8px rgb(20 24 31 / 0.05);
  color: var(--kt-on);
  font-family: var(--kt-font-sans);
  scrollbar-color: var(--kt-scrollbar-thumb) transparent;
  scrollbar-width: auto;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

/* Shadow DOM and isolated roots lock body steps to exact pixels so host root rem never leaks. */
:host,
.kt-m3-root[data-isolate-rem="true"] {
  --kt-text-heading: ${M3_TEXT_HEADING}px;
  --kt-text-body: ${M3_TEXT_BODY}px;
  --kt-text-sm: ${M3_TEXT_SM}px;
}

:root[data-kt-m3-root][data-theme="dark"],
:host([data-theme="dark"]),
.kt-m3-root[data-theme="dark"] {
  --kt-scrim: rgb(0 0 0 / 0.56);
  --kt-shadow-card: 0 1px 2px rgb(0 0 0 / 0.34), 0 6px 18px rgb(0 0 0 / 0.24);
  --kt-shadow-menu: 0 2px 8px rgb(0 0 0 / 0.45), 0 14px 36px rgb(0 0 0 / 0.42);
  --kt-seg-track: #12161D;
  --kt-seg-active: #2A3240;
  --kt-seg-active-border: rgb(255 255 255 / 0.10);
  --kt-seg-active-shadow: 0 1px 2px rgb(0 0 0 / 0.36), inset 0 1px 0 rgb(255 255 255 / 0.06);
  --kt-shadow-1: 0 1px 3px rgb(0 0 0 / 0.48), 0 2px 8px rgb(0 0 0 / 0.34);
}

/* Subtle overlay translucency reserved strictly for top-layer floating overlays and menus. */
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) and (color: color-mix(in oklab, white 50%, transparent)) {
  :root[data-kt-m3-root],
  :host,
  .kt-m3-root {
    --kt-glass: color-mix(in oklab, var(--kt-sf0) 88%, transparent);
    --kt-liquid: color-mix(in oklab, var(--kt-sf0) 88%, transparent);
    --kt-liquid-tint: color-mix(in oklab, var(--kt-pric) 86%, transparent);
    --kt-liquid-blur: blur(18px) saturate(1.4);
  }

  :root[data-kt-m3-root][data-theme="dark"],
  :host([data-theme="dark"]),
  .kt-m3-root[data-theme="dark"] {
    --kt-glass: color-mix(in oklab, var(--kt-sf0) 92%, transparent);
    --kt-liquid: color-mix(in oklab, var(--kt-sf0) 90%, transparent);
    --kt-liquid-tint: color-mix(in oklab, var(--kt-pric) 90%, transparent);
  }
}

.kt-m3-root,
.kt-m3-root *,
.kt-m3-root *::before,
.kt-m3-root *::after {
  box-sizing: border-box;
}

:where(.kt-m3-root button:not(.MuiButtonBase-root)),
.kt-m3-root input,
.kt-m3-root select,
.kt-m3-root textarea {
  font: inherit;
}

.kt-m3-root input,
.kt-m3-root select,
.kt-m3-root textarea { color: inherit; }

.kt-m3-root .MuiInputBase-input {
  box-sizing: content-box;
}

.kt-m3-root h1,
.kt-m3-root h2,
.kt-m3-root h3 {
  text-wrap: balance;
}

.kt-m3-root p {
  text-wrap: pretty;
}

.kt-m3-root button {
  -webkit-tap-highlight-color: transparent;
}

.kt-m3-root :focus {
  outline: 2px solid var(--kt-pri);
  outline-offset: 2px;
}

@supports selector(:focus-visible) {
  .kt-m3-root :focus { outline: none; }
  .kt-m3-root :focus-visible {
    outline: 2px solid var(--kt-pri);
    outline-offset: 2px;
  }
}

@media (forced-colors: active) {
  .kt-m3-root :focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }
}

.kt-m3-root .MuiInputBase-input:focus {
  outline: none;
}

.kt-m3-root .MuiButtonBase-root input:focus,
.kt-m3-root .MuiSlider-input:focus {
  outline: none;
}

@supports selector(:focus-visible) {
  .kt-m3-root .MuiInputBase-input:focus-visible { outline: none; }
  .kt-m3-root .MuiButtonBase-root input:focus-visible,
  .kt-m3-root .MuiSlider-input:focus-visible { outline: none; }
}

@supports not (scrollbar-color: auto) {
  .kt-m3-root ::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }

  .kt-m3-root ::-webkit-scrollbar-thumb {
    background: var(--kt-scrollbar-thumb);
    background-clip: content-box;
    border: 2px solid transparent;
    border-radius: 999px;
  }

  .kt-m3-root ::-webkit-scrollbar-track {
    background: transparent;
  }
}

.kt-m3-root textarea.kt-resizable-textarea:not([aria-hidden="true"])::-webkit-scrollbar {
  width: 16px;
  height: 16px;
}

@supports selector(textarea::-webkit-resizer) {
  .kt-m3-root textarea.kt-resizable-textarea:not([aria-hidden="true"])::-webkit-resizer {
    background-color: transparent;
    background-image: linear-gradient(
      135deg,
      transparent 0 42%,
      var(--kt-onv) 43% 51%,
      transparent 52% 64%,
      var(--kt-onv) 65% 73%,
      transparent 74%
    );
    background-repeat: no-repeat;
    background-position: right 6px bottom 6px;
    background-size: 10px 10px;
  }
}

/* Shared missing-API-key notice styled consistently across Options and overlays. */
.kt-api-key-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--kt-space-xs, 8px);
  padding: var(--kt-space-sm, 12px) var(--kt-space-md, 16px);
  border: 1px solid color-mix(in oklab, var(--kt-warn) 18%, transparent);
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-warnc);
  color: var(--kt-onwarnc);
}

.kt-api-key-empty p {
  margin: 0;
  color: inherit;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.5;
  white-space: normal;
}

.kt-api-key-empty button {
  min-height: 32px;
  padding: 6px 12px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-pri);
  color: var(--kt-onpri);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 600;
  line-height: 1.25;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

@media (hover: hover) {
  .kt-api-key-empty button:hover {
    opacity: 0.92;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .kt-api-key-empty button {
    transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out), transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }

  .kt-api-key-empty button:active {
    transform: scale(0.98);
  }
}

@keyframes kt-m3-rise {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}

@keyframes kt-m3-spin {
  to { transform: rotate(360deg); }
}

/* Compositor-only progress sweep; track consumers set left: 0; width: 42%; transform-origin: left center. */
@keyframes kt-m3-sweep-x {
  0% { transform: translateX(-100%) scaleX(0.45); }
  55%, 100% { transform: translateX(240%) scaleX(0.65); }
}

@keyframes kt-shimmer-bg {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}

@keyframes kt-toast-countdown {
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
}

.kt-expand-inflow {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows var(--kt-dur-slow, 220ms) var(--kt-ease, ease-out),
    opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.kt-expand-inflow[data-open="true"] {
  grid-template-rows: 1fr;
  opacity: 1;
}

.kt-expand-inflow__inner {
  min-height: 0;
  overflow: hidden;
}

.kt-sonner-toast {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--kt-radius-surface, 12px);
  border: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
  color: var(--kt-on);
  box-shadow: var(--kt-shadow-menu);
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.45;
}

.kt-sonner-toast__track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: color-mix(in oklab, var(--kt-pri) 42%, transparent);
  transform-origin: left center;
}

.kt-sonner-toast:hover .kt-sonner-toast__track {
  animation-play-state: paused;
}

.kt-shimmer-lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  padding-block: 2px;
}

.kt-shimmer-line {
  height: 12px;
  border-radius: 6px;
  background-color: var(--kt-sf3);
  background-image: linear-gradient(
    90deg,
    color-mix(in oklab, var(--kt-on) 11%, var(--kt-sf1)) 20%,
    color-mix(in oklab, var(--kt-on) 22%, var(--kt-sf1)) 50%,
    color-mix(in oklab, var(--kt-on) 11%, var(--kt-sf1)) 80%
  );
  background-size: 200% 100%;
}

.kt-shimmer-line--lg { width: 92%; }
.kt-shimmer-line--md { width: 76%; }
.kt-shimmer-line--sm { width: 52%; }

.kt-shimmer-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  padding-block: 2px;
}

.kt-shimmer-skeleton__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
}

.kt-shimmer-skeleton__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-inline-start: auto;
}

.kt-shimmer-skeleton__chip {
  height: 12px;
  width: 84px;
  border-radius: 6px;
}

.kt-shimmer-skeleton__icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
}

.kt-shimmer-skeleton__headword {
  height: 16px;
  width: 38%;
  border-radius: 6px;
}

.kt-shimmer-skeleton__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 2px;
}

.kt-shimmer-skeleton__meta-item {
  height: 12px;
  width: 78px;
  border-radius: 6px;
}

.kt-shimmer-skeleton__meta-item--short {
  width: 64px;
}

.kt-shimmer-skeleton__dict-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.kt-shimmer-skeleton__pos {
  flex: none;
  width: 28px;
  height: 12px;
  border-radius: 6px;
}

.kt-shimmer-skeleton__def {
  flex: 1 1 auto;
  height: 12px;
  border-radius: 6px;
}

.kt-shimmer-skeleton__def--mid {
  max-width: 82%;
}

.kt-shimmer-skeleton__def--short {
  max-width: 64%;
}

.kt-shimmer-skeleton__list {
  display: flex;
  flex-direction: column;
}

.kt-shimmer-skeleton__list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 8px;
  border-bottom: 1px solid var(--kt-linev);
}

.kt-shimmer-skeleton__list-row:last-child {
  border-bottom: 0;
}

.kt-shimmer-skeleton__list-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.kt-shimmer-skeleton__term {
  height: 13px;
  width: 42%;
  border-radius: 6px;
}

.kt-shimmer-skeleton__term--alt {
  width: 34%;
}

.kt-shimmer-skeleton__desc {
  height: 11px;
  width: 78%;
  border-radius: 6px;
}

.kt-shimmer-skeleton__desc--alt {
  width: 66%;
}

.kt-shimmer-skeleton__arrow {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 4px;
}

.kt-m3-select {
  position: relative;
  display: inline-flex;
  min-width: 0;
  width: 100%;
  font-family: var(--kt-font-sans);
}

.kt-m3-select__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border-radius: var(--kt-radius-control, 10px);
  border: 1px solid var(--kt-line);
  background: var(--kt-sf0);
  color: var(--kt-on);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.kt-m3-select--compact .kt-m3-select__trigger {
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
}

.kt-m3-select__trigger:hover:not(:disabled) {
  border-color: var(--kt-line);
  background: var(--kt-sf1);
}

.kt-m3-select__trigger:focus-visible,
.kt-m3-select[data-open="true"] .kt-m3-select__trigger {
  outline: none;
  border-color: var(--kt-pri);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--kt-pri) 18%, transparent);
}

.kt-m3-select__trigger:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.kt-m3-select__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
}

.kt-m3-select__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-m3-select__label--placeholder {
  color: var(--kt-onv);
}

.kt-m3-select__chevron {
  flex: none;
  color: var(--kt-onv);
  font-size: 18px;
  transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.kt-m3-select[data-open="true"] .kt-m3-select__chevron {
  transform: rotate(180deg);
}

.kt-m3-select__menu {
  position: fixed;
  z-index: 2147483647;
  display: flex;
  flex-direction: column;
  min-width: 140px;
  padding: 4px;
  border-radius: var(--kt-radius-surface, 12px);
  border: 1px solid var(--kt-line);
  background: var(--kt-sf0);
  color: var(--kt-on);
  box-shadow: var(--kt-shadow-menu);
  transform-origin: top center;
  animation: kt-m3-select-in 140ms var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.kt-m3-select__menu[data-placement="top"] {
  transform-origin: bottom center;
}

@keyframes kt-m3-select-in {
  from { opacity: 0; transform: scale(0.97) translateY(-4px); }
  to { opacity: 1; transform: none; }
}

.kt-m3-select__search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--kt-linev);
  color: var(--kt-onv);
}

.kt-m3-select__search input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--kt-on);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
}

.kt-m3-select__list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kt-m3-select__group {
  padding: 6px 8px 3px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--kt-onv);
}

.kt-m3-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
  padding: 5px 8px;
  border-radius: 7px;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.35;
  color: var(--kt-on);
  cursor: pointer;
  user-select: none;
  transition: background-color 110ms var(--kt-ease, ease-out);
}

.kt-m3-select__option[data-active="true"] {
  background: var(--kt-sf1);
}

.kt-m3-select__option[aria-selected="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}

.kt-m3-select__option[aria-disabled="true"] {
  opacity: 0.45;
  cursor: not-allowed;
}

.kt-m3-select__option-copy {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-m3-select__option-check {
  flex: none;
  font-size: 15px;
  color: var(--kt-pri);
}

.kt-m3-select__empty {
  padding: 12px 8px;
  text-align: center;
  font-size: var(--kt-text-sm, 13px);
  color: var(--kt-onv);
}

@media (prefers-reduced-motion: no-preference) {
  .kt-shimmer-line {
    animation: kt-shimmer-bg 1.4s linear infinite;
  }
}

@media (prefers-reduced-motion: reduce) {
  :root[data-kt-m3-root] .MuiCircularProgress-svg,
  .kt-m3-root .MuiCircularProgress-svg {
    animation-duration: 3.6s;
  }

  .kt-expand-inflow {
    transition: none;
  }

  .kt-sonner-toast__track {
    animation: none !important;
    display: none;
  }

  .kt-shimmer-line {
    background-image: none;
    background-color: color-mix(in oklab, var(--kt-on) 12%, var(--kt-sf1));
  }

  .kt-m3-select__menu {
    animation: none;
  }

  .kt-m3-select__trigger,
  .kt-m3-select__chevron,
  .kt-m3-select__option {
    transition: none;
  }
}
`;
