export const TRANSLATION_PANEL_STYLES = String.raw`
.kt-translation-panel.MuiPaper-root {
  overflow: visible;
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-panel, 16px);
  background: var(--kt-glass, var(--kt-sf0));
  color: var(--kt-on);
  box-shadow: var(--kt-shadow-menu);
  -webkit-backdrop-filter: var(--kt-glass-blur);
  backdrop-filter: var(--kt-glass-blur);
}
.kt-translation-panel__body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-radius: 0 0 var(--kt-radius-panel, 16px) var(--kt-radius-panel, 16px);
  background: transparent;
  overflow-x: hidden;
  word-break: break-word;
  scrollbar-width: auto;
  scrollbar-color: var(--kt-scrollbar-thumb) transparent;
}
@supports not (scrollbar-color: auto) {
  .kt-translation-panel__body::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }
  .kt-translation-panel__body::-webkit-scrollbar-track {
    background: transparent;
  }
  .kt-translation-panel__body::-webkit-scrollbar-thumb {
    background: var(--kt-scrollbar-thumb);
    background-clip: content-box;
    border-radius: 999px;
    border: 2px solid transparent;
  }
}

.kt-translation-panel--embedded.MuiPaper-root {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.kt-translation-panel--embedded .kt-translation-panel__body {
  border-radius: 0;
}

.kt-tranbox-header {
  height: 44px;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 6px;
  position: relative;
  padding: 4px 8px 4px 10px;
  border-bottom: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-panel, 16px) var(--kt-radius-panel, 16px) 0 0;
  background: transparent;
  color: var(--kt-on);
}
.kt-tranbox-header__drag {
  display: flex;
  color: var(--kt-onv);
  cursor: move;
}
.kt-tranbox-header__drag svg { width: 18px; height: 18px; }
.kt-tranbox-header__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  margin-inline-start: auto;
}
.kt-tranbox-header .MuiIconButton-root {
  width: 32px;
  height: 32px;
  padding: 6px;
  border-radius: var(--kt-radius-control, 10px);
}
.kt-tranbox-header .MuiIconButton-root svg { width: 18px; height: 18px; }
.kt-tranbox-header--compact {
  flex: none;
  height: auto;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
}
.kt-tranbox-header--compact .MuiIconButton-root {
  width: 34px;
  height: 34px;
}
.kt-tranbox-header .MuiIconButton-root[aria-pressed="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}
@media (hover: hover) {
  .kt-tranbox-header .MuiIconButton-root[aria-pressed="true"]:hover {
    background: color-mix(in oklab, var(--kt-onpric) 8%, var(--kt-pric));
  }
}
.kt-tranbox-header .MuiIconButton-root[aria-pressed="true"].Mui-focusVisible,
.kt-tranbox-header .MuiIconButton-root[aria-pressed="true"]:active {
  background: color-mix(in oklab, var(--kt-onpric) 10%, var(--kt-pric));
}

.kt-tranbox-header__menu {
  box-sizing: border-box;
  min-width: min(210px, calc(100vw - 16px));
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 16px);
  display: flex;
  flex-direction: column;
  gap: 2px;
  position: absolute;
  top: 40px;
  right: 40px;
  z-index: 4;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-liquid, var(--kt-sf0));
  box-shadow: var(--kt-shadow-menu);
  -webkit-backdrop-filter: var(--kt-liquid-blur);
  backdrop-filter: var(--kt-liquid-blur);
}
.kt-tranbox-header__menu button {
  min-height: 36px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-on);
  cursor: pointer;
  font: inherit;
  font-size: var(--kt-text-body, 14px);
  font-weight: 500;
  text-align: left;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-tranbox-header__menu button[aria-checked="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}
.kt-tranbox-header__menu button:disabled { opacity: 0.5; cursor: default; }
@media (hover: hover) {
  .kt-tranbox-header__menu button:not(:disabled):hover {
    background: var(--kt-sf1);
    color: var(--kt-on);
  }
  .kt-tranbox-header__menu button[aria-checked="true"]:not(:disabled):hover {
    background: var(--kt-pric);
    color: var(--kt-onpric);
  }
}
.kt-tranbox-header__menu svg { width: 18px; height: 18px; flex: none; }

.kt-tranbox-content {
  container-type: inline-size;
  container-name: kt-translation-content;
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 14px;
  background: transparent;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 14px);
  line-height: 1.5;
}
.kt-tranbox-content > .MuiStack-root {
  flex: 1 0 auto;
  min-width: 0;
}
.kt-translation-panel:not(.kt-translation-panel--embedded) .kt-translation-result:not(.kt-translation-result--error) {
  flex: 1 0 auto;
  min-height: 96px;
}
.kt-translation-panel:not(.kt-translation-panel--embedded) .kt-tranbox-content:has(.kt-translation-dict) .kt-translation-result {
  flex: 0 0 auto;
  min-height: 76px;
}
.kt-translation-result--error {
  flex: 0 0 auto;
  min-height: 0;
}
.kt-translation-source textarea:not([aria-hidden="true"]) {
  min-height: 52px;
}

/* Light-surface toolbar controls separated from content by a subtle hairline. */
.kt-translation-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--kt-linev);
}
.kt-translation-toolbar__service {
  flex: 0.85 1 116px;
  min-width: 96px;
}
.kt-translation-toolbar__divider {
  width: 1px;
  height: 20px;
  flex: none;
  background: var(--kt-linev);
}
.kt-translation-toolbar__langs {
  flex: 1.55 1 210px;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32px minmax(0, 1fr);
  align-items: center;
  gap: 4px;
}
.kt-translation-toolbar__select .kt-m3-select__trigger {
  height: 34px;
  padding: 0 8px 0 10px;
  border-color: transparent;
  background: var(--kt-sf1);
  color: var(--kt-on);
  font-weight: 500;
}
@media (hover: hover) {
  .kt-translation-toolbar__select .kt-m3-select__trigger:hover:not(:disabled) {
    border-color: transparent;
    background: var(--kt-sf2);
  }
}
.kt-translation-toolbar__select .kt-m3-select__trigger:focus-visible,
.kt-translation-toolbar__select[data-open="true"] .kt-m3-select__trigger {
  border-color: var(--kt-pri);
  background: var(--kt-sf0);
}
.kt-translation-panel--embedded .kt-translation-toolbar__select .kt-m3-select__trigger {
  background: var(--kt-sf0);
}
@media (hover: hover) {
  .kt-translation-panel--embedded .kt-translation-toolbar__select .kt-m3-select__trigger:hover:not(:disabled) {
    background: var(--kt-sf1);
  }
}
.kt-translation-toolbar__service-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.kt-translation-toolbar__service-icons {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
}
.kt-translation-toolbar__service-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  line-height: 1;
}
.kt-translation-toolbar__service-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-translation-toolbar__swap.MuiIconButton-root {
  width: 32px;
  height: 32px;
  padding: 5px;
  justify-self: center;
}
.kt-translation-toolbar__swap.MuiIconButton-root.Mui-disabled {
  color: var(--kt-line);
  opacity: 0.65;
}

/* Narrow panels (<380px content width, incl. 300px TranBox & 396px Popup) wrap cleanly into 2 rows. */
@container kt-translation-content (width < 380px) {
  .kt-translation-toolbar {
    flex-wrap: wrap;
    gap: 6px;
  }
  .kt-translation-toolbar__service {
    flex: 1 1 100%;
    min-width: 0;
  }
  .kt-translation-toolbar__divider {
    display: none;
  }
  .kt-translation-toolbar__langs {
    flex: 1 1 100%;
    min-width: 0;
  }
  .kt-translation-toolbar__select .kt-m3-select__trigger {
    height: 32px;
    padding: 0 6px 0 8px;
  }
}

/* Borderless light-surface source input; outer panel owns elevation and edge. */
.kt-translation-source .MuiFilledInput-root {
  border-color: transparent;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf1);
}
.kt-translation-source .MuiFilledInput-root:not(.Mui-disabled, .Mui-focused, .Mui-error):hover {
  border-color: transparent;
  background: color-mix(in oklab, var(--kt-sf2) 55%, var(--kt-sf1));
}
.kt-translation-source .MuiFilledInput-root.Mui-focused {
  border-color: var(--kt-pri);
  background: var(--kt-sf0);
}
.kt-translation-panel--embedded .kt-translation-source .MuiFilledInput-root {
  background: var(--kt-sf0);
}
.kt-translation-panel--embedded .kt-translation-source .MuiFilledInput-root:not(.Mui-disabled, .Mui-focused, .Mui-error):hover {
  border-color: var(--kt-linev);
  background: var(--kt-sf0);
}
.kt-translation-panel__body .MuiFilledInput-root {
  border-radius: var(--kt-radius-surface, 12px);
}
.kt-translation-panel__body .MuiInputBase-input {
  font-size: var(--kt-text-body, 14px);
  line-height: 1.6;
}
.kt-translation-panel__body .MuiFormHelperText-root {
  margin-inline: 2px;
}
.kt-translation-panel__body .MuiAlert-root {
  border-radius: var(--kt-radius-surface, 12px);
}
.kt-translation-panel__body .MuiCircularProgress-root {
  color: var(--kt-pri);
}

/* Borderless surface result blocks without inner double borders. */
.kt-translation-result {
  position: relative;
  display: flow-root;
  min-width: 0;
  padding: 10px 12px;
  border: 0;
  border-radius: var(--kt-radius-surface, 12px);
  background: var(--kt-sf1);
  color: var(--kt-on);
}
.kt-translation-panel--embedded .kt-translation-result {
  background: var(--kt-sf0);
}
.kt-translation-result--error,
.kt-translation-panel--embedded .kt-translation-result--error {
  padding: 0;
  border: 0;
  background: transparent;
}
.kt-translation-result__error-service {
  font-weight: 600;
  margin-inline-end: 6px;
}
.kt-translation-result__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
  margin-bottom: 6px;
}
.kt-translation-result__meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.kt-translation-result__service {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.kt-translation-result__label {
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 600;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kt-translation-result__actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 2px;
  margin-inline-start: auto;
}
.kt-translation-result__text {
  margin: 0;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 14px);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
  -webkit-user-select: text;
}
.kt-translation-result__placeholder {
  margin: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.5;
}
.kt-translation-result__streaming {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--kt-pri);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.35;
}
.kt-translation-result--empty {
  min-height: 84px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
}
.kt-translation-dict {
  padding-top: 10px;
  border-top: 1px solid var(--kt-linev);
}
.kt-translation-dict__tabs.MuiTabs-root {
  width: fit-content;
  max-width: 100%;
}
.kt-translation-dict__tabs .MuiTab-root,
.kt-translation-dict__tabs .MuiTab-root.Mui-selected {
  font-weight: 500;
}
.kt-translation-dict__heading {
  margin: 0 0 8px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 600;
  line-height: 1.4;
}

/* Dictionary and suggestion panes locked to 15 / 14 / 13px. */
.kt-dict-section-title {
  color: var(--kt-on);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 600;
  line-height: 1.4;
  margin-bottom: 6px;
}
.kt-dict-list {
  margin: 4px 0 0;
  padding-inline-start: 18px;
  font-size: var(--kt-text-body, 14px);
  line-height: 1.6;
}
.kt-dict-list li + li {
  margin-top: 4px;
}
.kt-dict-pos {
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 600;
  margin-inline-end: 6px;
}
.kt-dict-forms {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin-top: 10px;
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.5;
}
.kt-dict-forms__list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--kt-on);
}
.kt-dict-forms__item {
  color: var(--kt-on);
  font-weight: 400;
}
.kt-dict-example {
  font-size: var(--kt-text-body, 14px);
  line-height: 1.6;
}
.kt-dict-example + .kt-dict-example {
  margin-top: 8px;
}
.kt-dict-example__trans {
  margin-top: 2px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  font-style: normal;
  line-height: 1.5;
}
.kt-dict-meta-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.45;
}
.kt-dict-meta-item {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}
.kt-dict-meta-label {
  color: var(--kt-onv);
  font-weight: 500;
}
.kt-dict-meta-value {
  color: var(--kt-on);
  font-weight: 500;
}
.kt-list-toggle-btn {
  display: inline-flex;
  align-items: center;
  margin-top: 6px;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-pri);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.35;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-list-toggle-btn:hover {
    background: color-mix(in oklab, var(--kt-pri) 10%, transparent);
  }
}
.kt-list-toggle-btn:focus-visible {
  outline: 2px solid var(--kt-pri);
  outline-offset: 2px;
}

.kt-sug-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.kt-sug-list__item {
  padding: 2px 0;
  border-bottom: 1px solid var(--kt-linev);
}
.kt-sug-list__item:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}
.kt-sug-list__btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-sug-list__btn:hover {
    background: var(--kt-sf1);
    background: color-mix(in oklab, var(--kt-on) 5%, transparent);
  }
}
.kt-sug-list__btn:focus-visible {
  outline: 2px solid var(--kt-pri);
  outline-offset: -2px;
  background: color-mix(in oklab, var(--kt-pri) 8%, transparent);
}
.kt-sug-list__static {
  padding: 6px 8px;
}
.kt-sug-list__copy {
  min-width: 0;
  flex: 1 1 auto;
}
.kt-sug-list__term {
  color: var(--kt-on);
  font-size: var(--kt-text-body, 14px);
  font-weight: 600;
  line-height: 1.45;
}
.kt-sug-list__desc {
  margin-top: 2px;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.5;
}
.kt-sug-list__arrow {
  flex: none;
  font-size: 18px;
  color: var(--kt-onv);
  opacity: 0.6;
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-sug-list__btn:hover .kt-sug-list__arrow {
    opacity: 1;
    color: var(--kt-on);
  }
}
.kt-sug-list__btn:focus-visible .kt-sug-list__arrow {
  opacity: 1;
  color: var(--kt-pri);
}
@media (prefers-reduced-motion: no-preference) {
  @media (hover: hover) {
    .kt-sug-list__btn:hover .kt-sug-list__arrow {
      transform: translateX(2px);
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .kt-sug-list__btn,
  .kt-sug-list__arrow,
  .kt-list-toggle-btn {
    transition: none;
  }
}
@media (forced-colors: active) {
  .kt-translation-toolbar__select .kt-m3-select__trigger,
  .kt-translation-source .MuiFilledInput-root {
    border-color: CanvasText;
  }
}
`;
