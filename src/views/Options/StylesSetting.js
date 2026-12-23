import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import { css } from "@emotion/css";
import { useI18n } from "../../hooks/I18n";
import { useAlert } from "../../hooks/Alert";
import { useConfirm } from "../../hooks/Confirm";
import {
  toPersistedCustomStyle,
  useAllTextStyles,
  useStyleList,
} from "../../hooks/CustomStyles";
import { OPT_STYLE_FUN } from "../../config/styles";
import { useSetting } from "../../hooks/Setting";
import { useSystemDarkPreference } from "../../hooks/SystemColorScheme";
import { kissLog } from "../../libs/log";
import {
  createM3CssVariables,
  resolveM3Colors,
  resolveM3ThemeMode,
} from "../../styles/m3";
import CodeField, { isValidCssText } from "./CodeField";
import {
  colorToHex,
  hexToRgb,
  objectToCss,
  parseCssToObject,
  parseRgba,
} from "./subtitleStyleUtils";
import {
  SettingsAdvanced,
  SettingsRange,
  SettingsSegmented,
} from "./SettingsCard";

const FUN_STYLE_SET = new Set(OPT_STYLE_FUN);
const UNDERLINE_OPTIONS = ["none", "solid", "dashed", "dotted", "wavy"];
const AUTO_SAVE_DELAY_MS = 400;
const DEFAULT_NEW_STYLE_CODE = "color: #2B82D9;";

function VisualStyleBuilder({
  styleCode = "",
  onPreviewCode,
  onCommitCode,
  onDebouncedCode,
  onFlush,
}) {
  const i18n = useI18n();
  const cssObj = useMemo(() => parseCssToObject(styleCode), [styleCode]);

  const buildPatchedCode = (patch) => {
    const next = { ...cssObj };
    Object.entries(patch).forEach(([key, val]) => {
      if (val === "" || val === null || val === undefined) {
        delete next[key];
      } else {
        next[key] = val;
      }
    });
    return objectToCss(next);
  };

  const textColor = cssObj["color"] || "";
  const bgRgba = parseRgba(cssObj["background-color"] || "") || {
    r: 15,
    g: 92,
    b: 158,
    a: 0,
  };
  const borderLeftRaw = cssObj["border-left"] || "";
  const hasLeftBorder = Boolean(borderLeftRaw && borderLeftRaw !== "none");
  const borderColorMatch = borderLeftRaw.match(
    /#[0-9a-f]{3,6}|rgba?\([^)]+\)/i
  );
  const borderColor = borderColorMatch
    ? colorToHex(borderColorMatch[0])
    : "#0f5c9e";
  const decoLine = cssObj["text-decoration-line"] || "";
  const decoStyle = decoLine.includes("underline")
    ? cssObj["text-decoration-style"] || "solid"
    : "none";
  const opacityPct = Number.isFinite(parseFloat(cssObj["opacity"]))
    ? Math.round(
        Math.min(1, Math.max(0.4, parseFloat(cssObj["opacity"]))) * 100
      )
    : 100;

  const buildBgPatch = (pct) => {
    if (pct <= 0) {
      return { "background-color": "" };
    }
    return {
      "background-color": `rgba(${bgRgba.r}, ${bgRgba.g}, ${bgRgba.b}, ${(pct / 100).toFixed(2)})`,
      "border-radius": cssObj["border-radius"] || "4px",
    };
  };

  const buildOpacityPatch = (pct) => ({
    opacity: pct >= 100 ? "" : (pct / 100).toFixed(2),
  });

  return (
    <div className="kt-style-builder">
      <div className="kt-style-builder__row">
        <span className="kt-style-builder__label">
          {i18n("style_builder_text_color")}
        </span>
        <div className="kt-style-builder__controls">
          <input
            type="color"
            className="kt-color-swatch"
            aria-label={i18n("style_builder_text_color")}
            value={textColor ? colorToHex(textColor) : "#0f5c9e"}
            onChange={(event) =>
              onDebouncedCode(buildPatchedCode({ color: event.target.value }))
            }
            onBlur={onFlush}
          />
          <Button
            size="small"
            variant={textColor ? "text" : "outlined"}
            onClick={() => onCommitCode(buildPatchedCode({ color: "" }))}
          >
            {i18n("style_builder_inherit")}
          </Button>
        </div>
      </div>

      <div className="kt-style-builder__row">
        <span className="kt-style-builder__label">
          {i18n("style_builder_bg_tint")}
        </span>
        <div className="kt-style-builder__controls">
          <input
            type="color"
            className="kt-color-swatch"
            style={{ opacity: bgRgba.a > 0 ? 1 : 0.35 }}
            aria-label={i18n("style_builder_bg_tint")}
            value={colorToHex(`rgb(${bgRgba.r}, ${bgRgba.g}, ${bgRgba.b})`)}
            onChange={(event) => {
              const rgb = hexToRgb(event.target.value);
              const nextAlpha = bgRgba.a > 0 ? bgRgba.a : 0.12;
              onDebouncedCode(
                buildPatchedCode({
                  "background-color": `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${nextAlpha})`,
                  "border-radius": cssObj["border-radius"] || "4px",
                })
              );
            }}
            onBlur={onFlush}
          />
          <SettingsRange
            label={i18n("style_builder_bg_tint")}
            value={Math.round(bgRgba.a * 100)}
            min={0}
            max={40}
            step={2}
            unit="%"
            onInput={(pct) =>
              onPreviewCode(buildPatchedCode(buildBgPatch(pct)))
            }
            onChange={(pct) =>
              onCommitCode(buildPatchedCode(buildBgPatch(pct)))
            }
          />
        </div>
      </div>

      <div className="kt-style-builder__row">
        <span className="kt-style-builder__label">
          {i18n("style_builder_left_border")}
        </span>
        <div className="kt-style-builder__controls">
          <Switch
            size="small"
            checked={hasLeftBorder}
            inputProps={{ "aria-label": i18n("style_builder_left_border") }}
            onChange={(_event, checked) => {
              if (!checked) {
                onCommitCode(
                  buildPatchedCode({ "border-left": "", "padding-left": "" })
                );
              } else {
                onCommitCode(
                  buildPatchedCode({
                    "border-left": `2px solid ${borderColor}`,
                    "padding-left": "8px",
                  })
                );
              }
            }}
          />
          {hasLeftBorder && (
            <input
              type="color"
              className="kt-color-swatch"
              aria-label={i18n("style_builder_left_border")}
              value={borderColor}
              onChange={(event) =>
                onDebouncedCode(
                  buildPatchedCode({
                    "border-left": `2px solid ${event.target.value}`,
                    "padding-left": cssObj["padding-left"] || "8px",
                  })
                )
              }
              onBlur={onFlush}
            />
          )}
        </div>
      </div>

      <div className="kt-style-builder__row">
        <span className="kt-style-builder__label">
          {i18n("style_builder_underline")}
        </span>
        <div className="kt-style-builder__controls">
          <SettingsSegmented
            value={decoStyle}
            label={i18n("style_builder_underline")}
            onChange={(value) => {
              if (value === "none") {
                onCommitCode(
                  buildPatchedCode({
                    "text-decoration-line": "",
                    "text-decoration-style": "",
                    "text-underline-offset": "",
                  })
                );
              } else {
                onCommitCode(
                  buildPatchedCode({
                    "text-decoration-line": "underline",
                    "text-decoration-style": value,
                    "text-underline-offset": "3px",
                  })
                );
              }
            }}
            items={UNDERLINE_OPTIONS.map((opt) => ({
              value: opt,
              label: i18n(`style_builder_underline_${opt}`),
            }))}
          />
        </div>
      </div>

      <div className="kt-style-builder__row">
        <span className="kt-style-builder__label">{i18n("opacity")}</span>
        <div className="kt-style-builder__controls">
          <SettingsRange
            label={i18n("opacity")}
            value={opacityPct}
            min={40}
            max={100}
            step={5}
            unit="%"
            onInput={(pct) =>
              onPreviewCode(buildPatchedCode(buildOpacityPatch(pct)))
            }
            onChange={(pct) =>
              onCommitCode(buildPatchedCode(buildOpacityPatch(pct)))
            }
          />
        </div>
      </div>
    </div>
  );
}

function StyleRailItem({ styleItem, selected, onSelect }) {
  const i18n = useI18n();
  const sampleClass = useMemo(
    () =>
      styleItem.styleCode
        ? css`
            ${styleItem.styleCode}
          `
        : undefined,
    [styleItem.styleCode]
  );

  return (
    <ListItem disablePadding className="kt-master-row">
      <ListItemButton
        className="kt-master-row__btn kt-style-list-btn"
        selected={selected}
        aria-current={selected ? "true" : undefined}
        onClick={onSelect}
      >
        <span className="kt-style-list-btn__name">{styleItem.styleName}</span>
        <span className="kt-style-list-btn__sample">
          <span className={sampleClass}>
            {i18n("style_preview_translation")}
          </span>
        </span>
      </ListItemButton>
    </ListItem>
  );
}

/**
 * 译文展现样式设置主页面组件 (StylesSetting)
 */
export default function StylesSetting() {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { setting } = useSetting();
  const { addStyle, deleteStyle, updateStyle } = useStyleList();
  const { builtinStyles, customStyles, allTextStyles } = useAllTextStyles();

  const recommendedBuiltins = useMemo(
    () => builtinStyles.filter((item) => !FUN_STYLE_SET.has(item.styleSlug)),
    [builtinStyles]
  );
  const funBuiltins = useMemo(
    () => builtinStyles.filter((item) => FUN_STYLE_SET.has(item.styleSlug)),
    [builtinStyles]
  );

  const prefersDark = useSystemDarkPreference();
  const resolvedThemeMode = resolveM3ThemeMode(
    setting.darkMode || "auto",
    prefersDark
  );

  const urlStyleSlug = searchParams.get("style") || "";
  const [selectedSlug, setSelectedSlug] = useState(
    () => location.state?.selectStyleSlug || urlStyleSlug || ""
  );
  const [showDecorative, setShowDecorative] = useState(() =>
    FUN_STYLE_SET.has(location.state?.selectStyleSlug || urlStyleSlug || "")
  );
  const [previewBgOverride, setPreviewBgOverride] = useState(null);
  const previewBg = previewBgOverride || resolvedThemeMode;

  const [draftStyle, setDraftStyle] = useState(null);
  const [nameError, setNameError] = useState("");
  const [cssError, setCssError] = useState("");

  const draftRef = useRef(null);
  const persistedRef = useRef(null);
  const lastSyncedSnapshotRef = useRef("");
  const prevUrlSlugRef = useRef(urlStyleSlug);
  const saveTimerRef = useRef(null);
  const inFlightSaveCountRef = useRef(0);
  const pendingSelectNewRef = useRef(false);
  const shouldFocusNameRef = useRef(false);
  const prevCustomCountRef = useRef(customStyles.length);
  const nameInputRef = useRef(null);
  const updateStyleRef = useRef(updateStyle);
  const alertRef = useRef(alert);
  const i18nRef = useRef(i18n);

  useEffect(() => {
    updateStyleRef.current = updateStyle;
    alertRef.current = alert;
    i18nRef.current = i18n;
  }, [alert, i18n, updateStyle]);

  const setSelectedSlugWithUrl = useCallback(
    (slug) => {
      setSelectedSlug(slug);
      setSearchParams(
        (prev) => {
          const current = prev.get("style") || "";
          if (current === (slug || "")) {
            return prev;
          }
          const next = new URLSearchParams(prev);
          if (slug) {
            next.set("style", slug);
          } else {
            next.delete("style");
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const commitDraft = useCallback((candidate) => {
    if (!candidate || candidate.isBuiltin || !candidate.styleSlug) {
      return;
    }
    const trimmedName = String(candidate.styleName || "").trim();
    if (!trimmedName || !isValidCssText(candidate.styleCode)) {
      return;
    }
    const nextPersisted = toPersistedCustomStyle({
      ...candidate,
      styleName: trimmedName,
    });
    const prevPersisted = toPersistedCustomStyle(persistedRef.current || {});
    if (JSON.stringify(nextPersisted) === JSON.stringify(prevPersisted)) {
      return;
    }
    const nextPersistedDraft = { ...candidate, styleName: trimmedName };
    inFlightSaveCountRef.current += 1;
    Promise.resolve(updateStyleRef.current(candidate.styleSlug, nextPersisted))
      .then(() => {
        if (draftRef.current?.styleSlug === candidate.styleSlug) {
          persistedRef.current = nextPersistedDraft;
        }
      })
      .catch((error) => {
        kissLog("save custom style", error);
        alertRef.current.error(i18nRef.current("error_got_some_wrong"));
      })
      .finally(() => {
        inFlightSaveCountRef.current = Math.max(
          0,
          inFlightSaveCountRef.current - 1
        );
      });
  }, []);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    commitDraft(draftRef.current);
  }, [commitDraft]);

  const scheduleDebouncedSave = useCallback(
    (nextDraft) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        commitDraft(nextDraft || draftRef.current);
      }, AUTO_SAVE_DELAY_MS);
    },
    [commitDraft]
  );

  useEffect(() => () => flushPendingSave(), [flushPendingSave]);

  useEffect(() => {
    const targetSlug = location.state?.selectStyleSlug;
    if (targetSlug) {
      flushPendingSave();
      setSelectedSlugWithUrl(targetSlug);
      if (FUN_STYLE_SET.has(targetSlug)) {
        setShowDecorative(true);
      }
    }
  }, [
    flushPendingSave,
    location.key,
    location.state?.selectStyleSlug,
    setSelectedSlugWithUrl,
  ]);

  useEffect(() => {
    if (urlStyleSlug !== prevUrlSlugRef.current) {
      prevUrlSlugRef.current = urlStyleSlug;
      if (urlStyleSlug && urlStyleSlug !== selectedSlug) {
        flushPendingSave();
        setSelectedSlug(urlStyleSlug);
        if (FUN_STYLE_SET.has(urlStyleSlug)) {
          setShowDecorative(true);
        }
      }
    }
  }, [flushPendingSave, selectedSlug, urlStyleSlug]);

  useEffect(() => {
    if (
      pendingSelectNewRef.current &&
      customStyles.length > prevCustomCountRef.current
    ) {
      const newest = customStyles[customStyles.length - 1];
      if (newest?.styleSlug) {
        setSelectedSlugWithUrl(newest.styleSlug);
      }
      pendingSelectNewRef.current = false;
    }
    prevCustomCountRef.current = customStyles.length;
  }, [customStyles, setSelectedSlugWithUrl]);

  useEffect(() => {
    if (allTextStyles.length === 0) {
      setSelectedSlug("");
      return;
    }
    if (pendingSelectNewRef.current) {
      return;
    }
    const exists = allTextStyles.some(
      (item) => item.styleSlug === selectedSlug
    );
    if (!exists) {
      const fallback = customStyles[0] || builtinStyles[0] || allTextStyles[0];
      if (fallback) {
        setSelectedSlugWithUrl(fallback.styleSlug);
      }
    }
  }, [
    allTextStyles,
    builtinStyles,
    customStyles,
    selectedSlug,
    setSelectedSlugWithUrl,
  ]);

  const selectedStyle = useMemo(
    () =>
      allTextStyles.find((item) => item.styleSlug === selectedSlug) ||
      allTextStyles[0] ||
      null,
    [allTextStyles, selectedSlug]
  );

  const selectedSnapshot = useMemo(
    () => JSON.stringify(selectedStyle || {}),
    [selectedStyle]
  );

  useEffect(() => {
    if (!selectedStyle) {
      lastSyncedSnapshotRef.current = "";
      draftRef.current = null;
      persistedRef.current = null;
      setDraftStyle(null);
      setNameError("");
      setCssError("");
      return;
    }
    const switchedSlug =
      draftRef.current?.styleSlug !== selectedStyle.styleSlug;
    if (switchedSlug) {
      lastSyncedSnapshotRef.current = selectedSnapshot;
      const next = { ...selectedStyle };
      draftRef.current = next;
      persistedRef.current = next;
      setDraftStyle(next);
      setNameError("");
      setCssError("");
      return;
    }
    if (
      selectedSnapshot !== lastSyncedSnapshotRef.current &&
      !saveTimerRef.current &&
      inFlightSaveCountRef.current === 0
    ) {
      lastSyncedSnapshotRef.current = selectedSnapshot;
      const next = { ...selectedStyle };
      persistedRef.current = next;
      const currentDraft = draftRef.current;
      const hasInvalidDraft =
        currentDraft &&
        (!String(currentDraft.styleName || "").trim() ||
          !isValidCssText(currentDraft.styleCode));
      if (hasInvalidDraft) {
        return;
      }
      draftRef.current = next;
      setDraftStyle(next);
      setNameError("");
      setCssError("");
    }
  }, [selectedSnapshot, selectedStyle]);

  useEffect(() => {
    if (
      shouldFocusNameRef.current &&
      selectedStyle &&
      !selectedStyle.isBuiltin
    ) {
      shouldFocusNameRef.current = false;
      window.setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select?.();
      }, 0);
    }
  }, [selectedStyle]);

  const activeDraft =
    draftStyle && draftStyle.styleSlug === selectedStyle?.styleSlug
      ? draftStyle
      : selectedStyle || {};
  const isBuiltin = Boolean(selectedStyle?.isBuiltin);

  const stagePreviewClass = useMemo(
    () =>
      activeDraft.styleCode
        ? css`
            ${activeDraft.styleCode}
          `
        : undefined,
    [activeDraft.styleCode]
  );

  const applyDraftPatch = (patch, mode = "debounced") => {
    const base = draftRef.current || selectedStyle || {};
    const next = { ...base, ...patch };
    draftRef.current = next;
    setDraftStyle(next);

    if (mode === "immediate") {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      commitDraft(next);
    } else if (mode === "debounced") {
      scheduleDebouncedSave(next);
    }
  };

  const handleNameChange = (event) => {
    const value = event.target.value;
    setNameError(value.trim() ? "" : i18n("error_cant_be_blank"));
    applyDraftPatch({ styleName: value }, "debounced");
  };

  const handleNameBlur = () => {
    const value = String(draftRef.current?.styleName || "");
    if (!value.trim()) {
      setNameError(i18n("error_cant_be_blank"));
      return;
    }
    setNameError("");
    flushPendingSave();
  };

  const handleCodeChange = (event) => {
    const value = event.target.value;
    if (cssError && isValidCssText(value)) {
      setCssError("");
    }
    applyDraftPatch({ styleCode: value }, "debounced");
  };

  const handleCodeBlur = () => {
    const value = String(draftRef.current?.styleCode || "");
    if (!isValidCssText(value)) {
      setCssError(i18n("code_invalid_css"));
      return;
    }
    setCssError("");
    flushPendingSave();
  };

  const handleSelectStyle = (slug) => {
    if (slug === selectedStyle?.styleSlug) return;
    flushPendingSave();
    setSelectedSlugWithUrl(slug);
  };

  const handleAddStyle = () => {
    flushPendingSave();
    pendingSelectNewRef.current = true;
    shouldFocusNameRef.current = true;
    Promise.resolve(
      addStyle({
        styleName: i18n("new_style"),
        styleCode: DEFAULT_NEW_STYLE_CODE,
      })
    ).catch((error) => {
      pendingSelectNewRef.current = false;
      shouldFocusNameRef.current = false;
      kissLog("add custom style", error);
      alert.error(i18n("error_got_some_wrong"));
    });
  };

  const handleDuplicateStyle = () => {
    if (!selectedStyle) return;
    flushPendingSave();
    pendingSelectNewRef.current = true;
    shouldFocusNameRef.current = true;
    Promise.resolve(
      addStyle({
        styleName: activeDraft.styleName || selectedStyle.styleName,
        styleCode: activeDraft.styleCode ?? selectedStyle.styleCode ?? "",
      })
    ).catch((error) => {
      pendingSelectNewRef.current = false;
      shouldFocusNameRef.current = false;
      kissLog("duplicate custom style", error);
      alert.error(i18n("error_got_some_wrong"));
    });
  };

  const handleDeleteStyle = async () => {
    if (isBuiltin || !selectedStyle) return;
    const displayName =
      activeDraft.styleName ||
      selectedStyle.styleName ||
      selectedStyle.styleSlug;
    const isConfirmed = await confirm({
      message: i18n("delete_style_confirm").replace("{name}", displayName),
      confirmText: i18n("delete_style"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      try {
        await deleteStyle(selectedStyle.styleSlug);
        draftRef.current = null;
        persistedRef.current = null;
      } catch (error) {
        kissLog("delete custom style", error);
        alert.error(i18n("error_got_some_wrong"));
      }
    }
  };

  const previewColors = resolveM3Colors(previewBg);

  return (
    <Box className="kt-master-detail">
      <Box className="kt-master-rail">
        <Box className="kt-master-rail__header">
          <Button
            size="small"
            id="add-style-button"
            variant="contained"
            fullWidth
            onClick={handleAddStyle}
            startIcon={<AddIcon />}
          >
            {i18n("new_style")}
          </Button>
        </Box>

        <List
          disablePadding
          className="kt-master-rail__list"
          aria-label={i18n("settings_style_library")}
        >
          {customStyles.length > 0 && (
            <>
              <li className="kt-master-rail__group">{i18n("custom_styles")}</li>
              {customStyles.map((item) => (
                <StyleRailItem
                  key={item.styleSlug}
                  styleItem={
                    item.styleSlug === activeDraft.styleSlug
                      ? activeDraft
                      : item
                  }
                  selected={item.styleSlug === selectedStyle?.styleSlug}
                  onSelect={() => handleSelectStyle(item.styleSlug)}
                />
              ))}
            </>
          )}

          <li className="kt-master-rail__group">
            {i18n("style_group_recommended")}
          </li>
          {recommendedBuiltins.map((item) => (
            <StyleRailItem
              key={item.styleSlug}
              styleItem={item}
              selected={item.styleSlug === selectedStyle?.styleSlug}
              onSelect={() => handleSelectStyle(item.styleSlug)}
            />
          ))}

          {funBuiltins.length > 0 && (
            <>
              <li className="kt-master-rail__group">
                {i18n("style_group_decorative")}
              </li>
              {showDecorative ? (
                <>
                  {funBuiltins.map((item) => (
                    <StyleRailItem
                      key={item.styleSlug}
                      styleItem={item}
                      selected={item.styleSlug === selectedStyle?.styleSlug}
                      onSelect={() => handleSelectStyle(item.styleSlug)}
                    />
                  ))}
                  <li className="kt-master-rail__more-item">
                    <Button
                      size="small"
                      variant="text"
                      className="kt-master-rail__more-btn"
                      startIcon={<ExpandLessRoundedIcon fontSize="small" />}
                      aria-expanded={true}
                      onClick={() => setShowDecorative(false)}
                    >
                      {i18n("show_less_items")}
                    </Button>
                  </li>
                </>
              ) : (
                <li className="kt-master-rail__more-item">
                  <Button
                    size="small"
                    variant="text"
                    className="kt-master-rail__more-btn"
                    startIcon={<ExpandMoreRoundedIcon fontSize="small" />}
                    aria-expanded={false}
                    onClick={() => setShowDecorative(true)}
                  >
                    {i18n("show_more_items").replace(
                      "{count}",
                      String(funBuiltins.length)
                    )}
                  </Button>
                </li>
              )}
            </>
          )}
        </List>
      </Box>

      <Box className="kt-master-detail-pane">
        {selectedStyle && (
          <Stack spacing={2.5}>
            <div className="kt-detail-header">
              <div className="kt-detail-header__copy">
                <h2 className="kt-detail-header__title">
                  {activeDraft.styleName}
                </h2>
                {isBuiltin && (
                  <p className="kt-detail-header__meta">
                    {i18n("style_builtin_readonly_note")}
                  </p>
                )}
              </div>
              {isBuiltin && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ContentCopyIcon />}
                  onClick={handleDuplicateStyle}
                >
                  {i18n("create_from_preset")}
                </Button>
              )}
            </div>

            <Box className="kt-style-preview">
              <Box
                className="kt-style-preview__stage kt-m3-root"
                data-theme={previewBg}
                style={{
                  ...createM3CssVariables(previewColors),
                  colorScheme: previewBg,
                }}
              >
                <Box className="kt-style-preview__toolbar">
                  <SettingsSegmented
                    className="kt-style-preview__toggle"
                    value={previewBg}
                    label={i18n("settings_appearance_mode")}
                    onChange={setPreviewBgOverride}
                    items={[
                      { value: "light", label: i18n("preview_bg_light") },
                      { value: "dark", label: i18n("preview_bg_dark") },
                    ]}
                  />
                </Box>
                <p className="kt-style-stage__source">
                  {i18n("style_stage_source")}
                </p>
                <p className="kt-style-stage__translation">
                  <span className={stagePreviewClass}>
                    {i18n("style_stage_translation")}
                  </span>
                </p>
              </Box>
            </Box>

            {isBuiltin ? (
              activeDraft.styleCode ? (
                <SettingsAdvanced
                  key={selectedStyle.styleSlug}
                  label={i18n("advanced_css")}
                  open={false}
                >
                  <pre className="kt-prompt-readonly-block">
                    {activeDraft.styleCode}
                  </pre>
                </SettingsAdvanced>
              ) : null
            ) : (
              <>
                <TextField
                  inputRef={nameInputRef}
                  size="small"
                  label={i18n("style_name")}
                  name="styleName"
                  value={activeDraft.styleName || ""}
                  error={Boolean(nameError)}
                  helperText={nameError || undefined}
                  onChange={handleNameChange}
                  onBlur={handleNameBlur}
                />

                <VisualStyleBuilder
                  styleCode={activeDraft.styleCode || ""}
                  onPreviewCode={(nextCode) =>
                    applyDraftPatch({ styleCode: nextCode }, "preview")
                  }
                  onCommitCode={(nextCode) => {
                    setCssError("");
                    applyDraftPatch({ styleCode: nextCode }, "immediate");
                  }}
                  onDebouncedCode={(nextCode) => {
                    setCssError("");
                    applyDraftPatch({ styleCode: nextCode }, "debounced");
                  }}
                  onFlush={flushPendingSave}
                />

                <SettingsAdvanced
                  key={selectedStyle.styleSlug}
                  label={i18n("advanced_css")}
                  open={false}
                >
                  <CodeField
                    fullWidth
                    validateMode="css"
                    className="kt-resizable-text-field"
                    size="small"
                    label={i18n("style_code")}
                    name="styleCode"
                    value={activeDraft.styleCode || ""}
                    error={Boolean(cssError)}
                    helperText={cssError || undefined}
                    onChange={handleCodeChange}
                    onBlur={handleCodeBlur}
                    minRows={4}
                    maxRows={12}
                    inputProps={{
                      className: "kt-resizable-textarea",
                      style: { resize: "vertical" },
                    }}
                    sx={{
                      mt: 1,
                      "& .MuiInputBase-root": { overflow: "visible" },
                      '& textarea:not([aria-hidden="true"])': {
                        resize: "vertical",
                      },
                    }}
                  />
                </SettingsAdvanced>

                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={1}
                  useFlexGap
                  flexWrap="wrap"
                >
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ContentCopyIcon />}
                    onClick={handleDuplicateStyle}
                  >
                    {i18n("create_from_preset")}
                  </Button>
                  <Button
                    size="small"
                    variant="text"
                    color="error"
                    startIcon={<DeleteIcon />}
                    onClick={handleDeleteStyle}
                  >
                    {i18n("delete_style")}
                  </Button>
                </Stack>
              </>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
