import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import CodeField, { isValidCssText } from "./CodeField";
import { useI18n } from "../../hooks/I18n";
import {
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  DEFAULT_SUBTITLE_PROMPT_SLUG,
  PROMPT_MODE_FOLLOW_API,
  PROMPT_MODE_GLOBAL,
  getPromptDisplayName,
  getSubtitlePromptOptions,
} from "../../config";
import { useSubtitle } from "../../hooks/Subtitle";
import { useApiList } from "../../hooks/Api";
import { buildSafeApiOptions } from "./optionHelpers";
import { usePromptList } from "../../hooks/Prompt";
import ValidationInput from "../../hooks/ValidationInput";
import ExpandInFlow from "../../components/ExpandInFlow";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  SettingsAdvanced,
  SettingsCard,
  SettingsDisclosure,
  SettingsRange,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from "./SettingsCard";
import {
  colorToHex,
  getFontSizeSliderConfig,
  hexToRgb,
  objectToCss,
  parseBackgroundColorInput,
  parseColorToRgba,
  parseCssToObject,
  parseFontSize,
  parsePadding,
  rgbToHex,
} from "./subtitleStyleUtils";

const YOUTUBE_CAPTION_CONTAINER_WIDTH = 640;
const CSS_TAB_KEYS = new Set(["translation", "origin", "window"]);

/**
 * 颜色拾取器与可编辑 Hex 文本输入组合控件（原文、译文与背景色统一使用）
 */
function SubtitleColorField({
  label,
  swatchValue,
  textValue,
  onSwatchChange,
  onTextChange,
  onBlur,
  placeholder = "#ffffff",
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        width: "100%",
        minWidth: 0,
      }}
    >
      <input
        type="color"
        className="kt-color-swatch"
        aria-label={label}
        value={swatchValue}
        onChange={(e) => onSwatchChange(e.target.value)}
        onBlur={onBlur}
      />
      <TextField
        size="small"
        hiddenLabel
        value={textValue}
        onChange={(e) => onTextChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        inputProps={{
          "aria-label": label,
          spellCheck: false,
          autoCapitalize: "off",
          autoCorrect: "off",
        }}
        InputProps={{
          sx: { fontFamily: "var(--kt-font-mono)" },
        }}
        sx={{ flex: 1, minWidth: 0 }}
      />
    </Box>
  );
}

/**
 * 视频双语字幕实时预览画布组件
 */
function SubtitleStylePreview({
  windowStyle,
  originStyle,
  translationStyle,
  displayOrder,
  isBilingual = true,
}) {
  const i18n = useI18n();
  const [stageBg, setStageBg] = useState("dark");
  const windowRef = useRef(null);
  const originRef = useRef(null);
  const transRef = useRef(null);

  useLayoutEffect(() => {
    if (windowRef.current) {
      windowRef.current.style.cssText = windowStyle || "";
      windowRef.current.style.textAlign = "center";
    }
    if (originRef.current) {
      originRef.current.style.cssText = originStyle || "";
      originRef.current.style.margin = "0";
    }
    if (transRef.current) {
      transRef.current.style.cssText = translationStyle || "";
      transRef.current.style.margin = "0";
    }
  }, [displayOrder, isBilingual, originStyle, translationStyle, windowStyle]);

  const originPreview = (
    <p ref={originRef}>{i18n("subtitle_preview_source")}</p>
  );
  const translationPreview = (
    <p ref={transRef}>{i18n("subtitle_preview_translation")}</p>
  );

  return (
    <Box className="kt-preview-stage">
      <Box className="kt-preview-stage__header">
        <h3 className="kt-preview-stage__title">
          {i18n("subtitle_style_preview")}
        </h3>
        <SettingsSegmented
          className="kt-preview-stage__toggle"
          value={stageBg}
          label={i18n("subtitle_preview_stage_bg")}
          onChange={setStageBg}
          items={[
            { value: "dark", label: i18n("preview_bg_dark") },
            { value: "light", label: i18n("preview_bg_light") },
          ]}
        />
      </Box>
      <Box
        className={`kt-subtitle-stage__canvas ${
          stageBg === "dark"
            ? "kt-subtitle-stage__canvas--dark"
            : "kt-subtitle-stage__canvas--light"
        }`}
      >
        <Box
          sx={{
            containerType: "inline-size",
            width: YOUTUBE_CAPTION_CONTAINER_WIDTH,
            maxWidth: "100%",
            overflow: "hidden",
            textAlign: "center",
          }}
        >
          <div ref={windowRef}>
            {isBilingual ? (
              displayOrder === "translation-first" ? (
                <>
                  {translationPreview}
                  {originPreview}
                </>
              ) : (
                <>
                  {originPreview}
                  {translationPreview}
                </>
              )
            ) : (
              translationPreview
            )}
          </div>
        </Box>
      </Box>
    </Box>
  );
}

/**
 * 视频双语字幕翻译设置页面组件 (SubtitleSetting)
 */
export default function SubtitleSetting() {
  const i18n = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const { subtitleSetting, updateSubtitle } = useSubtitle();
  const { enabledApis, aiEnabledApis } = useApiList();
  const { prompts } = usePromptList();
  const subtitlePromptOptions = useMemo(
    () => getSubtitlePromptOptions(prompts),
    [prompts]
  );

  const {
    enabled,
    apiSlug,
    segSlug,
    forceSubtitleRetranslate = false,
    chunkLength,
    longSentenceThreshold = 120,
    preTrans = 90,
    throttleTrans = 30,
    toLang,
    autoTranslate = true,
    isBilingual,
    displayOrder = "original-first",
    aiContextSlug = "-",
    segPromptMode = PROMPT_MODE_FOLLOW_API,
    segPromptSlug,
    windowStyle,
    originStyle,
    translationStyle,
    showLoadNotification = true,
    hideSubtitleButton = false,
  } = subtitleSetting;

  const selectedSegPromptSlug = segPromptSlug || DEFAULT_SUBTITLE_PROMPT_SLUG;
  const hasSelectedSegPrompt = subtitlePromptOptions.some(
    (prompt) => prompt.slug === selectedSegPromptSlug
  );
  const segPromptValue =
    segPromptMode === PROMPT_MODE_GLOBAL && hasSelectedSegPrompt
      ? selectedSegPromptSlug
      : PROMPT_MODE_FOLLOW_API;

  const { options: safeApiOptions, safeValue: safeApiSlug } = useMemo(
    () => buildSafeApiOptions(enabledApis, apiSlug, i18n),
    [enabledApis, apiSlug, i18n]
  );

  const aiApiOptions = useMemo(() => {
    const { options } = buildSafeApiOptions(aiEnabledApis, "", i18n);
    return [{ value: "-", label: i18n("disable") }, ...options];
  }, [aiEnabledApis, i18n]);

  const segPromptSelectOptions = useMemo(
    () => [
      { value: PROMPT_MODE_FOLLOW_API, label: i18n("follow_api_prompt") },
      ...subtitlePromptOptions.map((prompt) => ({
        value: prompt.slug,
        label: getPromptDisplayName(prompt, i18n),
      })),
    ],
    [subtitlePromptOptions, i18n]
  );

  const hasSegOption =
    segSlug === "-" || aiEnabledApis.some((api) => api.apiSlug === segSlug);
  const safeSegSlug = hasSegOption ? segSlug : "-";

  const hasContextOption =
    aiContextSlug === "-" ||
    aiEnabledApis.some((api) => api.apiSlug === aiContextSlug);
  const safeAiContextSlug = hasContextOption ? aiContextSlug : "-";

  const safeToLang = OPT_LANGS_TO.some(([lang]) => lang === toLang)
    ? toLang
    : OPT_LANGS_TO[0]?.[0] || "zh-CN";

  const [localOriginStyle, setLocalOriginStyle] = useState(originStyle);
  const [localTransStyle, setLocalTransStyle] = useState(translationStyle);
  const [localWindowStyle, setLocalWindowStyle] = useState(windowStyle);
  const localStyleRef = useRef({
    originStyle: localOriginStyle,
    translationStyle: localTransStyle,
    windowStyle: localWindowStyle,
  });
  localStyleRef.current = {
    originStyle: localOriginStyle,
    translationStyle: localTransStyle,
    windowStyle: localWindowStyle,
  };
  const editingCssFieldRef = useRef("");
  const debounceTimers = useRef({});
  const rafIds = useRef({ origin: 0, trans: 0, window: 0 });

  const [bgHexDraft, setBgHexDraft] = useState(null);
  const rawCssTab = searchParams.get("cssTab") || "";
  const activeCssTab = CSS_TAB_KEYS.has(rawCssTab) ? rawCssTab : "translation";

  useEffect(() => {
    if (
      editingCssFieldRef.current === "originStyle" ||
      debounceTimers.current.originStyle ||
      !isValidCssText(localStyleRef.current.originStyle)
    ) {
      return;
    }
    setLocalOriginStyle(originStyle);
  }, [originStyle]);
  useEffect(() => {
    if (
      editingCssFieldRef.current === "translationStyle" ||
      debounceTimers.current.translationStyle ||
      !isValidCssText(localStyleRef.current.translationStyle)
    ) {
      return;
    }
    setLocalTransStyle(translationStyle);
  }, [translationStyle]);
  useEffect(() => {
    if (
      editingCssFieldRef.current === "windowStyle" ||
      debounceTimers.current.windowStyle ||
      !isValidCssText(localStyleRef.current.windowStyle)
    ) {
      return;
    }
    setLocalWindowStyle(windowStyle);
  }, [windowStyle]);

  const originCssRef = useRef(parseCssToObject(localOriginStyle));
  const transCssRef = useRef(parseCssToObject(localTransStyle));
  const windowCssRef = useRef(parseCssToObject(localWindowStyle));

  useEffect(() => {
    originCssRef.current = parseCssToObject(localOriginStyle);
  }, [localOriginStyle]);
  useEffect(() => {
    transCssRef.current = parseCssToObject(localTransStyle);
  }, [localTransStyle]);
  useEffect(() => {
    windowCssRef.current = parseCssToObject(localWindowStyle);
  }, [localWindowStyle]);

  const flushDebounce = useCallback((name) => {
    const pending = debounceTimers.current[name];
    if (pending) {
      clearTimeout(pending.timer);
      pending.flush();
    }
  }, []);

  useEffect(() => {
    return () => {
      Object.values(debounceTimers.current).forEach((pending) => {
        clearTimeout(pending.timer);
        pending.flush();
      });
      debounceTimers.current = {};
      Object.values(rafIds.current).forEach(
        (id) => id && cancelAnimationFrame(id)
      );
      rafIds.current = { origin: 0, trans: 0, window: 0 };
    };
  }, []);

  const debouncedUpdate = useCallback(
    (name, value) => {
      const pending = debounceTimers.current[name];
      if (pending) {
        clearTimeout(pending.timer);
      }
      const flush = () => {
        delete debounceTimers.current[name];
        updateSubtitle({ [name]: value });
      };
      debounceTimers.current[name] = {
        flush,
        timer: setTimeout(flush, 200),
      };
    },
    [updateSubtitle]
  );

  const scheduleStyleUpdate = useCallback(
    (name, setter, cssString, immediate = false) => {
      const rafKey = {
        originStyle: "origin",
        translationStyle: "trans",
        windowStyle: "window",
      }[name];
      if (rafIds.current[rafKey]) {
        cancelAnimationFrame(rafIds.current[rafKey]);
        rafIds.current[rafKey] = 0;
      }
      if (immediate) {
        setter(cssString);
        return;
      }
      rafIds.current[rafKey] = requestAnimationFrame(() => {
        rafIds.current[rafKey] = 0;
        setter(cssString);
      });
    },
    []
  );

  const commitStyleDirect = useCallback(
    (name, cssString) => {
      const pending = debounceTimers.current[name];
      if (pending) {
        clearTimeout(pending.timer);
        delete debounceTimers.current[name];
      }
      const map = {
        originStyle: [setLocalOriginStyle, originCssRef],
        translationStyle: [setLocalTransStyle, transCssRef],
        windowStyle: [setLocalWindowStyle, windowCssRef],
      };
      const entry = map[name];
      if (entry) {
        const [setter, cssRef] = entry;
        cssRef.current = parseCssToObject(cssString);
        scheduleStyleUpdate(name, setter, cssString, true);
      }
      updateSubtitle({ [name]: cssString });
    },
    [scheduleStyleUpdate, updateSubtitle]
  );

  const handleCssCodeChange = (e) => {
    e.preventDefault();
    const { name, value } = e.target;
    const styleEntries = {
      originStyle: [setLocalOriginStyle, originCssRef],
      translationStyle: [setLocalTransStyle, transCssRef],
      windowStyle: [setLocalWindowStyle, windowCssRef],
    };
    const entry = styleEntries[name];
    if (entry) {
      const [setter, cssRef] = entry;
      cssRef.current = parseCssToObject(value);
      scheduleStyleUpdate(name, setter, value, true);
    }
    if (!isValidCssText(value)) {
      const pending = debounceTimers.current[name];
      if (pending) {
        clearTimeout(pending.timer);
        delete debounceTimers.current[name];
      }
      return;
    }
    debouncedUpdate(name, value);
  };

  const handleCssCodeFocus = (e) => {
    editingCssFieldRef.current = e.target.name || "";
  };

  const handleCssCodeBlur = (e) => {
    const { name, value } = e.target;
    if (editingCssFieldRef.current === name) {
      editingCssFieldRef.current = "";
    }
    if (!isValidCssText(value)) {
      const pending = debounceTimers.current[name];
      if (pending) {
        clearTimeout(pending.timer);
        delete debounceTimers.current[name];
      }
      return;
    }
    if (debounceTimers.current[name]) {
      flushDebounce(name);
      return;
    }
    const persistedMap = {
      originStyle,
      translationStyle,
      windowStyle,
    };
    if (value !== persistedMap[name]) {
      commitStyleDirect(name, value);
    }
  };

  const handleFieldChange = (e) => {
    e.preventDefault();
    const { name, value } = e.target;
    updateSubtitle({ [name]: value });
  };

  const handleSegPromptChange = (value) => {
    if (value === PROMPT_MODE_FOLLOW_API) {
      updateSubtitle({ segPromptMode: PROMPT_MODE_FOLLOW_API });
      return;
    }
    updateSubtitle({
      segPromptMode: PROMPT_MODE_GLOBAL,
      segPromptSlug: value,
    });
  };

  const applyCssProperty = useCallback(
    (name, cssRef, setter, key, value, { mode = "debounced" } = {}) => {
      const nextObj = { ...cssRef.current };
      if (value === undefined || value === null || value === "") {
        delete nextObj[key];
      } else {
        nextObj[key] = value;
      }
      cssRef.current = nextObj;
      const css = objectToCss(nextObj);

      if (mode === "preview") {
        scheduleStyleUpdate(name, setter, css, false);
        return;
      }
      if (mode === "commit") {
        commitStyleDirect(name, css);
        return;
      }
      scheduleStyleUpdate(name, setter, css, mode === "debounced-immediate");
      debouncedUpdate(name, css);
    },
    [commitStyleDirect, debouncedUpdate, scheduleStyleUpdate]
  );

  const updateOriginCss = useCallback(
    (key, value, options) =>
      applyCssProperty(
        "originStyle",
        originCssRef,
        setLocalOriginStyle,
        key,
        value,
        options
      ),
    [applyCssProperty]
  );

  const updateTranslationCss = useCallback(
    (key, value, options) =>
      applyCssProperty(
        "translationStyle",
        transCssRef,
        setLocalTransStyle,
        key,
        value,
        options
      ),
    [applyCssProperty]
  );

  const updateWindowCss = useCallback(
    (key, value, options) =>
      applyCssProperty(
        "windowStyle",
        windowCssRef,
        setLocalWindowStyle,
        key,
        value,
        options
      ),
    [applyCssProperty]
  );

  const originCssObj = useMemo(
    () => parseCssToObject(localOriginStyle),
    [localOriginStyle]
  );
  const transCssObj = useMemo(
    () => parseCssToObject(localTransStyle),
    [localTransStyle]
  );
  const windowCssObj = useMemo(
    () => parseCssToObject(localWindowStyle),
    [localWindowStyle]
  );

  const originFontSize = useMemo(
    () => parseFontSize(originCssObj["font-size"] || ""),
    [originCssObj]
  );
  const transFontSize = useMemo(
    () => parseFontSize(transCssObj["font-size"] || ""),
    [transCssObj]
  );
  const originFontSlider = useMemo(
    () => getFontSizeSliderConfig(originFontSize),
    [originFontSize]
  );
  const transFontSlider = useMemo(
    () => getFontSizeSliderConfig(transFontSize),
    [transFontSize]
  );

  const windowPadding = useMemo(
    () => parsePadding(windowCssObj["padding"] || "0.5em 1em"),
    [windowCssObj]
  );
  const windowBgRgba = useMemo(
    () =>
      parseColorToRgba(windowCssObj["background-color"], {
        r: 0,
        g: 0,
        b: 0,
        a: 0.5,
      }),
    [windowCssObj]
  );
  const windowBgHex = rgbToHex(windowBgRgba.r, windowBgRgba.g, windowBgRgba.b);
  const windowOpacityPercent = Math.round(windowBgRgba.a * 100);
  const windowLineHeight = useMemo(() => {
    const parsed = parseFloat(windowCssObj["line-height"]);
    return Number.isFinite(parsed)
      ? Math.min(2.5, Math.max(1, Number(parsed.toFixed(2))))
      : 1.35;
  }, [windowCssObj]);
  const windowHasTextShadow = Boolean(
    windowCssObj["text-shadow"] && windowCssObj["text-shadow"] !== "none"
  );

  const segDiffWarning =
    forceSubtitleRetranslate &&
    safeSegSlug !== "-" &&
    safeSegSlug !== safeApiSlug;

  const handleBgSwatchChange = (hex) => {
    setBgHexDraft(null);
    const rgb = hexToRgb(hex);
    updateWindowCss(
      "background-color",
      `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${windowBgRgba.a})`
    );
  };

  const handleBgHexTextChange = (raw) => {
    setBgHexDraft(raw);
    const parsed = parseBackgroundColorInput(raw, windowBgRgba.a);
    if (parsed) {
      updateWindowCss("background-color", parsed.cssValue, {
        mode: "debounced-immediate",
      });
    }
  };

  const handleBgHexBlur = () => {
    if (bgHexDraft !== null) {
      const parsed = parseBackgroundColorInput(bgHexDraft, windowBgRgba.a);
      setBgHexDraft(null);
      if (parsed) {
        updateWindowCss("background-color", parsed.cssValue, {
          mode: "commit",
        });
        return;
      }
    }
    flushDebounce("windowStyle");
  };

  const renderTextStyleRows = (
    groupLabel,
    sliderConfig,
    cssObj,
    updateCss,
    styleKey
  ) => (
    <SettingsCard>
      <SettingsRow label={i18n("font_size")}>
        {sliderConfig ? (
          <SettingsRange
            value={sliderConfig.value}
            min={sliderConfig.min}
            max={sliderConfig.max}
            step={sliderConfig.step}
            unit={sliderConfig.unit}
            label={`${groupLabel} ${i18n("font_size")}`}
            onInput={(val) =>
              updateCss("font-size", sliderConfig.toCss(val), {
                mode: "preview",
              })
            }
            onChange={(val) =>
              updateCss("font-size", sliderConfig.toCss(val), {
                mode: "commit",
              })
            }
          />
        ) : (
          <Box
            component="span"
            sx={{
              color: "var(--kt-onv)",
              fontSize: "var(--kt-text-sm)",
            }}
          >
            {i18n("subtitle_font_size_custom")}
          </Box>
        )}
      </SettingsRow>
      <SettingsRow label={i18n("font_color")}>
        <SubtitleColorField
          label={`${groupLabel} ${i18n("font_color")}`}
          swatchValue={colorToHex(cssObj["color"])}
          textValue={cssObj["color"] || ""}
          onSwatchChange={(hex) => updateCss("color", hex)}
          onTextChange={(val) =>
            updateCss("color", val, { mode: "debounced-immediate" })
          }
          onBlur={() => flushDebounce(styleKey)}
        />
      </SettingsRow>
    </SettingsCard>
  );

  const activeCssField = useMemo(() => {
    const fields = {
      translation: {
        name: "translationStyle",
        label: i18n("subtitle_css_tab_translation"),
        value: localTransStyle,
      },
      origin: {
        name: "originStyle",
        label: i18n("subtitle_css_tab_origin"),
        value: localOriginStyle,
      },
      window: {
        name: "windowStyle",
        label: i18n("subtitle_css_tab_container"),
        value: localWindowStyle,
      },
    };
    return fields[activeCssTab] || fields.translation;
  }, [activeCssTab, i18n, localOriginStyle, localTransStyle, localWindowStyle]);

  const handleCssTabChange = useCallback(
    (nextTab) => {
      if (!CSS_TAB_KEYS.has(nextTab) || nextTab === activeCssTab) return;
      flushDebounce(activeCssField.name);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextTab === "translation") {
            next.delete("cssTab");
          } else {
            next.set("cssTab", nextTab);
          }
          return next;
        },
        { replace: true }
      );
    },
    [activeCssField.name, activeCssTab, flushDebounce, setSearchParams]
  );

  return (
    <Box data-setting-id="subtitle">
      <SettingsDisclosure label={i18n("usage_guide")} defaultOpen={false}>
        <ul>
          <li>{i18n("subtitle_helper_1")}</li>
          <li>{i18n("subtitle_helper_2")}</li>
          <li>{i18n("subtitle_helper_3")}</li>
        </ul>
      </SettingsDisclosure>

      <Box className="kt-subtitle-workbench">
        <Box className="kt-subtitle-workbench__preview">
          <SettingsCard className="kt-subtitle-workbench__quick">
            <SettingsRow label={i18n("toggle_subtitle_translate")}>
              <SettingsSwitch
                checked={Boolean(enabled)}
                label={i18n("toggle_subtitle_translate")}
                onChange={(checked) => updateSubtitle({ enabled: checked })}
              />
            </SettingsRow>
          </SettingsCard>

          <ExpandInFlow open={Boolean(enabled)}>
            <Stack spacing={2}>
              <SubtitleStylePreview
                windowStyle={localWindowStyle}
                originStyle={localOriginStyle}
                translationStyle={localTransStyle}
                displayOrder={displayOrder}
                isBilingual={isBilingual}
              />

              <SettingsCard className="kt-subtitle-workbench__quick">
                <SettingsRow label={i18n("is_bilingual_view")}>
                  <SettingsSwitch
                    checked={Boolean(isBilingual)}
                    label={i18n("is_bilingual_view")}
                    onChange={(checked) =>
                      updateSubtitle({ isBilingual: checked })
                    }
                  />
                </SettingsRow>
                {isBilingual && (
                  <SettingsRow stacked label={i18n("trans_order")}>
                    <SettingsSegmented
                      value={displayOrder}
                      label={i18n("trans_order")}
                      onChange={(value) =>
                        updateSubtitle({ displayOrder: value })
                      }
                      items={[
                        {
                          value: "original-first",
                          label: i18n("original_first"),
                        },
                        {
                          value: "translation-first",
                          label: i18n("translation_first"),
                        },
                      ]}
                    />
                  </SettingsRow>
                )}
              </SettingsCard>
            </Stack>
          </ExpandInFlow>
        </Box>

        <Box sx={{ minWidth: 0 }}>
          <ExpandInFlow open={Boolean(enabled)}>
            <Box className="kt-subtitle-workbench__controls">
              <SettingsSection title={i18n("subtitle_general_section")}>
                <SettingsCard>
                  <SettingsRow label={i18n("settings_subtitle_auto_start")}>
                    <SettingsSwitch
                      checked={Boolean(autoTranslate)}
                      label={i18n("settings_subtitle_auto_start")}
                      onChange={(checked) =>
                        updateSubtitle({ autoTranslate: checked })
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("to_lang")}>
                    <SettingsSelect
                      value={safeToLang}
                      label={i18n("to_lang")}
                      onChange={(value) => updateSubtitle({ toLang: value })}
                      options={OPT_LANGS_TO}
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("translate_service")}>
                    <SettingsSelect
                      value={safeApiSlug}
                      label={i18n("translate_service")}
                      onChange={(value) => updateSubtitle({ apiSlug: value })}
                      options={safeApiOptions}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label={i18n("ai_segmentation")}
                    tooltip={i18n("subtitle_helper_3")}
                    description={
                      segDiffWarning ? (
                        <span className="kt-inline-status kt-inline-status--err">
                          {i18n("seg_trans_diff_warning")}
                        </span>
                      ) : undefined
                    }
                  >
                    <SettingsSelect
                      value={safeSegSlug}
                      label={i18n("ai_segmentation")}
                      onChange={(value) => updateSubtitle({ segSlug: value })}
                      options={aiApiOptions}
                    />
                  </SettingsRow>
                </SettingsCard>

                <SettingsAdvanced
                  rows
                  label={i18n("settings_detailed_controls")}
                >
                  <SettingsRow label={i18n("force_subtitle_retranslate")}>
                    <SettingsSwitch
                      checked={Boolean(forceSubtitleRetranslate)}
                      label={i18n("force_subtitle_retranslate")}
                      onChange={(checked) =>
                        updateSubtitle({ forceSubtitleRetranslate: checked })
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("subtitle_loading_notification")}>
                    <SettingsSwitch
                      checked={Boolean(showLoadNotification)}
                      label={i18n("subtitle_loading_notification")}
                      onChange={(checked) =>
                        updateSubtitle({ showLoadNotification: checked })
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("hide_subtitle_button")}>
                    <SettingsSwitch
                      checked={Boolean(hideSubtitleButton)}
                      label={i18n("hide_subtitle_button")}
                      onChange={(checked) =>
                        updateSubtitle({ hideSubtitleButton: checked })
                      }
                    />
                  </SettingsRow>
                  {safeSegSlug !== "-" && (
                    <SettingsRow label={i18n("seg_prompt_mode")}>
                      <SettingsSelect
                        value={segPromptValue}
                        label={i18n("seg_prompt_mode")}
                        onChange={handleSegPromptChange}
                        options={segPromptSelectOptions}
                      />
                    </SettingsRow>
                  )}
                  <SettingsRow label={i18n("ai_enhanced_context")}>
                    <SettingsSelect
                      value={safeAiContextSlug}
                      label={i18n("ai_enhanced_context")}
                      onChange={(value) =>
                        updateSubtitle({ aiContextSlug: value })
                      }
                      options={aiApiOptions}
                    />
                  </SettingsRow>
                  <Box
                    component="li"
                    className="kt-settings-advanced__grid-item"
                    sx={{ px: "18px" }}
                  >
                    <div className="kt-form-grid">
                      {safeSegSlug !== "-" && (
                        <ValidationInput
                          fullWidth
                          size="small"
                          label={i18n("ai_chunk_length")}
                          type="number"
                          name="chunkLength"
                          value={chunkLength}
                          onChange={handleFieldChange}
                          min={200}
                          max={20000}
                        />
                      )}
                      <ValidationInput
                        fullWidth
                        size="small"
                        label={i18n("long_sentence_threshold")}
                        type="number"
                        name="longSentenceThreshold"
                        value={longSentenceThreshold}
                        onChange={handleFieldChange}
                        min={20}
                        max={500}
                      />
                      <ValidationInput
                        fullWidth
                        size="small"
                        label={i18n("pre_trans_seconds")}
                        type="number"
                        name="preTrans"
                        value={preTrans}
                        onChange={handleFieldChange}
                        min={10}
                        max={36000}
                        endAdornment="s"
                      />
                      <ValidationInput
                        fullWidth
                        size="small"
                        label={i18n("throttle_trans_interval")}
                        type="number"
                        name="throttleTrans"
                        value={throttleTrans}
                        onChange={handleFieldChange}
                        min={1}
                        max={3600}
                        endAdornment="s"
                      />
                    </div>
                  </Box>
                </SettingsAdvanced>
              </SettingsSection>

              <SettingsSection title={i18n("translation_styles")}>
                {renderTextStyleRows(
                  i18n("translation_styles"),
                  transFontSlider,
                  transCssObj,
                  updateTranslationCss,
                  "translationStyle"
                )}
              </SettingsSection>

              {isBilingual && (
                <SettingsSection title={i18n("origin_styles")}>
                  {renderTextStyleRows(
                    i18n("origin_styles"),
                    originFontSlider,
                    originCssObj,
                    updateOriginCss,
                    "originStyle"
                  )}
                </SettingsSection>
              )}

              <SettingsSection title={i18n("background_styles")}>
                <SettingsCard>
                  <SettingsRow label={i18n("background_color")}>
                    <SubtitleColorField
                      label={i18n("background_color")}
                      swatchValue={windowBgHex}
                      textValue={bgHexDraft ?? windowBgHex}
                      onSwatchChange={handleBgSwatchChange}
                      onTextChange={handleBgHexTextChange}
                      onBlur={handleBgHexBlur}
                      placeholder="#101318"
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("opacity")}>
                    <SettingsRange
                      value={windowOpacityPercent}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      label={i18n("opacity")}
                      onInput={(pct) =>
                        updateWindowCss(
                          "background-color",
                          `rgba(${windowBgRgba.r}, ${windowBgRgba.g}, ${windowBgRgba.b}, ${Number((pct / 100).toFixed(2))})`,
                          { mode: "preview" }
                        )
                      }
                      onChange={(pct) =>
                        updateWindowCss(
                          "background-color",
                          `rgba(${windowBgRgba.r}, ${windowBgRgba.g}, ${windowBgRgba.b}, ${Number((pct / 100).toFixed(2))})`,
                          { mode: "commit" }
                        )
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("subtitle_padding_vertical")}>
                    <SettingsRange
                      value={windowPadding.vertical}
                      min={0}
                      max={windowPadding.verticalMax}
                      step={windowPadding.step}
                      unit={windowPadding.unit}
                      label={i18n("subtitle_padding_vertical")}
                      onInput={(val) =>
                        updateWindowCss(
                          "padding",
                          `${val}${windowPadding.unit} ${windowPadding.horizontal}${windowPadding.unit}`,
                          { mode: "preview" }
                        )
                      }
                      onChange={(val) =>
                        updateWindowCss(
                          "padding",
                          `${val}${windowPadding.unit} ${windowPadding.horizontal}${windowPadding.unit}`,
                          { mode: "commit" }
                        )
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("subtitle_padding_horizontal")}>
                    <SettingsRange
                      value={windowPadding.horizontal}
                      min={0}
                      max={windowPadding.horizontalMax}
                      step={windowPadding.step}
                      unit={windowPadding.unit}
                      label={i18n("subtitle_padding_horizontal")}
                      onInput={(val) =>
                        updateWindowCss(
                          "padding",
                          `${windowPadding.vertical}${windowPadding.unit} ${val}${windowPadding.unit}`,
                          { mode: "preview" }
                        )
                      }
                      onChange={(val) =>
                        updateWindowCss(
                          "padding",
                          `${windowPadding.vertical}${windowPadding.unit} ${val}${windowPadding.unit}`,
                          { mode: "commit" }
                        )
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("line_height")}>
                    <SettingsRange
                      value={windowLineHeight}
                      min={1}
                      max={2.5}
                      step={0.05}
                      unit=""
                      label={i18n("line_height")}
                      onInput={(val) =>
                        updateWindowCss("line-height", String(val), {
                          mode: "preview",
                        })
                      }
                      onChange={(val) =>
                        updateWindowCss("line-height", String(val), {
                          mode: "commit",
                        })
                      }
                    />
                  </SettingsRow>
                  <SettingsRow label={i18n("text_shadow")}>
                    <SettingsSwitch
                      checked={windowHasTextShadow}
                      label={i18n("text_shadow")}
                      onChange={(checked) =>
                        updateWindowCss(
                          "text-shadow",
                          checked ? "0 1px 2px rgba(0, 0, 0, 0.65)" : "",
                          { mode: "commit" }
                        )
                      }
                    />
                  </SettingsRow>
                </SettingsCard>

                <SettingsAdvanced label={i18n("advanced_css")}>
                  <Stack spacing={1.5} sx={{ pt: 0.5 }}>
                    <SettingsSegmented
                      value={activeCssTab}
                      label={i18n("advanced_css")}
                      onChange={handleCssTabChange}
                      items={[
                        {
                          value: "translation",
                          label: i18n("subtitle_css_tab_translation"),
                        },
                        {
                          value: "origin",
                          label: i18n("subtitle_css_tab_origin"),
                        },
                        {
                          value: "window",
                          label: i18n("subtitle_css_tab_container"),
                        },
                      ]}
                    />
                    <CodeField
                      key={activeCssField.name}
                      size="small"
                      hiddenLabel
                      validateMode="css"
                      name={activeCssField.name}
                      value={activeCssField.value}
                      onChange={handleCssCodeChange}
                      onFocus={handleCssCodeFocus}
                      onBlur={handleCssCodeBlur}
                      inputProps={{ "aria-label": activeCssField.label }}
                      minRows={6}
                      maxRows={14}
                      fullWidth
                    />
                  </Stack>
                </SettingsAdvanced>
              </SettingsSection>
            </Box>
          </ExpandInFlow>
        </Box>
      </Box>
    </Box>
  );
}
