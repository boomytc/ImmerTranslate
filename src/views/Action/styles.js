import { FLOATING_BUTTON_STYLES } from "../../components/FloatingButton.styles";

/**
 * Styles for the content FAB and its floating action menu inside Shadow DOM.
 * Rules consume Editorial Ink & Cerulean tokens injected by M3Theme (`isolateRem`).
 */
export const ACTION_STYLES = String.raw`${FLOATING_BUTTON_STYLES}
.kt-fab-draggable {
  transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (prefers-reduced-motion: no-preference) {
  .kt-fab-draggable--positioned {
    transition: opacity var(--kt-dur, 150ms) var(--kt-ease, ease-out), transform 180ms var(--kt-ease, ease-out);
  }
}

.kt-content-fab.kt-content-fab--translated {
  box-sizing: border-box;
  border: 1.5px solid var(--kt-pri);
  box-shadow: var(--kt-shadow-menu);
}
.kt-content-fab:active {
  cursor: grabbing;
  box-shadow: 0 12px 30px color-mix(in oklab, var(--kt-on) 22%, transparent);
}
@keyframes kt-fab-menu-in {
  from { opacity: 0; transform: scale(0.95) translateY(4px); }
  to { opacity: 1; transform: none; }
}
[data-popper-placement^="top"] .kt-content-fab-menu { transform-origin: bottom right; }
[data-popper-placement^="bottom"] .kt-content-fab-menu { transform-origin: top right; }
[data-popper-placement^="left"] .kt-content-fab-menu { transform-origin: right center; }
[data-popper-placement^="right"] .kt-content-fab-menu { transform-origin: left center; }
.kt-content-fab-menu {
  min-width: 296px;
  max-width: min(344px, calc(100vw - 24px));
  max-height: min(520px, calc(100vh - 24px));
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px;
  border: 1px solid var(--kt-linev);
  border-radius: var(--kt-radius-panel, 16px);
  background: var(--kt-liquid, var(--kt-sf0));
  color: var(--kt-on);
  box-shadow: var(--kt-shadow-menu);
  -webkit-backdrop-filter: var(--kt-liquid-blur);
  backdrop-filter: var(--kt-liquid-blur);
  zoom: 1;
  font-size: var(--kt-text-body, 14px);
  line-height: 1.45;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
  animation: kt-fab-menu-in 140ms var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}
@media (prefers-reduced-motion: reduce) {
  .kt-content-fab-menu { animation: none; }
}

.kt-content-fab-menu__list,
.kt-content-fab-menu .MuiList-root,
.kt-content-fab-menu .MuiMenu-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
}

.kt-content-fab-menu__item.MuiMenuItem-root {
  box-sizing: border-box;
  min-height: 36px;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid transparent;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-on);
  font-size: var(--kt-text-body, 14px);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  outline: none;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
.kt-content-fab-menu__item.MuiMenuItem-root:focus:not(:focus-visible) {
  outline: none;
  box-shadow: none;
}
.kt-content-fab-menu__item.MuiMenuItem-root:focus-visible {
  outline: 2px solid var(--kt-pri);
  outline-offset: -2px;
}
.kt-content-fab-menu__item--hero.MuiMenuItem-root,
.kt-content-fab-menu__item.MuiMenuItem-root:first-child {
  min-height: 40px;
  background: var(--kt-seg-active, var(--kt-sf1));
  border-color: var(--kt-line);
  box-shadow: var(--kt-seg-active-shadow, none);
  font-weight: 600;
}
.kt-content-fab-menu__item .MuiListItemText-root {
  margin: 0;
  min-width: 0;
  overflow: hidden;
}
.kt-content-fab-menu__item .MuiListItemText-root .MuiTypography-root {
  font-size: var(--kt-text-body, 14px);
  font-weight: inherit;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.35;
}
@media (hover: hover) {
  .kt-content-fab-menu__item.MuiMenuItem-root:hover {
    background: var(--kt-sf1);
    color: var(--kt-on);
  }
  .kt-content-fab-menu__item--hero.MuiMenuItem-root:hover {
    background: var(--kt-sf2);
    border-color: var(--kt-line);
  }
  .kt-content-fab-menu__item.MuiMenuItem-root[aria-checked="true"]:hover {
    background: var(--kt-pric);
    border-color: var(--kt-pri);
    color: var(--kt-onpric);
  }
}
.kt-content-fab-menu__item.MuiMenuItem-root[aria-checked="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
  border-color: var(--kt-pri);
}
.kt-content-fab-menu__item[aria-checked="true"] .MuiListItemIcon-root {
  color: var(--kt-onpric);
}
@media (prefers-reduced-motion: no-preference) {
  .kt-content-fab-menu__item.MuiMenuItem-root {
    transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
  }
  .kt-content-fab-menu__item.MuiMenuItem-root:active {
    transform: scale(0.98);
  }
}
.kt-content-fab-menu__item .MuiListItemIcon-root {
  min-width: 20px;
  color: var(--kt-pri);
}
.kt-content-fab-menu__item svg {
  width: 18px;
  height: 18px;
}

.kt-content-fab-menu__options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--kt-linev);
}

.kt-content-fab-menu__row {
  display: grid;
  grid-template-columns: minmax(max-content, 96px) minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-height: 32px;
  box-sizing: border-box;
}
.kt-content-fab-menu__row--stacked {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.kt-content-fab-menu__row-label {
  min-width: 0;
  color: var(--kt-onv);
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.35;
}

.kt-content-fab-menu__service-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Connected 10px 2-segment toggle matching Options SettingsSegmented. */
.kt-fab-segmented {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border-radius: var(--kt-radius-control, 10px);
  background: var(--kt-seg-track, var(--kt-sf2));
}
.kt-fab-segmented__item {
  min-width: 0;
  min-height: 30px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--kt-onv);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.3;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out), box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-fab-segmented__item:hover {
    background: color-mix(in oklab, var(--kt-on) 5%, transparent);
    color: var(--kt-on);
  }
}
.kt-fab-segmented__item--active {
  background: var(--kt-seg-active, var(--kt-sf0));
  color: var(--kt-on);
  box-shadow: 0 0 0 1px var(--kt-seg-active-border, transparent), var(--kt-seg-active-shadow, var(--kt-shadow-card));
}
@media (hover: hover) {
  .kt-fab-segmented__item--active:hover {
    background: var(--kt-seg-active, var(--kt-sf0));
  }
}
@media (forced-colors: active) {
  .kt-fab-segmented__item--active {
    border: 1px solid Highlight;
  }
}

.kt-fab-segmented--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.kt-content-fab-menu__error {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.35;
  color: var(--kt-err);
}
.kt-content-fab-menu__footer {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 2px;
  padding-top: 8px;
  border-top: 1px solid var(--kt-linev);
}
.kt-content-fab-menu__hide-fab {
  width: 100%;
  min-height: 32px;
  padding: 5px 10px;
  border: 0;
  border-radius: var(--kt-radius-control, 10px);
  background: transparent;
  color: var(--kt-onv);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.35;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}
@media (hover: hover) {
  .kt-content-fab-menu__hide-fab:hover {
    background: var(--kt-sf2);
    color: var(--kt-on);
  }
}

.kt-content-fab-menu__empty {
  padding: 8px 10px;
}

.kt-fab-undo-snackbar {
  position: fixed !important;
  bottom: 24px !important;
  left: 50% !important;
  transform: translateX(-50%) !important;
  z-index: 2147483647 !important;
  pointer-events: auto;
  max-width: min(420px, calc(100vw - 32px)) !important;
  box-sizing: border-box !important;
}
`;
