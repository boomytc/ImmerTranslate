import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { API_SPE_TYPES, getApiDisplayName } from "../config";
import ApiProviderIcon from "../components/ApiProviderIcon";
import { createMenuKeyDownHandler } from "../libs/menuFocus";
import {
  createM3CssVariables,
  M3_GLOBAL_CSS,
  resolveM3Colors,
} from "../styles/m3";

const DARK_M3_COLORS = resolveM3Colors("dark");
const DARK_M3_VARS = createM3CssVariables(DARK_M3_COLORS);
const SUBTITLE_MENU_THEME = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: DARK_M3_COLORS.primary,
      contrastText: DARK_M3_COLORS.onPrimary,
    },
    text: {
      primary: DARK_M3_COLORS.onSurface,
      secondary: DARK_M3_COLORS.onSurfaceVariant,
    },
  },
});

const MENU_CSS = String.raw`
.yt-kt-menu {
  box-sizing: border-box;
  width: 296px;
  max-height: min(380px, 70vh);
  display: flex;
  flex-direction: column;
  padding: 6px;
  border-radius: var(--kt-radius-surface, 12px);
  border: 1px solid var(--kt-linev);
  background: var(--kt-liquid, var(--kt-sf0));
  backdrop-filter: var(--kt-liquid-blur, var(--kt-glass-blur));
  -webkit-backdrop-filter: var(--kt-liquid-blur, var(--kt-glass-blur));
  color: var(--kt-on);
  font-family: var(--kt-font-sans);
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.4;
  box-shadow: var(--kt-shadow-menu);
  transform-origin: bottom right;
  animation: yt-kt-menu-in var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
  user-select: none;
}

.yt-kt-menu:focus {
  outline: none;
}

@keyframes yt-kt-menu-in {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: none; }
}

.yt-kt-item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 36px;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-on);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.yt-kt-item:hover:not(:disabled) {
  background: var(--kt-sf2);
}

.yt-kt-item:focus-visible {
  outline: 2px solid var(--kt-pri);
  outline-offset: -2px;
  background: var(--kt-sf2);
}

.yt-kt-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.yt-kt-item__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.yt-kt-item__value {
  flex: 0 1 auto;
  max-width: 55%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
  font-size: 12px;
  color: var(--kt-onv);
}

.yt-kt-chevron {
  flex: none;
  color: var(--kt-onv);
  font-size: 15px;
  line-height: 1;
}

.yt-kt-switch {
  flex: none;
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  border: 1.5px solid var(--kt-line);
  background: var(--kt-sf2);
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1)),
    border-color var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.yt-kt-switch[data-checked="true"] {
  border-color: var(--kt-pri);
  background: var(--kt-pri);
}

.yt-kt-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--kt-onv);
  transition: transform var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1)),
    background-color var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.yt-kt-switch[data-checked="true"] .yt-kt-switch__thumb {
  background: var(--kt-onpri);
  transform: translateX(14px);
}

.yt-kt-divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--kt-linev);
}

.yt-kt-download {
  position: relative;
  overflow: hidden;
  justify-content: center;
  font-weight: 500;
}

.yt-kt-download[data-ready="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}

.yt-kt-download[data-ready="true"]:hover:not(:disabled) {
  background: color-mix(in oklab, var(--kt-onpric) 8%, var(--kt-pric));
}

.yt-kt-download__label {
  text-align: center;
}

.yt-kt-progress-track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--kt-sf3);
}

.yt-kt-progress-fill {
  height: 100%;
  background: var(--kt-pri);
  transition: width 180ms var(--kt-ease, ease-out);
}

.yt-kt-subhead {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 4px 6px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--kt-linev);
  color: var(--kt-on);
  font-weight: 600;
}

.yt-kt-back {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--kt-radius-sm, 6px);
  background: transparent;
  color: var(--kt-on);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  transition: background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.yt-kt-back:hover {
  background: var(--kt-sf2);
}

.yt-kt-back:focus-visible {
  outline: 2px solid var(--kt-pri);
  outline-offset: -2px;
  background: var(--kt-sf2);
}

.yt-kt-sublist {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: yt-kt-sub-in var(--kt-dur, 150ms) var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

@keyframes yt-kt-sub-in {
  from { opacity: 0; transform: translateX(8px); }
  to { opacity: 1; transform: none; }
}

.yt-kt-option {
  justify-content: flex-start;
  gap: 8px;
}

.yt-kt-option[aria-checked="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}

.yt-kt-option[aria-checked="true"]:hover:not(:disabled) {
  background: color-mix(in oklab, var(--kt-onpric) 8%, var(--kt-pric));
}

.yt-kt-check {
  flex: none;
  width: 14px;
  color: var(--kt-pri);
  font-weight: 700;
  text-align: center;
}

@media (forced-colors: active) {
  .yt-kt-item:focus-visible,
  .yt-kt-back:focus-visible {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .yt-kt-menu,
  .yt-kt-sublist {
    animation: none;
  }
  .yt-kt-switch,
  .yt-kt-switch__thumb,
  .yt-kt-item,
  .yt-kt-back,
  .yt-kt-progress-fill {
    transition: none;
  }
}
`;

function SwitchRow({ label, name, value, onChange, disabled }) {
  const handleClick = useCallback(() => {
    if (disabled) return;
    onChange({ name, value: !value });
  }, [disabled, name, onChange, value]);

  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={Boolean(value)}
      disabled={disabled}
      className="yt-kt-item"
      onClick={handleClick}
    >
      <span className="yt-kt-item__label">{label}</span>
      <span className="yt-kt-switch" data-checked={value ? "true" : "false"}>
        <span className="yt-kt-switch__thumb" aria-hidden="true" />
      </span>
    </button>
  );
}

function SubmenuTrigger({ label, valueLabel, onClick, disabled, triggerRef }) {
  const handleKeyDown = useCallback(
    (event) => {
      if (disabled || event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      onClick?.();
    },
    [disabled, onClick]
  );

  return (
    <button
      ref={triggerRef}
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      disabled={disabled}
      className="yt-kt-item"
      onClick={onClick}
      onKeyDown={handleKeyDown}
    >
      <span className="yt-kt-item__label">{label}</span>
      <span className="yt-kt-item__value" title={valueLabel}>
        {valueLabel}
      </span>
      <span className="yt-kt-chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

/**
 * 视频播放器字幕快捷菜单（单面板内钻取子视图 + 确定性底部进度轨）。
 */
export function Menus({
  i18n,
  formData,
  progressed = 0,
  updateSetting,
  downloadSubtitle,
  transApis,
  onClose,
  autoFocusFirst = false,
  showAiSegmentation = true,
  showAiContext = true,
}) {
  const [activeSubmenu, setActiveSubmenu] = useState(null);
  const menuRef = useRef(null);
  const triggerRefs = useRef({});
  const prevSubmenuRef = useRef(null);
  const mountedRef = useRef(false);
  const handleMenuNavigation = useMemo(() => createMenuKeyDownHandler(), []);

  const handleChange = useCallback(
    ({ name, value }) => {
      updateSetting({ name, value });
    },
    [updateSetting]
  );

  const enabledApis = useMemo(
    () => (transApis || []).filter((api) => !api.isDisabled),
    [transApis]
  );

  const aiEnabledApis = useMemo(
    () => enabledApis.filter((api) => API_SPE_TYPES.ai.has(api.apiType)),
    [enabledApis]
  );

  const transApiOptions = useMemo(
    () =>
      enabledApis.map((api) => ({
        value: api.apiSlug,
        label: getApiDisplayName(api),
        apiType: api.apiType,
      })),
    [enabledApis]
  );

  const aiServiceOptions = useMemo(() => {
    const options = [{ value: "-", label: i18n("disable"), apiType: null }];
    aiEnabledApis.forEach((api) => {
      options.push({
        value: api.apiSlug,
        label: getApiDisplayName(api),
        apiType: api.apiType,
      });
    });
    return options;
  }, [aiEnabledApis, i18n]);

  const hasAiServices = aiServiceOptions.length > 1;
  const showAiSegRow = showAiSegmentation && hasAiServices;
  const showAiContextRow = showAiContext && hasAiServices;

  const { apiSlug, segSlug, isBilingual, autoTranslate, aiContextSlug } =
    formData;

  const submenuConfig = useMemo(() => {
    if (activeSubmenu === "apiSlug") {
      return {
        title: i18n("translate_service"),
        name: "apiSlug",
        value: apiSlug,
        options: transApiOptions,
      };
    }
    if (activeSubmenu === "segSlug" && showAiSegRow) {
      return {
        title: i18n("ai_segmentation"),
        name: "segSlug",
        value: segSlug || "-",
        options: aiServiceOptions,
      };
    }
    if (activeSubmenu === "aiContextSlug" && showAiContextRow) {
      return {
        title: i18n("ai_enhanced_context"),
        name: "aiContextSlug",
        value: aiContextSlug || "-",
        options: aiServiceOptions,
      };
    }
    return null;
  }, [
    activeSubmenu,
    aiContextSlug,
    aiServiceOptions,
    apiSlug,
    i18n,
    segSlug,
    showAiContextRow,
    showAiSegRow,
    transApiOptions,
  ]);

  const submenuKey = submenuConfig?.name || null;

  useEffect(() => {
    const menuEl = menuRef.current;
    if (!menuEl) return;

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (autoFocusFirst) {
        const firstItem = menuEl.querySelector(
          '[role^="menuitem"]:not([disabled])'
        );
        (firstItem || menuEl).focus({ preventScroll: true });
      } else {
        menuEl.focus({ preventScroll: true });
      }
      prevSubmenuRef.current = submenuKey;
      return;
    }

    const previousSubmenu = prevSubmenuRef.current;
    prevSubmenuRef.current = submenuKey;

    if (submenuKey && submenuKey !== previousSubmenu) {
      const target =
        menuEl.querySelector(
          '[role="menuitemradio"][aria-checked="true"]:not([disabled])'
        ) ||
        menuEl.querySelector('[role="menuitemradio"]:not([disabled])') ||
        menuEl.querySelector(".yt-kt-back");
      target?.focus({ preventScroll: true });
    } else if (!submenuKey && previousSubmenu) {
      const triggerEl = triggerRefs.current[previousSubmenu];
      (triggerEl || menuEl).focus({ preventScroll: true });
    }
  }, [autoFocusFirst, submenuKey]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (submenuConfig) {
        setActiveSubmenu(null);
      } else {
        onClose?.();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [submenuConfig, onClose]);

  const handleContainerKeyDown = useCallback(
    (event) => {
      if (submenuConfig && event.key === "ArrowLeft") {
        event.preventDefault();
        event.stopPropagation();
        setActiveSubmenu(null);
        return;
      }
      handleMenuNavigation(event);
    },
    [handleMenuNavigation, submenuConfig]
  );

  const clampedProgress = Math.max(
    0,
    Math.min(100, Math.round(progressed || 0))
  );
  const showDownloadAction = Boolean(autoTranslate) && clampedProgress > 0;
  const statusLabel =
    clampedProgress === 100
      ? i18n("download_subtitles")
      : `${i18n("generating_bilingual_subtitles")} ${clampedProgress}%`;

  const findLabel = (options, val) =>
    options.find((opt) => opt.value === val)?.label || options[0]?.label || "";

  return (
    <ThemeProvider theme={SUBTITLE_MENU_THEME}>
      <div
        className="kt-m3-root"
        data-theme="dark"
        data-isolate-rem="true"
        style={{ ...DARK_M3_VARS, colorScheme: "dark" }}
      >
        <style>{M3_GLOBAL_CSS}</style>
        <style>{MENU_CSS}</style>
        <div
          ref={menuRef}
          className="yt-kt-menu"
          role="menu"
          tabIndex={-1}
          onKeyDown={handleContainerKeyDown}
        >
          {submenuConfig ? (
            <>
              <div className="yt-kt-subhead">
                <button
                  type="button"
                  className="yt-kt-back"
                  aria-label={i18n("back_label")}
                  onClick={() => setActiveSubmenu(null)}
                >
                  ‹
                </button>
                <span>{submenuConfig.title}</span>
              </div>
              <div className="yt-kt-sublist">
                {submenuConfig.options.map((option) => {
                  const selected = option.value === submenuConfig.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      className="yt-kt-item yt-kt-option"
                      onClick={() => {
                        handleChange({
                          name: submenuConfig.name,
                          value: option.value,
                        });
                        setActiveSubmenu(null);
                      }}
                    >
                      <span className="yt-kt-check" aria-hidden="true">
                        {selected ? "✓" : ""}
                      </span>
                      {option.apiType && (
                        <ApiProviderIcon apiType={option.apiType} size={14} />
                      )}
                      <span className="yt-kt-item__label">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <SwitchRow
                onChange={handleChange}
                name="autoTranslate"
                value={autoTranslate}
                label={i18n("enable_subtitle_translate")}
              />
              <SwitchRow
                onChange={handleChange}
                name="isBilingual"
                value={isBilingual}
                label={i18n("is_bilingual_view")}
              />
              <div className="yt-kt-divider" role="separator" />
              <SubmenuTrigger
                triggerRef={(el) => {
                  triggerRefs.current.apiSlug = el;
                }}
                label={i18n("translate_service")}
                valueLabel={findLabel(transApiOptions, apiSlug)}
                disabled={transApiOptions.length === 0}
                onClick={() => setActiveSubmenu("apiSlug")}
              />
              {showAiSegRow && (
                <SubmenuTrigger
                  triggerRef={(el) => {
                    triggerRefs.current.segSlug = el;
                  }}
                  label={i18n("ai_segmentation")}
                  valueLabel={findLabel(aiServiceOptions, segSlug || "-")}
                  onClick={() => setActiveSubmenu("segSlug")}
                />
              )}
              {showAiContextRow && (
                <SubmenuTrigger
                  triggerRef={(el) => {
                    triggerRefs.current.aiContextSlug = el;
                  }}
                  label={i18n("ai_enhanced_context")}
                  valueLabel={findLabel(aiServiceOptions, aiContextSlug || "-")}
                  onClick={() => setActiveSubmenu("aiContextSlug")}
                />
              )}
              {showDownloadAction && (
                <>
                  <div className="yt-kt-divider" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    data-ready={clampedProgress === 100 ? "true" : "false"}
                    className="yt-kt-item yt-kt-download"
                    onClick={() => downloadSubtitle()}
                  >
                    <span className="yt-kt-item__label yt-kt-download__label">
                      {statusLabel}
                    </span>
                    {clampedProgress < 100 && (
                      <span className="yt-kt-progress-track" aria-hidden="true">
                        <span
                          className="yt-kt-progress-fill"
                          style={{ width: `${clampedProgress}%` }}
                        />
                      </span>
                    )}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </ThemeProvider>
  );
}
