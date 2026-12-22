import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_SPE_TYPES } from "../config";

const MENU_CSS = String.raw`
.yt-kt-menu {
  box-sizing: border-box;
  width: 268px;
  max-height: min(380px, 70vh);
  display: flex;
  flex-direction: column;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(20, 24, 31, 0.9);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: #EDF1F7;
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  transform-origin: bottom right;
  animation: yt-kt-menu-in 150ms cubic-bezier(0.22, 1, 0.36, 1);
  user-select: none;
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
  border-radius: 8px;
  background: transparent;
  color: #EDF1F7;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.yt-kt-item:hover:not(:disabled),
.yt-kt-item:focus-visible {
  outline: none;
  background: rgba(255, 255, 255, 0.1);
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
  flex: 0 1 108px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
  font-size: 12px;
  color: #9AA6B8;
}

.yt-kt-chevron {
  flex: none;
  color: #9AA6B8;
  font-size: 15px;
  line-height: 1;
}

.yt-kt-switch {
  flex: none;
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.yt-kt-switch[data-checked="true"] {
  background: #72BEF8;
}

.yt-kt-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #FFFFFF;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.yt-kt-switch[data-checked="true"] .yt-kt-switch__thumb {
  transform: translateX(14px);
}

.yt-kt-divider {
  height: 1px;
  margin: 4px 6px;
  background: rgba(255, 255, 255, 0.1);
}

.yt-kt-download {
  position: relative;
  overflow: hidden;
  justify-content: center;
  font-weight: 500;
}

.yt-kt-download[data-ready="true"] {
  background: rgba(114, 190, 248, 0.16);
  color: #D6ECFE;
}

.yt-kt-download[data-ready="true"]:hover:not(:disabled) {
  background: rgba(114, 190, 248, 0.26);
}

.yt-kt-progress-track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: rgba(255, 255, 255, 0.12);
}

.yt-kt-progress-fill {
  height: 100%;
  background: #72BEF8;
  transition: width 180ms ease-out;
}

.yt-kt-subhead {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 4px 6px;
  margin-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  font-weight: 600;
}

.yt-kt-back {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #EDF1F7;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
}

.yt-kt-back:hover,
.yt-kt-back:focus-visible {
  outline: none;
  background: rgba(255, 255, 255, 0.12);
}

.yt-kt-sublist {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: yt-kt-sub-in 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes yt-kt-sub-in {
  from { opacity: 0; transform: translateX(8px); }
  to { opacity: 1; transform: none; }
}

.yt-kt-option[aria-checked="true"] {
  background: rgba(114, 190, 248, 0.16);
  color: #D6ECFE;
  font-weight: 500;
}

.yt-kt-check {
  flex: none;
  width: 16px;
  color: #72BEF8;
  font-weight: 700;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .yt-kt-menu,
  .yt-kt-sublist {
    animation: none;
  }
  .yt-kt-switch,
  .yt-kt-switch__thumb,
  .yt-kt-item,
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
      role="switch"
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

function SubmenuTrigger({ label, valueLabel, onClick, disabled }) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      disabled={disabled}
      className="yt-kt-item"
      onClick={onClick}
    >
      <span className="yt-kt-item__label">{label}</span>
      <span className="yt-kt-item__value">{valueLabel}</span>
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
  showAiSegmentation = true,
  showAiContext = true,
}) {
  const [activeSubmenu, setActiveSubmenu] = useState(null);
  const menuRef = useRef(null);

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
        label: api.apiName,
      })),
    [enabledApis]
  );

  const aiServiceOptions = useMemo(() => {
    const options = [{ value: "-", label: i18n("disable") }];
    aiEnabledApis.forEach((api) => {
      options.push({ value: api.apiSlug, label: api.apiName });
    });
    return options;
  }, [aiEnabledApis, i18n]);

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
    if (activeSubmenu === "segSlug" && showAiSegmentation) {
      return {
        title: i18n("ai_segmentation"),
        name: "segSlug",
        value: segSlug || "-",
        options: aiServiceOptions,
      };
    }
    if (activeSubmenu === "aiContextSlug" && showAiContext) {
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
    showAiContext,
    showAiSegmentation,
    transApiOptions,
  ]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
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

  const clampedProgress = Math.max(
    0,
    Math.min(100, Math.round(progressed || 0))
  );
  const statusLabel =
    clampedProgress === 0
      ? i18n("waiting_subtitles")
      : clampedProgress === 100
        ? i18n("download_subtitles")
        : `${i18n("processing_subtitles")} ${clampedProgress}%`;

  const findLabel = (options, val) =>
    options.find((opt) => opt.value === val)?.label || options[0]?.label || "";

  return (
    <div ref={menuRef} className="yt-kt-menu" role="menu">
      <style>{MENU_CSS}</style>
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
            label={i18n("translate_service")}
            valueLabel={findLabel(transApiOptions, apiSlug)}
            disabled={transApiOptions.length === 0}
            onClick={() => setActiveSubmenu("apiSlug")}
          />
          {showAiSegmentation && (
            <SubmenuTrigger
              label={i18n("ai_segmentation")}
              valueLabel={findLabel(aiServiceOptions, segSlug || "-")}
              disabled={aiServiceOptions.length <= 1}
              onClick={() => setActiveSubmenu("segSlug")}
            />
          )}
          {showAiContext && (
            <SubmenuTrigger
              label={i18n("ai_enhanced_context")}
              valueLabel={findLabel(aiServiceOptions, aiContextSlug || "-")}
              disabled={aiServiceOptions.length <= 1}
              onClick={() => setActiveSubmenu("aiContextSlug")}
            />
          )}
          <div className="yt-kt-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            disabled={clampedProgress === 0}
            data-ready={clampedProgress === 100 ? "true" : "false"}
            className="yt-kt-item yt-kt-download"
            onClick={() => {
              if (clampedProgress === 0) return;
              downloadSubtitle();
            }}
          >
            <span className="yt-kt-item__label" style={{ textAlign: "center" }}>
              {statusLabel}
            </span>
            {clampedProgress > 0 && clampedProgress < 100 && (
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
    </div>
  );
}
