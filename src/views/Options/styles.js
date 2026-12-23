import { M3_TEXT_BODY, M3_TEXT_HEADING, M3_TEXT_SM } from "../../styles/m3";

const NARROW_OPTIONS_MAIN_STYLES = String.raw`
  .kt-overview-strip { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
  .kt-overview-strip__status { flex: 0 1 auto; flex-wrap: wrap; gap: 2px 8px; }
  .kt-overview-strip__action { width: 100%; margin-inline-start: 0; }
  .kt-sync-methods { grid-template-columns: 1fr; }
  .kt-form-grid,
  .kt-form-grid--3 { grid-template-columns: 1fr; }
  .kt-fab-appearance-layout { grid-template-columns: 1fr; gap: 18px; }
  .kt-settings-row { align-items: flex-start; flex-direction: column; gap: 10px; padding: 12px 14px; }
  .kt-settings-row__control,
  .kt-settings-row--sync-field .kt-settings-row__control,
  .kt-settings-row__control:where(:has(> .MuiButton-root)),
  .kt-settings-row__control:where(:has(> .kt-settings-segmented--trigger)) { width: 100%; min-width: 0; max-width: none; justify-content: stretch; }
  .kt-sync-skeleton__input { width: 100%; max-width: none; }
  .kt-settings-row__control .kt-settings-select,
  .kt-settings-segmented,
  .kt-settings-range { width: 100%; max-width: none; }
  .kt-settings-segmented > button { padding-inline: 8px; }
  .kt-settings-segmented--trigger { grid-template-columns: repeat(2, minmax(0, 1fr)); display: grid; border-radius: var(--kt-radius-control, 10px); }
`;

export const OPTIONS_STYLES = String.raw`
.kt-options-shell {
  --kt-settings-heading-size: ${M3_TEXT_HEADING / 16}rem;
  --kt-settings-font-size: ${M3_TEXT_BODY / 16}rem;
  --kt-settings-helper-font-size: ${M3_TEXT_SM / 16}rem;
  --kt-settings-control-width: 280px;
  min-height: 100vh;
  background: var(--kt-bg);
  color: var(--kt-on);
}
.kt-options-background { position: relative; z-index: 0; }
.kt-options-compact-header { display: none; }
.kt-options-layout { min-height: 100vh; display: grid; grid-template-columns: 256px minmax(0, 1fr); }
.kt-options-sidebar {
  width: 256px;
  height: 100vh;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  z-index: 20;
  overflow: hidden;
  border-right: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
}
.kt-options-brand-row {
  min-height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--kt-space-xs, 8px);
  padding: 14px 12px 10px 18px;
}
.kt-options-brand {
  min-width: 0;
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--kt-on);
  text-decoration: none;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-options-brand img { border-radius: var(--kt-radius-sm, 6px); flex: none; }
.kt-options-brand__name {
  display: block;
  min-width: 0;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-options-search {
  display: flex;
  align-items: center;
  gap: var(--kt-space-xs, 8px);
  min-height: 36px;
  margin: 0 14px 12px;
  padding: 0 12px;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-bg);
  color: var(--kt-onv);
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-options-search:hover { border-color: var(--kt-on); }
.kt-options-search:focus-within {
  border-color: var(--kt-pri);
  background: var(--kt-sf0);
  box-shadow: 0 0 0 1px var(--kt-pri);
}
@media (forced-colors: active) {
  .kt-options-search:focus-within { outline: 2px solid Highlight; outline-offset: 1px; }
}
.kt-options-search svg { width: 18px; height: 18px; flex: none; color: var(--kt-onv); }
.kt-options-nav { flex: 1; overflow-y: auto; padding: 4px 10px 16px; }
.kt-options-nav__group { margin-top: 16px; }
.kt-options-nav__group:first-child { margin-top: 0; }
.kt-options-nav__label {
  margin: 0 10px 6px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0;
  text-transform: none;
}
.kt-options-nav__list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.kt-options-nav__link {
  min-height: 36px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: var(--kt-radius-control, 10px);
  color: var(--kt-onv);
  text-decoration: none;
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  line-height: 1.35;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-options-nav__link:hover { background: var(--kt-sf1); color: var(--kt-on); }
}
@media (prefers-reduced-motion: no-preference) {
  .kt-options-nav__link {
    transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
  .kt-options-nav__link:active { transform: scale(0.99); }
}
.kt-options-nav__link.active {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}
.kt-options-nav__link svg { width: 18px; height: 18px; flex: none; }
.kt-options-sidebar__close {
  width: 36px;
  height: 36px;
  flex: none;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-onv);
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-options-sidebar__close:hover { background: var(--kt-sf1); color: var(--kt-on); }
}
.kt-options-sidebar__close svg { width: 20px; height: 20px; }
.kt-options-overlay { display: none; }

.kt-options-main {
  min-width: 0;
  padding: 32px clamp(24px, 4.5vw, 64px) 72px;
  container-name: options-main;
  container-type: inline-size;
}
.kt-options-main__inner { width: min(790px, 100%); margin: 0 auto; }
.kt-options-main__inner--wide { width: min(1120px, 100%); }
.kt-options-page-header { margin: 0 0 22px; }
.kt-options-page-header h1 {
  margin: 0;
  color: var(--kt-on);
  font-size: 1.625rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.2;
}
.kt-options-page-header h1:lang(zh) { letter-spacing: -0.01em; }
.kt-options-page { min-width: 0; }

.kt-options-page .MuiAlert-root {
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  color: var(--kt-on);
}
.kt-options-page .MuiTextField-root { min-width: 0; }
.kt-options-page .MuiInputLabel-root.MuiInputLabel-shrink {
  max-width: calc(125% - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-options-page .MuiFormControlLabel-root { min-height: 36px; gap: 8px; margin-inline: 0; }
.kt-options-page .MuiFormControlLabel-label {
  font-size: var(--kt-settings-font-size);
  font-weight: 500;
}
.kt-options-page .MuiAccordion-root {
  border: 0;
  border-bottom: 1px solid var(--kt-linev);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.kt-options-page .MuiAccordion-root.Mui-expanded { margin-block: 0; }
.kt-options-page .MuiAccordion-root:not(:last-child) { margin-bottom: 4px; }
.kt-options-page .MuiAccordionSummary-root { min-height: 52px; padding-inline: 12px; }
.kt-options-page .MuiButton-root { white-space: nowrap; }
.kt-options-page .MuiTabs-root { width: fit-content; max-width: 100%; }
.kt-options-page img { max-width: 100%; height: auto; }
.kt-options-page pre,
.kt-options-page table { max-width: 100%; display: block; overflow: auto; }
.kt-options-page pre {
  padding: 14px;
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf0);
  font-family: var(--kt-font-mono);
  font-size: var(--kt-text-sm, 0.8125rem);
}
.kt-options-page code,
.kt-options-page a { overflow-wrap: anywhere; }
.kt-options-page pre > code { min-width: 100%; display: block; overflow-wrap: normal; }

.kt-settings-section { margin-top: 32px; }
.kt-settings-section:first-child { margin-top: 0; }
.kt-settings-section + .kt-expand-inflow[data-open="true"] { margin-top: 32px; }
.kt-settings-section + .kt-expand-inflow[data-open="true"]:has(.kt-settings-section--continued) { margin-top: 12px; }
.kt-settings-section--continued { margin-top: 0 !important; }
.kt-settings-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 10px;
}
.kt-settings-section__header > h2,
.kt-settings-section > h2 {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-settings-heading-size);
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.35;
}
.kt-settings-section > h2 { margin-bottom: 10px; }
.kt-settings-section__action { flex: none; display: flex; align-items: center; gap: 8px; }

.kt-settings-card {
  margin: 0;
  padding: 4px 0;
  list-style: none;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  overflow: hidden;
}
.kt-settings-row {
  position: relative;
  width: auto;
  min-height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 13px 18px;
  margin-inline: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-settings-row:not(:last-child)::after {
  content: "";
  position: absolute;
  inset-inline: 18px;
  bottom: 0;
  height: 1px;
  background: color-mix(in oklab, var(--kt-linev) 65%, transparent);
  pointer-events: none;
}
.kt-settings-row--interactive {
  cursor: pointer;
}
@media (hover: hover) {
  .kt-settings-row--interactive:hover {
    background: var(--kt-sf1);
  }
  .kt-settings-row--interactive:hover .kt-settings-row__chevron {
    color: var(--kt-on);
    transform: translateX(2px);
  }
}
.kt-settings-row--interactive:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--kt-pri);
  border-radius: var(--kt-radius-control, 10px);
}
.kt-settings-row--skeleton {
  pointer-events: none;
}
.kt-settings-skeleton__label {
  display: block;
  width: 168px;
  max-width: 50%;
  height: 14px;
  border-radius: 6px;
  background: var(--kt-sf2);
}
.kt-settings-skeleton__control {
  display: block;
  width: 92px;
  height: 24px;
  border-radius: 6px;
  background: var(--kt-sf2);
}
.kt-settings-row__copy { min-width: 0; flex: 1; }
.kt-settings-row__label-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
}
.kt-settings-row__label {
  display: block;
  color: var(--kt-on);
  font-size: var(--kt-settings-font-size);
  font-weight: 500;
  line-height: 1.4;
}
label.kt-settings-row__label { cursor: pointer; }
.kt-field-help-trigger {
  width: 20px;
  height: 20px;
  flex: none;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--kt-onv);
  opacity: 0.72;
  cursor: help;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-field-help-trigger svg { width: 15px; height: 15px; }
.kt-field-help-trigger:hover,
.kt-field-help-trigger:focus-visible {
  opacity: 1;
  background: var(--kt-sf2);
  color: var(--kt-on);
}
.kt-settings-row__desc {
  display: block;
  margin-top: 3px;
  color: var(--kt-onv);
  font-size: var(--kt-settings-helper-font-size);
  line-height: 1.45;
}
.kt-settings-row__chevron {
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--kt-onv);
  transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-settings-row__control {
  width: var(--kt-settings-control-width);
  min-width: 0;
  max-width: 56%;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.kt-settings-row__control:where(:has(> .MuiButton-root)),
.kt-settings-row__control:where(:has(> .kt-settings-segmented--trigger)) {
  width: auto;
  min-width: var(--kt-settings-control-width);
  max-width: 62%;
  flex-wrap: wrap;
}
.kt-settings-row__control > .MuiFormControl-root { width: 100%; }
.kt-settings-row__control .MuiInputBase-root { font-size: var(--kt-settings-font-size); }
.kt-settings-row__control .MuiFilledInput-root { min-height: 36px; }
.kt-settings-row__control .MuiFilledInput-input:not(textarea) { padding-block: 7px; }
.kt-settings-row--stacked { align-items: flex-start; flex-direction: column; gap: 10px; }
.kt-settings-row--stacked .kt-settings-row__control { width: 100%; min-width: 0; max-width: none; justify-content: stretch; }
.kt-settings-row--stacked .kt-settings-row__control > .kt-domain-chips { width: 100%; }
.kt-settings-row__control .kt-settings-select { width: 100%; min-width: 0; max-width: 100%; }
.kt-settings-select .kt-m3-select__trigger {
  height: 36px;
  padding: 0 10px 0 12px;
  font-size: var(--kt-settings-font-size);
  font-weight: 500;
}

.kt-settings-segmented {
  position: relative;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 36px;
  gap: 2px;
  overflow: hidden;
  padding: 3px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-seg-track, var(--kt-sf2));
  box-shadow: none;
}
.kt-settings-segmented > button {
  position: relative;
  z-index: 1;
  min-width: 0;
  min-height: 30px;
  flex: 1 1 0;
  overflow: hidden;
  padding: 4px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--kt-onv);
  font-size: var(--kt-settings-font-size);
  font-weight: 500;
  line-height: 1.35;
  text-transform: none;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  white-space: normal;
}
.kt-settings-segmented > button.MuiToggleButtonGroup-grouped {
  border: 0;
  margin-left: 0;
  border-radius: 8px;
}
.kt-settings-segmented > button.Mui-selected {
  background: var(--kt-seg-active, var(--kt-sf0));
  color: var(--kt-on);
  box-shadow: 0 0 0 1px var(--kt-seg-active-border, transparent), var(--kt-seg-active-shadow, var(--kt-shadow-card));
}
@media (hover: hover) {
  .kt-settings-segmented > button:hover {
    background: color-mix(in oklab, var(--kt-on) 5%, transparent);
    color: var(--kt-on);
  }
  .kt-settings-segmented > button.Mui-selected:hover {
    background: var(--kt-seg-active, var(--kt-sf0));
  }
}
.kt-settings-segmented__label { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
.kt-settings-segmented--numeric .kt-settings-segmented__label { font-variant-numeric: tabular-nums; }
.kt-settings-segmented > button svg { width: 16px; height: 16px; flex: none; }
.kt-settings-segmented > button:focus { outline: none; box-shadow: inset 0 0 0 2px var(--kt-pri); }
@supports selector(:focus-visible) {
  .kt-settings-segmented > button:focus { box-shadow: none; }
  .kt-settings-segmented > button:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--kt-pri); }
}
@media (forced-colors: active) {
  .kt-settings-segmented > button:focus-visible {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
  .kt-settings-segmented > button.Mui-selected {
    border: 1px solid Highlight;
  }
}

.kt-settings-range {
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(100px, 1fr) max-content;
  align-items: center;
  gap: 12px;
}
.kt-settings-range .MuiSlider-root { color: var(--kt-pri); }
.kt-settings-range output,
.kt-settings-range__output {
  min-width: 64px;
  padding: 5px 8px;
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-sm, 6px);
  background: var(--kt-sf0);
  color: var(--kt-on);
  font-family: var(--kt-font-sans);
  font-variant-numeric: tabular-nums;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  text-align: center;
  white-space: nowrap;
}

.kt-settings-keys {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
}
.kt-settings-keys kbd {
  min-width: 26px;
  padding: 3px 7px;
  border: 1px solid var(--kt-line);
  border-bottom-width: 2px;
  border-radius: var(--kt-radius-sm, 6px);
  background: var(--kt-sf0);
  color: var(--kt-on);
  font-family: var(--kt-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
}
.kt-settings-keys--empty {
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
}

/* Compact 1-line collapsible usage note replacing page-top Alert walls. */
.kt-settings-disclosure {
  margin: 0 0 16px;
}
.kt-settings-disclosure__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 4px 10px 4px 6px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-onv);
  font: inherit;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-settings-disclosure__trigger:hover {
    background: var(--kt-sf1);
    color: var(--kt-on);
  }
}
.kt-settings-disclosure__icon {
  width: 18px;
  height: 18px;
  transform: rotate(-90deg);
}
@media (prefers-reduced-motion: no-preference) {
  .kt-settings-disclosure__icon {
    transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
}
.kt-settings-disclosure--open .kt-settings-disclosure__icon {
  transform: rotate(0deg);
}
.kt-settings-disclosure__content {
  margin-top: 8px;
  padding: 12px 16px;
  border-inline-start: 2px solid var(--kt-line);
  border-radius: 0 var(--kt-radius-control, 10px) var(--kt-radius-control, 10px) 0;
  background: var(--kt-sf1);
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.55;
}
.kt-settings-disclosure__content p { margin: 0; }
.kt-settings-disclosure__content p + p { margin-top: 6px; }
.kt-settings-disclosure__content ul { margin: 0; padding-inline-start: 18px; }
.kt-settings-disclosure__content li + li { margin-top: 4px; }

.kt-settings-advanced-shell { margin-top: 12px; }
.kt-settings-advanced.MuiAccordion-root,
.kt-settings-advanced.MuiAccordion-root.Mui-expanded {
  margin: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  box-shadow: none;
}
.kt-settings-advanced .MuiAccordionSummary-root {
  min-height: 46px;
  padding: 0 18px;
  color: var(--kt-pri);
  font-size: var(--kt-settings-font-size);
  font-weight: 600;
}
.kt-settings-advanced .MuiAccordionSummary-content { margin-block: 10px; }
.kt-settings-advanced .MuiAccordionSummary-expandIconWrapper { color: var(--kt-pri); }
.kt-settings-advanced .kt-settings-advanced__content {
  padding: 12px 18px 18px;
  border-top: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-settings-advanced-shell--rows .kt-settings-advanced__content { padding: 4px 0; }
.kt-settings-advanced__rows { margin: 0; padding: 0; list-style: none; }
.kt-settings-advanced__grid-item { list-style: none; padding: 16px 0; }
.kt-settings-advanced__content > .MuiTextField-root { width: 100%; margin-top: 12px; }
.kt-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
  min-width: 0;
}
.kt-form-grid--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.kt-form-grid__full {
  grid-column: 1 / -1;
}
.kt-settings-card .MuiButton-root { padding-inline: 14px; }
.kt-settings-card .MuiSwitch-root { margin-inline: 2px; }

.kt-shortcut-input { width: 100%; min-width: 0; align-items: center; }
.kt-shortcut-input .MuiIconButton-root { width: 34px; height: 34px; flex: none; }

/* Numeric inputs use tabular numerals in body sans so values stay aligned while editing. */
.kt-options-page input[inputmode="numeric"],
.kt-options-page input[inputmode="decimal"] {
  font-variant-numeric: tabular-nums;
}

/* Warning strip for Welcome and no-service warning in OverviewHero. */
.kt-overview-strip {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  margin: 0 0 24px;
  padding: 14px 18px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  color: var(--kt-on);
}
.kt-overview-strip--warn {
  background: var(--kt-warnc);
  color: var(--kt-onwarnc);
}
.kt-overview-strip__status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: none;
}
.kt-overview-strip--warn .kt-overview-strip__status {
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: 2px 8px;
}
.kt-overview-strip__title {
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}
.kt-overview-strip__meta {
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  white-space: nowrap;
}
.kt-overview-strip--warn .kt-overview-strip__meta {
  color: inherit;
  white-space: normal;
}
.kt-overview-strip__action { flex: none; margin-inline-start: auto; }

/* Shared master-detail workbench primitives: borderless tinted surfaces, constant-weight selection, skeletons. */
.kt-master-detail {
  display: grid;
  grid-template-columns: 292px minmax(0, 1fr);
  gap: 24px;
  align-items: start;
  min-width: 0;
}
.kt-master-rail {
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 24px;
  max-height: calc(100vh - 48px);
  padding: 12px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-master-rail__header {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px 10px;
  margin-bottom: 6px;
  border-bottom: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-master-rail__list {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  scrollbar-gutter: stable;
}
.kt-master-rail__group {
  margin: 12px 8px 4px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
}
.kt-master-rail__group:first-child { margin-top: 2px; }
.kt-master-rail__empty {
  padding: 20px 12px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  text-align: center;
}
.kt-master-rail__more-item {
  list-style: none;
  margin-top: 4px;
}
.kt-master-rail__more-btn.MuiButton-root {
  width: 100%;
  justify-content: flex-start;
  padding: 6px 10px;
  border-radius: var(--kt-radius-control, 10px);
  color: var(--kt-pri);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
}
.kt-master-row {
  position: relative;
  min-width: 0;
  width: 100%;
  border-bottom: 0;
}
.kt-master-row__btn.MuiListItemButton-root {
  min-width: 0;
  width: 100%;
  min-height: 48px;
  padding: 8px 10px;
  gap: 8px;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-on);
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-master-row__btn.MuiListItemButton-root:hover {
    background: var(--kt-sf1);
  }
}
.kt-master-row__btn.MuiListItemButton-root.Mui-selected {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}
.kt-master-row__btn.MuiListItemButton-root.Mui-selected:hover {
  background: var(--kt-pric);
}
.kt-master-row__icon {
  flex: none;
  color: var(--kt-onv);
  transition: color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-master-row__btn.MuiListItemButton-root.Mui-selected .kt-master-row__icon {
  color: var(--kt-onpric);
}
.kt-master-row__btn.MuiListItemButton-root.Mui-selected .kt-master-row__secondary {
  color: var(--kt-onpric);
}
.kt-master-row__btn--dragover.MuiListItemButton-root {
  box-shadow: inset 0 0 0 2px var(--kt-pri);
}
.kt-master-row__title {
  display: block;
  min-width: 0;
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.kt-master-row__secondary {
  display: block;
  margin-top: 2px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-master-row__secondary--warn {
  color: var(--kt-err);
  font-weight: 500;
}
.kt-master-row__dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  margin-inline-start: 4px;
}
.kt-master-row__dot--warn {
  background: var(--kt-err);
}
.kt-master-detail-pane {
  min-width: 0;
  padding: 22px 24px 26px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-master-detail-pane .kt-settings-card,
.kt-master-detail-pane .kt-settings-advanced.MuiAccordion-root,
.kt-master-detail-pane .kt-settings-advanced.MuiAccordion-root.Mui-expanded,
.kt-master-detail-pane .kt-style-builder,
.kt-master-detail-pane .kt-api-diagnostic,
.kt-master-detail-pane .kt-empty-state {
  border: 0;
  background: var(--kt-sf1);
}
.kt-master-skeleton {
  pointer-events: none;
  user-select: none;
}
.kt-master-skeleton__rail {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kt-master-skeleton__pane {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.kt-master-skeleton__row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-master-skeleton__bar {
  display: block;
  width: 72%;
  height: 14px;
  border-radius: 6px;
  background: var(--kt-sf2);
}
.kt-master-skeleton__bar--title {
  width: 42%;
  height: 20px;
}
.kt-master-skeleton__bar--subtitle {
  width: 65%;
  height: 12px;
}
.kt-master-skeleton__bar--short {
  width: 34%;
  height: 12px;
}
.kt-master-skeleton__field {
  height: 40px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf1);
}
.kt-master-skeleton__block {
  height: 120px;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf1);
}
.kt-detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-detail-header__copy { min-width: 0; flex: 1; }
.kt-detail-header__title {
  margin: 0;
  color: var(--kt-on);
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.35;
}
.kt-detail-header__badge {
  display: inline-block;
  margin-top: 5px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--kt-sf1);
  color: var(--kt-onv);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.4;
}
.kt-detail-header__meta {
  margin: 6px 0 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.45;
}
.kt-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  margin-bottom: 16px;
}
.kt-toolbar-row__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kt-bulk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  margin-bottom: 16px;
  padding: 8px 14px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-bulk-bar__count {
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--kt-on);
}
.kt-field-subgroup {
  padding-top: 18px;
  border-top: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-field-subgroup__title {
  margin: 0 0 12px;
  color: var(--kt-on);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
}
.kt-inline-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
}
.kt-inline-status--ok { color: var(--kt-grn); }
.kt-inline-status--warn { color: var(--kt-warn); }
.kt-inline-status--err { color: var(--kt-err); }
.kt-preview-stage {
  padding: 0;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  overflow: hidden;
}
.kt-preview-stage__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 12px 16px;
  margin-bottom: 0;
  border-bottom: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
  background: var(--kt-sf0);
}
.kt-preview-stage__title {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 600;
  line-height: 1.4;
}
.kt-preview-stage__toggle {
  width: auto;
  min-width: 188px;
}

/* StylesSetting live bilingual reading preview inside detail pane */
.kt-style-preview {
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  overflow: hidden;
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-style-preview__stage {
  position: relative;
  padding: 16px 20px 22px;
  background: var(--kt-bg);
  color: var(--kt-on);
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-style-preview__toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 12px;
}
.kt-style-preview__toggle {
  width: auto;
  min-width: 168px;
}
.kt-style-stage__canvas {
  padding: 20px 22px;
  border: 0;
  border-radius: 0;
  background: var(--kt-sf0);
  color: var(--kt-on);
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-style-stage__source,
.kt-style-stage__translation {
  margin: 0;
  font-size: var(--kt-text-heading, 0.9375rem);
  line-height: 1.65;
}
.kt-style-stage__translation { margin-top: 8px; }
.kt-style-list-btn.MuiListItemButton-root {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 10px;
  min-height: 58px;
}
.kt-style-list-btn__name {
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.kt-style-list-btn__sample {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.45;
  color: var(--kt-on);
}
.kt-style-list-btn.Mui-selected .kt-style-list-btn__sample {
  color: var(--kt-onpric);
}
.kt-m3-root[data-theme="dark"] .kt-style-list-btn.Mui-selected .kt-style-list-btn__sample {
  padding: 1px 6px;
  border-radius: 5px;
  background: color-mix(in oklab, #0b0e14 68%, transparent);
  color: var(--kt-on);
}

/* Subtitle live cinema preview & aligned style controls */
.kt-subtitle-workbench {
  display: grid;
  grid-template-columns: minmax(340px, 420px) minmax(0, 1fr);
  gap: 28px;
  align-items: start;
  min-width: 0;
}
.kt-subtitle-workbench__preview {
  position: sticky;
  top: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.kt-subtitle-workbench__controls {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}
.kt-subtitle-workbench__controls > .kt-settings-section {
  margin-top: 0;
}
.kt-subtitle-workbench__quick {
  margin: 0;
  padding: 4px 0;
  list-style: none;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  overflow: hidden;
}
.kt-subtitle-workbench__quick > .kt-settings-card {
  padding: 0;
  border-radius: 0;
  background: transparent;
}
.kt-subtitle-workbench__quick .kt-settings-row {
  min-height: 46px;
  padding: 10px 16px;
  gap: 14px;
}
.kt-subtitle-workbench__quick .kt-settings-row:not(:last-child)::after {
  inset-inline: 16px;
  background: color-mix(in oklab, var(--kt-linev) 55%, transparent);
}
.kt-subtitle-workbench__quick .kt-settings-row__control {
  width: auto;
  min-width: 0;
  max-width: none;
}
.kt-subtitle-workbench__quick .kt-settings-row--stacked .kt-settings-row__control {
  width: 100%;
}
.kt-subtitle-workbench__quick .kt-settings-segmented {
  min-height: 32px;
}
.kt-subtitle-workbench__quick .kt-settings-segmented > button {
  min-height: 26px;
  padding: 3px 10px;
  font-size: var(--kt-text-sm, 0.8125rem);
}
.kt-subtitle-stage__canvas {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  min-height: 156px;
  padding: 20px;
  border: 0;
  border-radius: 0;
  overflow: hidden;
}
.kt-subtitle-stage__canvas--dark {
  background: #161b22;
}
.kt-subtitle-stage__canvas--light {
  background: #eaeef4;
}
.kt-color-swatch {
  width: 38px;
  height: 38px;
  flex: none;
  padding: 0;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf0);
  cursor: pointer;
}
.kt-color-swatch::-webkit-color-swatch-wrapper { padding: 3px; }
.kt-color-swatch::-webkit-color-swatch { border: 0; border-radius: 6px; }
.kt-color-swatch::-moz-color-swatch { border: 0; border-radius: 6px; }

/* FabAppearanceSetting neutral desktop webpage-edge preview */
.kt-fab-appearance {
  padding: 18px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-fab-appearance-layout {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  align-items: start;
  gap: 24px;
}
.kt-fab-preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.kt-fab-preview__toolbar,
.kt-fab-preview__toggle {
  width: 100%;
}
.kt-fab-appearance-controls { min-width: 0; }
.kt-fab-appearance-controls__list {
  padding: 0;
  background: transparent;
  border-radius: 0;
}
.kt-fab-appearance-controls__list .kt-settings-row {
  padding: 10px 0;
}
.kt-fab-appearance-controls__list .kt-settings-row:first-child {
  padding-top: 2px;
}
.kt-fab-appearance-controls__list .kt-settings-row:last-child {
  padding-bottom: 2px;
}
.kt-fab-appearance-controls__list .kt-settings-row:not(:last-child)::after {
  inset-inline: 0;
}
.kt-fab-preview-stage {
  position: relative;
  height: 164px;
  overflow: hidden;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-bg);
}
.kt-fab-preview-page {
  position: absolute;
  inset: 16px 40px 24px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}
.kt-fab-preview-line {
  height: 8px;
  border-radius: 4px;
  background: var(--kt-sf3);
}
.kt-fab-preview-line--short { width: 64%; }
.kt-fab-preview-line--mid { width: 84%; }
.kt-fab-preview-dock {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
}
.kt-fab-preview-dock--half-hide {
  right: 0;
  transform: translate(50%, -50%);
}
.kt-fab-preview-dock--half-hide.kt-fab-preview-dock--active {
  right: 12px;
  transform: translate(0, -50%);
}
.kt-fab-preview-opacity {
  display: grid;
  place-items: center;
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (prefers-reduced-motion: no-preference) {
  .kt-fab-preview-dock {
    transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out), right var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
}

/* Prompts variable menu & read-only content blocks */
.kt-prompt-field-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.kt-prompt-field-header__label {
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
}
.kt-prompt-var-item.MuiMenuItem-root {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-block: 8px;
}
.kt-prompt-var-item__token {
  flex: none;
  font-family: var(--kt-font-mono);
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-pri);
  line-height: 1.45;
}
.kt-prompt-var-item__info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  text-align: right;
}
.kt-prompt-var-item__desc {
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-on);
  line-height: 1.35;
}
.kt-prompt-var-item__sample {
  font-size: 0.75rem;
  font-family: var(--kt-font-mono);
  color: var(--kt-onv);
  line-height: 1.3;
}
.kt-options-page pre.kt-prompt-readonly-block {
  margin: 0;
  padding: 14px 16px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf1);
  color: var(--kt-on);
  font-family: var(--kt-font-mono);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 360px;
  overflow-y: auto;
}
.kt-readonly-field .MuiInputBase-input.Mui-disabled,
.kt-readonly-field .MuiSelect-select.Mui-disabled {
  -webkit-text-fill-color: var(--kt-onv);
  color: var(--kt-onv);
  opacity: 1;
}
.kt-readonly-field .MuiInputBase-input.Mui-disabled::placeholder {
  -webkit-text-fill-color: var(--kt-onv);
  opacity: 0.78;
}
.kt-readonly-field .MuiInputLabel-root.Mui-disabled {
  color: var(--kt-onv);
}

.kt-empty-state {
  min-height: 136px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px 24px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  color: var(--kt-onv);
  text-align: center;
  font-size: var(--kt-text-body, 0.875rem);
}
.kt-empty-state__title {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
}
.kt-empty-state__desc {
  margin: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.5;
}
.kt-empty-state__actions {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.kt-api-master-detail { min-width: 0; }
.kt-api-list { margin: 0; padding: 0; list-style: none; scrollbar-gutter: stable; }
.kt-api-list__item,
.kt-api-list__card { min-width: 0; width: 100%; }
.kt-api-provider-icon {
  width: 34px;
  height: 34px;
  border: 1px solid var(--kt-linev);
  border-radius: 50%;
  background: var(--kt-sf0);
}
.kt-m3-root[data-theme="dark"] .kt-api-provider-icon {
  background: #F4F6FA;
  border-color: rgb(255 255 255 / 0.16);
}
.kt-api-detail {
  min-width: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .kt-api-detail { animation: kt-m3-rise var(--kt-dur, 150ms) var(--kt-ease, ease-out); }
}
.kt-api-detail__header { padding-bottom: 14px; border-bottom: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent); }
.kt-api-detail__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.4;
}
.kt-api-detail__footer { padding-top: 14px; border-top: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent); }
.kt-api-diagnostic {
  margin-top: 12px;
  padding: 12px 14px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf1);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kt-api-diagnostic__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.kt-api-diagnostic__status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
}
.kt-api-diagnostic--ok .kt-api-diagnostic__status { color: var(--kt-grn); }
.kt-api-diagnostic--fail .kt-api-diagnostic__status { color: var(--kt-err); }
.kt-api-diagnostic__latency {
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  color: var(--kt-onv);
}
.kt-api-diagnostic__sample {
  display: grid;
  gap: 4px;
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.5;
  padding-top: 6px;
  border-top: 1px solid var(--kt-linev);
}
.kt-api-diagnostic__src { color: var(--kt-onv); }
.kt-api-diagnostic__tr { color: var(--kt-on); font-weight: 500; }
.kt-api-diagnostic__raw {
  margin: 0;
  padding: 10px;
  max-height: 200px;
  overflow: auto;
  font-size: 12px;
}
.kt-api-list__avatar-icon {
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-api-list__check-hover {
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-master-row:hover .kt-api-list__check-hover,
.kt-api-list__avatar:focus-within .kt-api-list__check-hover,
.kt-api-list__check-hover--visible {
  opacity: 1;
  pointer-events: auto;
}
.kt-master-row:hover .kt-api-list__avatar-icon,
.kt-api-list__avatar:focus-within .kt-api-list__avatar-icon,
.kt-api-list__avatar--checking .kt-api-list__avatar-icon {
  opacity: 0;
}
.kt-api-detail__primary-actions,
.kt-api-detail__secondary-actions,
.kt-api-detail__status-actions { flex-wrap: wrap; }
.kt-api-key-block { min-width: 0; width: 100%; }
.kt-api-key-field-wrap { min-width: 0; width: 100%; }
.kt-api-key-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; gap: 8px; flex-wrap: wrap; }
.kt-api-key-header__label {
  color: var(--kt-on);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 600;
  line-height: 1.4;
}

.kt-sync-methods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.kt-sync-method {
  min-height: 100px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 16px;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  box-shadow: none;
  color: var(--kt-on);
  cursor: pointer;
  text-align: left;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-sync-method:hover {
    border-color: var(--kt-on);
    background: var(--kt-sf1);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .kt-sync-method:active { transform: scale(0.99); }
}
.kt-sync-method[aria-checked="true"] {
  border-color: var(--kt-pri);
  background: var(--kt-pric);
  box-shadow: 0 0 0 1px var(--kt-pri);
  color: var(--kt-onpric);
}
@media (forced-colors: active) {
  .kt-sync-method[aria-checked="true"] { outline: 2px solid Highlight; outline-offset: -2px; }
}
.kt-sync-method svg { width: 22px; height: 22px; color: var(--kt-pri); }
.kt-sync-method[aria-checked="true"] svg { color: currentColor; }
.kt-sync-method__name { font-size: var(--kt-settings-font-size); font-weight: 600; }
.kt-sync-method__description {
  color: var(--kt-onv);
  font-size: var(--kt-settings-helper-font-size);
  line-height: 1.45;
}
.kt-sync-method[aria-checked="true"] .kt-sync-method__description { color: var(--kt-onpric); }
.kt-settings-row--sync-field .kt-settings-row__control {
  width: 380px;
  max-width: 64%;
}
.kt-sync-skeleton {
  pointer-events: none;
  user-select: none;
}
.kt-sync-skeleton__heading {
  display: block;
  width: 96px;
  height: 16px;
  margin: 0 0 10px;
  border-radius: 6px;
  background: var(--kt-sf2);
}
.kt-sync-skeleton__method {
  height: 100px;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-sync-skeleton__input {
  display: block;
  width: 380px;
  max-width: 64%;
  height: 36px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf2);
}
.kt-sync-skeleton__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
}
.kt-sync-skeleton__btn {
  display: block;
  width: 112px;
  height: 32px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf2);
}

/* Left-aligned editorial spec sheet for About page. */
.kt-about {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.kt-about__identity {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}
.kt-about__logo {
  flex: none;
  border-radius: var(--kt-radius-surface, 12px);
  box-shadow: var(--kt-shadow-1);
}
.kt-about__copy { min-width: 0; }
.kt-about__copy h2 {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 700;
  line-height: 1.35;
}
.kt-about__copy p {
  margin: 6px 0 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-body, 0.875rem);
  line-height: 1.55;
}
.kt-about__meta {
  margin: 0;
  padding: 4px 18px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-about__meta-row {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  align-items: baseline;
  gap: 16px;
  padding: 13px 0;
  border-bottom: 1px solid color-mix(in oklab, var(--kt-linev) 65%, transparent);
}
.kt-about__meta-row:last-child { border-bottom: 0; }
.kt-about__meta-row dt {
  margin: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
}
.kt-about__meta-row dd {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
}
.kt-about__link {
  color: var(--kt-pri);
  font-weight: 600;
  text-decoration: none;
}
.kt-about__link:hover { text-decoration: underline; }
.kt-about__actions { display: flex; align-items: center; gap: 12px; }

@media (max-width: 1179px) and (min-width: 901px) {
  .kt-options-layout { grid-template-columns: 224px minmax(0, 1fr); }
  .kt-options-sidebar { width: 224px; }
  .kt-options-brand-row { padding-inline: 14px 8px; }
  .kt-options-search { margin-inline: 12px; padding-inline: 10px; }
}

@media (max-width: 900px) {
  .kt-options-layout { display: block; }
  .kt-options-compact-header {
    min-height: 54px;
    display: flex;
    align-items: center;
    gap: 10px;
    position: sticky;
    top: 0;
    z-index: 30;
    padding: 8px 14px;
    border-bottom: 1px solid transparent;
    background: var(--kt-bg);
    transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
  .kt-options-compact-header--scrolled {
    border-bottom-color: var(--kt-linev);
    background: var(--kt-sf0);
    box-shadow: var(--kt-shadow-card);
  }
  .kt-options-compact-header__brand {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--kt-on);
    text-decoration: none;
  }
  .kt-options-compact-header__name {
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .kt-options-sidebar {
    position: fixed;
    top: 0;
    left: 0;
    width: 256px;
    z-index: 40;
    transform: translateX(-105%);
    visibility: hidden;
    pointer-events: none;
    box-shadow: var(--kt-shadow-menu);
  }
  .kt-options-sidebar--open {
    transform: translateX(0);
    visibility: visible;
    pointer-events: auto;
  }
  .kt-options-overlay {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 35;
    border: 0;
    background: var(--kt-scrim);
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .kt-options-overlay--open {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  @media (prefers-reduced-motion: no-preference) {
    .kt-options-sidebar {
      transition: transform var(--kt-dur-slow, 220ms) var(--kt-ease, ease-out), visibility 0s linear var(--kt-dur-slow, 220ms);
    }
    .kt-options-sidebar--open {
      transition: transform var(--kt-dur-slow, 220ms) var(--kt-ease, ease-out), visibility 0s linear 0s;
    }
    .kt-options-overlay {
      transition: opacity var(--kt-dur-slow, 220ms) var(--kt-ease, ease-out), visibility 0s linear var(--kt-dur-slow, 220ms);
    }
    .kt-options-overlay--open {
      transition: opacity var(--kt-dur-slow, 220ms) var(--kt-ease, ease-out), visibility 0s linear 0s;
    }
  }
  .kt-options-main { padding: 24px 18px 56px; }
  .kt-master-detail { grid-template-columns: 1fr; }
  .kt-master-rail {
    position: static;
    max-height: min(44vh, 340px);
    padding: 10px;
  }
}

/* DomainChipInput */
.kt-domain-chips { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.kt-domain-chips__header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.kt-domain-chips__label { font-size: var(--kt-settings-font-size); font-weight: 500; color: var(--kt-on); }
.kt-domain-chips__actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.kt-domain-chips__box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 10px;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf0);
  cursor: text;
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-domain-chips__box:focus-within {
  border-color: var(--kt-pri);
  box-shadow: 0 0 0 1px var(--kt-pri);
}
.kt-domain-chips--disabled .kt-domain-chips__box { opacity: 0.65; cursor: default; }
.kt-domain-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-height: 26px;
  padding: 2px 6px 2px 7px;
  border-radius: 7px;
  background: var(--kt-sf2);
  color: var(--kt-on);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-family: var(--kt-font-mono);
  line-height: 1.3;
}
.kt-domain-chip__text { overflow-wrap: anywhere; }
.kt-domain-chip__remove {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--kt-onv);
  padding: 0;
  cursor: pointer;
}
.kt-domain-chip__remove:hover { background: var(--kt-sf3); color: var(--kt-on); }
.kt-domain-chip__remove svg { width: 13px; height: 13px; }
.kt-domain-chips__input {
  flex: 1 1 180px;
  min-width: 140px;
  height: 28px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  font-family: var(--kt-font-mono);
}
.kt-m3-root .kt-domain-chips__input:focus,
.kt-m3-root .kt-domain-chips__input:focus-visible,
.kt-cmdk-input:focus,
.kt-cmdk-input:focus-visible {
  outline: none;
}
.kt-domain-chips__input::placeholder {
  font-family: var(--kt-font-sans);
  color: var(--kt-onv);
  opacity: 0.8;
}

/* Shortcut keycap recorder */
.kt-shortcut-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; width: 100%; }
.kt-shortcut-field--compact { width: auto; }
.kt-shortcut-cap-box {
  flex: 0 1 auto;
  min-width: 88px;
  min-height: 36px;
  padding: 4px 10px;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf0);
  color: var(--kt-on);
  cursor: pointer;
  outline: 0;
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-shortcut-cap-box:hover { border-color: var(--kt-on); }
.kt-shortcut-cap-box:focus-visible,
.kt-shortcut-cap-box--recording {
  border-color: var(--kt-pri);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--kt-pri) 22%, transparent);
}
.kt-shortcut-cap-box--conflict { border-color: var(--kt-warn); }
.kt-shortcut-cap-box__placeholder,
.kt-shortcut-cap-box__hint {
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-onv);
}
.kt-settings-keys--dimmed { opacity: 0.45; }
.kt-shortcut-conflict {
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-warn);
  font-weight: 500;
}

/* Visual wireframe radio cards */
.kt-visual-radio-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}
.kt-visual-radio-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.kt-visual-radio-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--kt-line);
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf0);
  color: var(--kt-on);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-visual-radio-card:hover { border-color: var(--kt-on); }
.kt-visual-radio-card[aria-checked="true"] {
  border-color: var(--kt-pri);
  background: color-mix(in oklab, var(--kt-pric) 60%, var(--kt-sf0));
  color: var(--kt-on);
}
.kt-visual-radio-card__svg { width: 100%; height: 44px; display: block; color: var(--kt-pri); }
.kt-visual-radio-card__label { font-size: var(--kt-text-sm, 0.8125rem); font-weight: 600; line-height: 1.3; }

/* Command palette search trigger in Navigator */
.kt-options-search-trigger {
  width: calc(100% - 28px);
  cursor: pointer;
  text-align: left;
  font: inherit;
}
.kt-options-search-trigger__text {
  flex: 1;
  min-width: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-body, 0.875rem);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-options-search-trigger kbd {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
  color: var(--kt-onv);
  font-family: var(--kt-font-mono);
  font-size: 11px;
  line-height: 1.4;
}

/* Command Palette Modal */
.kt-cmdk-dialog {
  box-sizing: border-box;
  width: min(580px, 100%);
  max-height: min(72vh, 540px);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--kt-linev);
  border-radius: 16px;
  background: var(--kt-sf0);
  color: var(--kt-on);
  font-family: var(--kt-font-sans);
  box-shadow: var(--kt-shadow-menu);
  overflow: hidden;
}
.kt-cmdk-dialog *,
.kt-cmdk-dialog *::before,
.kt-cmdk-dialog *::after {
  box-sizing: border-box;
}
.kt-cmdk-dialog input,
.kt-cmdk-dialog button {
  font-family: var(--kt-font-sans);
}
.kt-cmdk-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--kt-linev);
}
.kt-cmdk-input-row svg { width: 20px; height: 20px; color: var(--kt-onv); flex: none; }
.kt-cmdk-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--kt-on);
  font-size: 0.95rem;
  line-height: 1.4;
}
.kt-cmdk-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}
.kt-cmdk-group-label {
  padding: 8px 10px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--kt-onv);
}
.kt-cmdk-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  text-align: left;
  cursor: pointer;
}
.kt-cmdk-item svg { width: 18px; height: 18px; color: var(--kt-onv); flex: none; }
.kt-cmdk-item--active {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}
.kt-cmdk-item--active svg { color: var(--kt-onpric); }
.kt-cmdk-item--expand {
  color: var(--kt-pri);
  font-size: var(--kt-text-sm, 0.8125rem);
}
.kt-cmdk-item--expand svg { color: var(--kt-pri); }
.kt-cmdk-item--expand.kt-cmdk-item--active,
.kt-cmdk-item--expand.kt-cmdk-item--active svg {
  color: var(--kt-onpric);
}
.kt-cmdk-item__meta {
  margin-left: auto;
  font-size: 12px;
  color: var(--kt-onv);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 180px;
}
.kt-cmdk-item--active .kt-cmdk-item__meta { color: var(--kt-onpric); opacity: 0.85; }
.kt-cmdk-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-onv);
}
.kt-cmdk-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 14px;
  border-top: 1px solid var(--kt-linev);
  background: var(--kt-sf1);
  font-size: 12px;
  color: var(--kt-onv);
}
.kt-cmdk-footer span { display: inline-flex; align-items: center; gap: 4px; }
.kt-cmdk-footer kbd {
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
  font-family: var(--kt-font-mono);
  font-size: 11px;
}

/* Setting highlight pulse for CommandPalette jumps */
@keyframes kt-setting-pulse {
  0% { background-color: var(--kt-pric); }
  100% { background-color: transparent; }
}
.kt-setting-highlight {
  border-radius: var(--kt-radius-surface, 12px);
  animation: kt-setting-pulse 1.5s ease-out;
}
@media (prefers-reduced-motion: reduce) {
  .kt-setting-highlight {
    animation: none;
    outline: 2px solid var(--kt-pri);
    outline-offset: 2px;
  }
}

/* Inline style builder swatches */
.kt-style-builder {
  display: grid;
  gap: 14px;
  padding: 16px 18px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf1);
}
.kt-style-builder__row {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.kt-style-builder__label {
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  color: var(--kt-on);
}
.kt-style-builder__controls {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.kt-style-builder__controls .kt-settings-range {
  flex: 1;
  min-width: 180px;
}
.kt-style-builder .kt-settings-range output,
.kt-style-builder .kt-settings-range__output {
  border: 0;
  background: var(--kt-sf0);
}

/* Welcome onboarding */
.kt-welcome-shell {
  --kt-settings-heading-size: ${M3_TEXT_HEADING / 16}rem;
  --kt-settings-font-size: ${M3_TEXT_BODY / 16}rem;
  --kt-settings-helper-font-size: ${M3_TEXT_SM / 16}rem;
  --kt-settings-control-width: 280px;
  min-height: 100vh;
  background: var(--kt-bg);
  color: var(--kt-on);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 24px 80px;
}
.kt-welcome-inner {
  width: min(720px, 100%);
  display: flex;
  flex-direction: column;
  gap: 40px;
}
.kt-welcome-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.kt-welcome-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  font-size: 1.0625rem;
  letter-spacing: -0.02em;
}
.kt-welcome-steps {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.kt-welcome-step-dot {
  width: 24px;
  height: 4px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--kt-sf3);
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), width var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-welcome-step-dot--active {
  width: 40px;
  background: var(--kt-pri);
}
.kt-welcome-step-dot--done {
  background: color-mix(in oklab, var(--kt-pri) 45%, transparent);
}
.kt-welcome-main {
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.kt-welcome-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kt-welcome-title {
  margin: 0;
  font-size: 1.625rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.25;
}
.kt-welcome-title:lang(zh) {
  letter-spacing: -0.01em;
}
.kt-welcome-desc {
  margin: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-body, 0.875rem);
  line-height: 1.6;
}
.kt-welcome-surface {
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  padding: 24px 26px;
}
.kt-welcome-style-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.kt-welcome-style-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-welcome-style-btn:hover {
    background: var(--kt-sf1);
  }
}
.kt-welcome-style-btn__head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 20px;
}
.kt-welcome-style-btn__name {
  min-width: 0;
  font-weight: 500;
  line-height: 1.35;
}
.kt-welcome-style-btn__check {
  width: 16px;
  height: 16px;
  flex: none;
  color: var(--kt-pri);
  opacity: 0;
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-welcome-style-btn__sample {
  display: block;
  width: 100%;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--kt-sf1);
  color: var(--kt-on);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 400;
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-welcome-style-btn[aria-pressed="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
  box-shadow: inset 0 0 0 1.5px var(--kt-pri);
}
@media (hover: hover) {
  .kt-welcome-style-btn[aria-pressed="true"]:hover {
    background: var(--kt-pric);
  }
}
.kt-welcome-style-btn[aria-pressed="true"] .kt-welcome-style-btn__check {
  opacity: 1;
}
.kt-welcome-style-btn[aria-pressed="true"] .kt-welcome-style-btn__sample {
  background: var(--kt-sf0);
  color: var(--kt-on);
}
@media (forced-colors: active) {
  .kt-welcome-style-btn[aria-pressed="true"] {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}
.kt-welcome-word-trigger {
  border: 0;
  border-bottom: 2px dotted var(--kt-pri);
  background: color-mix(in oklab, var(--kt-pric) 55%, transparent);
  color: inherit;
  font: inherit;
  font-weight: 500;
  padding: 0 4px;
  border-radius: 4px;
  cursor: pointer;
}
.kt-welcome-lookup {
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  padding: 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.kt-welcome-lookup__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}
.kt-welcome-lookup__word-wrap {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
}
.kt-welcome-lookup__word {
  font-size: 1.0625rem;
  font-weight: 600;
  color: var(--kt-on);
}
.kt-welcome-lookup__phonetic {
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-onv);
}
.kt-welcome-lookup__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.kt-welcome-lookup__mode {
  width: auto;
  min-width: 144px;
}
.kt-welcome-lookup__body {
  margin: 0;
  font-size: var(--kt-text-body, 0.875rem);
  line-height: 1.6;
  color: var(--kt-on);
}
.kt-welcome-pos {
  font-style: italic;
  font-weight: 400;
  color: var(--kt-onv);
  margin-right: 8px;
}
.kt-welcome-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.kt-welcome-section__title {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
}
.kt-welcome-panel {
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.kt-welcome-api-form {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: stretch;
}
.kt-welcome-api-select .kt-m3-select__trigger {
  height: 40px;
}
.kt-welcome-api-input .MuiFilledInput-root {
  min-height: 40px;
}
.kt-welcome-api-input .MuiFilledInput-input {
  padding-top: 9px;
  padding-bottom: 9px;
}
.kt-welcome-api-submit.MuiButton-root {
  min-height: 40px;
  padding-inline: 16px;
}
.kt-welcome-diagnostic {
  padding: 10px 14px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf1);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.45;
}
.kt-welcome-diagnostic--ok {
  color: var(--kt-grn);
}
.kt-welcome-diagnostic--fail {
  color: var(--kt-err);
}
.kt-welcome-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
}

@media (max-width: 959px) {
  .kt-subtitle-workbench {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .kt-subtitle-workbench__preview {
    position: static;
  }
}

@media (max-width: 640px) {
  .kt-welcome-shell {
    padding: 24px 16px 56px;
  }
  .kt-welcome-inner {
    gap: 28px;
  }
  .kt-welcome-style-grid {
    grid-template-columns: 1fr;
  }
  .kt-welcome-api-form {
    grid-template-columns: 1fr;
  }
}

@container options-main (max-width: 740px) {
  .kt-subtitle-workbench {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .kt-subtitle-workbench__preview {
    position: static;
  }
}

@container options-main (max-width: 789px) {
  .kt-overview-strip {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px 14px;
  }
  .kt-overview-strip__status {
    grid-column: 1;
    grid-row: 1;
    flex-wrap: wrap;
    gap: 2px 8px;
  }
  .kt-overview-strip__action {
    grid-column: 2;
    grid-row: 1;
    margin-inline-start: 0;
  }
}

@container options-main (max-width: 720px) {
  .kt-master-detail { grid-template-columns: 1fr; }
  .kt-master-rail {
    position: static;
    max-height: min(44vh, 340px);
    padding: 10px;
  }
  .kt-visual-radio-grid { grid-template-columns: 1fr; }
  .kt-form-grid--3 { grid-template-columns: 1fr; }
}

@container options-main (max-width: 620px) {
${NARROW_OPTIONS_MAIN_STYLES}
}

@supports not (container-type: inline-size) {
  @media (max-width: 656px) {
${NARROW_OPTIONS_MAIN_STYLES}
  }
}
`;
