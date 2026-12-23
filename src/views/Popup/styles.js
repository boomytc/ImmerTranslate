export const POPUP_STYLES = String.raw`
.kt-popup-shell {
  width: 396px;
  /* A percentage cap preserves toolbar popup intrinsic sizing; viewport units
     can lock the browser's initially narrow measurement viewport in place. */
  max-width: 100%;
  min-width: 0;
  overflow: visible;
  background: var(--kt-bg);
  color: var(--kt-on);
}

.kt-m3-root .kt-popup-shell:focus,
.kt-m3-root .kt-popup-shell:focus-visible {
  outline: none;
}

/* The native window owns the frame; translation uses the available canvas. */
.kt-popup-shell--window {
  width: 100%;
  min-width: 0;
  min-height: 100dvh;
}

.kt-popup-shell--window .kt-popup-text-panel {
  width: 100%;
  min-width: 0;
  min-height: 100dvh;
  margin: 0;
  display: flex;
  flex-direction: column;
}
.kt-popup-shell--window .kt-translation-panel,
.kt-popup-shell--window .kt-translation-panel__body,
.kt-popup-shell--window .kt-tranbox-content,
.kt-popup-shell--window .kt-tranbox-content > .MuiStack-root {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.kt-popup-shell--window .kt-translation-source textarea:not([aria-hidden="true"]) {
  min-height: 76px;
}
.kt-popup-shell--window .kt-translation-result {
  flex: 1;
  min-height: 160px;
}
.kt-popup-shell--window .kt-translation-result--error {
  flex: 0 0 auto;
  min-height: 0;
}
.kt-popup-shell--window .kt-tranbox-content:has(.kt-translation-dict) .kt-translation-result {
  flex: 0 0 auto;
  min-height: 76px;
}

.kt-popup-chrome {
  position: sticky;
  top: 0;
  z-index: 20;
  padding-bottom: var(--kt-space-xs, 8px);
  border-bottom: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
  box-shadow: none;
}

.kt-popup-header {
  height: 44px;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: var(--kt-space-xs, 8px);
  padding: 0 14px;
  background: transparent;
}

.kt-popup-header__logo {
  border-radius: var(--kt-radius-sm, 6px);
  flex: none;
}

.kt-popup-brand-button {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-on);
  cursor: pointer;
}

.kt-popup-header__title {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  color: var(--kt-on);
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-popup-header__spacer { flex: 1; }
.kt-popup-header__actions { display: flex; flex: none; align-items: center; gap: 2px; }
.kt-popup-header__actions .MuiIconButton-root {
  width: 34px;
  height: 34px;
  padding: 6px;
  border-radius: var(--kt-radius-control, 10px);
  color: var(--kt-onv);
}

.kt-popup-shell--window .kt-popup-window-header {
  flex: none;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 6px 16px;
  border-bottom: 1px solid var(--kt-linev);
  background: var(--kt-sf0);
}
.kt-popup-shell--window .kt-popup-window-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Connected 10px segmented tabs with constant font-weight. */
.kt-popup-tabs {
  margin: 0 14px;
}
.kt-popup-tabs.MuiTabs-root {
  min-height: 36px;
  padding: 3px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-seg-track, var(--kt-sf2));
}
.kt-popup-tabs .MuiTab-root {
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 7px;
  color: var(--kt-onv);
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
}
.kt-popup-tabs .MuiTab-root.Mui-selected {
  background: var(--kt-seg-active, var(--kt-sf0));
  color: var(--kt-on);
  font-weight: 500;
  box-shadow: 0 0 0 1px var(--kt-seg-active-border, transparent), var(--kt-seg-active-shadow, var(--kt-shadow-card));
}

.kt-popup-scroll { height: auto; overflow: visible; }
.kt-popup-scroll[hidden] { display: none; }

.kt-popup-content {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 14px 14px;
}

/* Flat borderless surface cards layered directly over --kt-bg. */
.kt-popup-surface {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}

/* Inside flat --kt-sf0 surfaces, M3Select uses tonal --kt-sf1 fill with no outer border. */
.kt-popup-surface .kt-m3-select__trigger {
  border-color: transparent;
  background: var(--kt-sf1);
  font-weight: 500;
}
@media (hover: hover) {
  .kt-popup-surface .kt-m3-select__trigger:hover:not(:disabled) {
    border-color: transparent;
    background: var(--kt-sf2);
  }
}
.kt-popup-surface .kt-m3-select__trigger:focus-visible,
.kt-popup-surface .kt-m3-select[data-open="true"] .kt-m3-select__trigger {
  border-color: var(--kt-pri);
  background: var(--kt-sf0);
}

.kt-popup-hero {
  min-height: 64px;
  display: flex;
  align-items: center;
  gap: 12px;
  position: relative;
  overflow: hidden;
  padding: 10px 12px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-pric);
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

@media (prefers-reduced-motion: no-preference) {
  .kt-popup-hero {
    transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
  .kt-popup-hero:not(.kt-popup-hero--disabled):not([aria-disabled="true"]):active {
    transform: scale(0.99);
  }
}

.kt-popup-hero--disabled,
.kt-popup-hero[aria-disabled="true"] { cursor: default; }
.kt-popup-hero--off {
  background: var(--kt-sf0);
}
@media (hover: hover) {
  .kt-popup-hero--off:not(.kt-popup-hero--disabled):not([aria-disabled="true"]):hover {
    background: var(--kt-sf1);
  }
}

.kt-popup-hero__icon {
  width: 38px;
  height: 38px;
  display: grid;
  flex: none;
  place-items: center;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-pri);
  color: var(--kt-onpri);
}

.kt-popup-hero__icon svg { width: 20px; height: 20px; }
.kt-popup-hero--off .kt-popup-hero__icon {
  background: var(--kt-sf2);
  color: var(--kt-onv);
}

@media (prefers-reduced-motion: no-preference) {
  .kt-popup-hero--busy .kt-popup-hero__icon svg {
    animation: kt-m3-spin 0.9s linear infinite;
  }
}

.kt-popup-hero__copy {
  min-width: 0;
  min-height: 44px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  flex: 1;
}
.kt-popup-hero__title {
  display: block;
  color: var(--kt-onpric);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
}
.kt-popup-hero--off .kt-popup-hero__title { color: var(--kt-on); }

.kt-popup-hero__subtitle {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--kt-onpric);
  font-size: var(--kt-text-sm, 0.8125rem);
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-popup-hero--off .kt-popup-hero__subtitle { color: var(--kt-onv); }

.kt-popup-hero__progress {
  height: 3px;
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  overflow: hidden;
  background: color-mix(in oklab, var(--kt-pri) 20%, transparent);
}
.kt-popup-hero__progress::after {
  content: "";
  position: absolute;
  inset-block: 0;
  left: 0;
  width: 42%;
  border-radius: 999px;
  background: var(--kt-pri);
  transform-origin: left center;
}
@media (prefers-reduced-motion: no-preference) {
  .kt-popup-hero__progress::after {
    animation: kt-m3-sweep-x 1.05s var(--kt-ease, ease-out) infinite;
  }
}

.kt-popup-key-empty {
  border: 0;
  padding: 12px 14px;
}

.kt-popup-blocked-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.kt-popup-blocked-card__title {
  color: var(--kt-err);
  font-size: var(--kt-text-heading, 0.9375rem);
  font-weight: 600;
  line-height: 1.35;
}

.kt-popup-language-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 30px minmax(0, 1fr);
  align-items: end;
  gap: 6px;
}

.kt-popup-language {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kt-popup-field-label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--kt-onv);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
}

.kt-popup-language-value {
  min-width: 0;
  display: flex;
  align-items: center;
  line-height: 1.3;
}
.kt-popup-language-value__primary {
  min-width: 0;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-popup-swap.MuiIconButton-root {
  width: 30px;
  height: 32px;
  padding: 4px;
  justify-self: center;
  border-radius: var(--kt-radius-sm, 6px);
  color: var(--kt-onv);
}
.kt-popup-swap.MuiIconButton-root.Mui-disabled {
  color: var(--kt-line);
  cursor: not-allowed;
  opacity: 0.55;
}

.kt-popup-display-row {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

/* Unified segmented control for display mode and site policy (radiogroup, constant weight). */
.kt-popup-segmented {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-width: 0;
  gap: 2px;
  padding: 3px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-seg-track, var(--kt-sf2));
}
.kt-popup-segmented--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.kt-popup-segmented__item {
  min-width: 0;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--kt-onv);
  cursor: pointer;
  font: inherit;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-popup-segmented__item:disabled {
  opacity: 0.55;
  cursor: default;
}
@media (hover: hover) {
  .kt-popup-segmented__item:not(:disabled):hover {
    background: color-mix(in oklab, var(--kt-on) 5%, transparent);
    color: var(--kt-on);
  }
}
.kt-popup-segmented__item[aria-checked="true"] {
  background: var(--kt-seg-active, var(--kt-sf0));
  color: var(--kt-on);
  font-weight: 500;
  box-shadow: 0 0 0 1px var(--kt-seg-active-border, transparent),
    var(--kt-seg-active-shadow, var(--kt-shadow-card));
}
@media (hover: hover) {
  .kt-popup-segmented__item[aria-checked="true"]:hover {
    background: var(--kt-seg-active, var(--kt-sf0));
  }
}
@media (forced-colors: active) {
  .kt-popup-segmented__item[aria-checked="true"] {
    border: 1px solid Highlight;
  }
}

.kt-popup-section-label {
  margin: 0 0 6px;
  color: var(--kt-onv);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}

.kt-popup-services-block {
  padding-top: 10px;
  border-top: 1px solid var(--kt-linev);
}

.kt-popup-services {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow: visible;
}
.kt-popup-services--open { flex-wrap: wrap; }

.kt-popup-service {
  min-width: 0;
  min-height: 32px;
  display: flex;
  flex: 1 1 0;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 6px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf1);
  color: var(--kt-on);
  cursor: pointer;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-popup-service:hover {
    background: var(--kt-sf2);
  }
}
.kt-popup-service[aria-pressed="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
  font-weight: 500;
}
.kt-popup-service__name {
  min-width: 0;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kt-service-logo {
  width: 20px;
  height: 20px;
  display: grid;
  flex: none;
  place-items: center;
  border-radius: 50%;
  background: var(--kt-sf0);
}
.kt-m3-root[data-theme="dark"] .kt-service-logo {
  background: #F4F6FA;
}
.kt-service-logo img { width: 13px; height: 13px; object-fit: contain; }

.kt-popup-more-service {
  min-width: max-content;
  flex: 0 0 auto;
  padding-inline: 10px;
  background: var(--kt-sf1);
  color: var(--kt-onv);
}
.kt-popup-services--open .kt-popup-service { flex: 0 1 auto; }
.kt-popup-more-service svg { width: 17px; height: 17px; }
@media (prefers-reduced-motion: no-preference) {
  .kt-popup-more-service svg {
    transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
}
.kt-popup-more-service[aria-expanded="true"] svg { transform: rotate(180deg); }

.kt-popup-model-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  min-height: 32px;
}
.kt-popup-model-label {
  flex: none;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  color: var(--kt-onv);
}

.kt-popup-site {
  gap: 8px;
}
.kt-popup-site__top {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.kt-popup-site__label {
  flex: none;
  color: var(--kt-onv);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}
.kt-popup-policy-modes {
  margin-top: 0;
}
.kt-popup-site__actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
}
.kt-popup-site__actions .MuiButton-root {
  min-width: 0;
  min-height: 32px;
  padding: 4px 10px;
  border-radius: var(--kt-radius-control, 10px);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
  white-space: normal;
}
.kt-popup-site__save-btn.MuiButton-root {
  background: var(--kt-sf1);
}
@media (hover: hover) {
  .kt-popup-site__save-btn.MuiButton-root:hover {
    background: var(--kt-sf2);
  }
}

.kt-popup-site__fab-row {
  padding-top: 8px;
  border-top: 1px solid var(--kt-linev);
}
.kt-popup-site__fab-btn {
  width: 100%;
  min-height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-onv);
  font: inherit;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.3;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-popup-site__fab-btn:not(:disabled):hover {
    background: var(--kt-sf1);
    color: var(--kt-on);
  }
}
.kt-popup-site__fab-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.kt-popup-blacklist {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.kt-popup-blacklist li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-sf1);
}
.kt-popup-blacklist__entry {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
  font-size: var(--kt-text-sm, 0.8125rem);
  color: var(--kt-on);
}
.kt-popup-blacklist .MuiButton-root {
  flex: 0 0 auto;
  min-height: 30px;
  padding: 4px 12px;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
}

.kt-popup-site-policy__error {
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--kt-radius-sm, 6px);
  background: var(--kt-errc);
  color: var(--kt-onerrc);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.45;
}

.kt-popup-site__restore-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding-top: 8px;
  border-top: 1px solid var(--kt-linev);
}
.kt-popup-site__restore-btn {
  border: 0;
  padding: 5px 10px;
  border-radius: var(--kt-radius-sm, 6px);
  background: var(--kt-pric);
  color: var(--kt-onpric);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.kt-popup-disclosure-row { display: flex; align-items: center; }
.kt-popup-disclosure {
  width: 100%;
  min-height: 34px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-onv);
  cursor: pointer;
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-popup-disclosure:hover {
    background: var(--kt-sf0);
    color: var(--kt-on);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .kt-popup-disclosure svg {
    transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
}
.kt-popup-disclosure[aria-expanded="true"] svg { transform: rotate(180deg); }

.kt-popup-advanced {
  gap: 10px;
}
.kt-popup-quick-toggles {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--kt-linev);
}
.kt-popup-quick-toggles__list {
  display: flex;
  flex-direction: column;
}
.kt-popup-toggle-row {
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 6px;
  margin-inline: -6px;
  border-radius: var(--kt-radius-sm, 6px);
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-popup-toggle-row:hover { background: var(--kt-sf1); }
}
.kt-popup-toggle-row__label {
  min-width: 0;
  flex: 1;
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  color: var(--kt-on);
  line-height: 1.35;
}

.kt-popup-advanced-grid {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kt-popup-advanced-row {
  min-width: 0;
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 6px;
  margin-inline: -6px;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 0.875rem);
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-popup-advanced-row:hover {
    background: var(--kt-sf1);
  }
}
.kt-popup-advanced-row__label {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.kt-popup-help-trigger {
  width: 22px;
  height: 22px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--kt-onv);
  cursor: help;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-popup-help-trigger svg {
  width: 15px;
  height: 15px;
}
@media (hover: hover) {
  .kt-popup-help-trigger:hover {
    background: var(--kt-sf2);
    color: var(--kt-on);
  }
}

.kt-popup-advanced-tools {
  display: flex;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--kt-linev);
}
.kt-popup-advanced-tools .MuiButton-root {
  flex: 1;
  min-width: 0;
  min-height: 34px;
  padding: 4px 10px;
  border-radius: var(--kt-radius-control, 10px);
  font-size: var(--kt-text-sm, 0.8125rem);
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
  white-space: normal;
}
.kt-popup-advanced-tools .MuiButton-startIcon { flex: none; }
.kt-popup-advanced-tools .MuiButton-root:last-child { color: var(--kt-onv); }

.kt-popup-text-panel { padding: 0; }
@media (prefers-reduced-motion: no-preference) {
  .kt-popup-text-panel {
    animation: kt-m3-rise var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
}
.kt-popup-shell--window .kt-popup-text-panel { padding: 0; animation: none; }

.kt-popup-empty {
  min-height: 180px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px 20px;
  color: var(--kt-onv);
  font-size: var(--kt-text-body, 0.875rem);
  line-height: 1.5;
  text-align: center;
}
.kt-popup-empty__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

/* Single layout-matched skeletons for Page and Text tabs. */
.kt-popup-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 14px 14px;
}
.kt-popup-skeleton__hero {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-popup-skeleton__hero-icon {
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-popup-skeleton__hero-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.kt-popup-skeleton__switch {
  width: 38px;
  height: 22px;
  flex: none;
  border-radius: 999px;
}
.kt-popup-skeleton__card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf0);
}
.kt-popup-skeleton__lang-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
}
.kt-popup-skeleton__display-row {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 8px;
}
.kt-popup-skeleton__toolbar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.kt-popup-skeleton__divider {
  height: 1px;
  background: var(--kt-linev);
}
.kt-popup-skeleton__services {
  display: flex;
  gap: 6px;
}
.kt-popup-skeleton__control {
  height: 32px;
  border-radius: 8px;
}
.kt-popup-skeleton__swap {
  width: 28px;
  height: 28px;
  border-radius: 50%;
}
.kt-popup-skeleton__chip {
  flex: 1;
  height: 32px;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-popup-skeleton__chip--sm {
  flex: 0 0 44px;
}
.kt-popup-skeleton__textarea {
  height: 84px;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-popup-skeleton__line {
  height: 12px;
  border-radius: 6px;
}
.kt-popup-skeleton__line--lg { width: 92%; }
.kt-popup-skeleton__line--md { width: 64%; }
.kt-popup-skeleton__line--sm { width: 42%; }

.kt-popup-skeleton__bone {
  display: block;
  background-color: var(--kt-sf2);
  background-image: linear-gradient(
    90deg,
    color-mix(in oklab, var(--kt-on) 8%, var(--kt-sf1)) 20%,
    color-mix(in oklab, var(--kt-on) 16%, var(--kt-sf1)) 50%,
    color-mix(in oklab, var(--kt-on) 8%, var(--kt-sf1)) 80%
  );
  background-size: 200% 100%;
}
@media (prefers-reduced-motion: no-preference) {
  .kt-popup-skeleton__bone {
    animation: kt-shimmer-bg 1.4s linear infinite;
  }
}
@media (prefers-reduced-motion: reduce) {
  .kt-popup-skeleton__bone {
    background-image: none;
    background-color: color-mix(in oklab, var(--kt-on) 10%, var(--kt-sf1));
  }
}

@media (max-width: 395px) {
  .kt-popup-header { padding-inline: 12px; }
  .kt-popup-content,
  .kt-popup-skeleton { padding-inline: 12px; }
  .kt-popup-tabs { margin-inline: 12px; }
}
`;
