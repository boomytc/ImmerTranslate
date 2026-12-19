import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Slider from "@mui/material/Slider";
import Switch from "@mui/material/Switch";
import CodeField from "./CodeField";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import SaveIcon from "@mui/icons-material/Save";
import Box from "@mui/material/Box";
import { css } from "@emotion/css";
import { useI18n } from "../../hooks/I18n";
import { useAlert } from "../../hooks/Alert";
import { useConfirm } from "../../hooks/Confirm";
import {
  toPersistedCustomStyle,
  useAllTextStyles,
  useStyleList,
} from "../../hooks/CustomStyles";
import { normalizeUiLang } from "../../config/i18n";
import { OPT_STYLE_FUN } from "../../config/styles";
import { useSetting } from "../../hooks/Setting";
import { useSystemDarkPreference } from "../../hooks/SystemColorScheme";
import { kissLog } from "../../libs/log";
import {
  createM3CssVariables,
  resolveM3Colors,
  resolveM3ThemeMode,
} from "../../styles/m3";
import {
  colorToHex,
  hexToRgb,
  objectToCss,
  parseCssToObject,
  parseRgba,
} from "./subtitleStyleUtils";
import {
  SettingsAdvanced,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
} from "./SettingsCard";

const FUN_STYLE_SET = new Set(OPT_STYLE_FUN);

const UNDERLINE_OPTIONS = ["none", "solid", "dashed", "dotted", "wavy"];

function VisualStyleBuilder({ styleCode = "", onChangeCode }) {
  const i18n = useI18n();
  const cssObj = useMemo(() => parseCssToObject(styleCode), [styleCode]);

  const updateProps = (patch) => {
    const next = { ...cssObj };
    Object.entries(patch).forEach(([key, val]) => {
      if (val === "" || val === null || val === undefined) {
        delete next[key];
      } else {
        next[key] = val;
      }
    });
    onChangeCode(objectToCss(next));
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
  const opacityVal = Number.isFinite(parseFloat(cssObj["opacity"]))
    ? Math.min(1, Math.max(0.4, parseFloat(cssObj["opacity"])))
    : 1;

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
            onChange={(event) => updateProps({ color: event.target.value })}
          />
          <Button
            size="small"
            variant={textColor ? "text" : "outlined"}
            onClick={() => updateProps({ color: "" })}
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
              updateProps({
                "background-color": `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${nextAlpha})`,
                "border-radius": cssObj["border-radius"] || "4px",
              });
            }}
          />
          <Slider
            size="small"
            aria-label={i18n("opacity")}
            value={Math.round(bgRgba.a * 100)}
            min={0}
            max={40}
            step={2}
            onChange={(_e, val) => {
              const pct = Number(val);
              if (pct <= 0) {
                updateProps({ "background-color": "" });
              } else {
                updateProps({
                  "background-color": `rgba(${bgRgba.r}, ${bgRgba.g}, ${bgRgba.b}, ${(pct / 100).toFixed(2)})`,
                  "border-radius": cssObj["border-radius"] || "4px",
                });
              }
            }}
            sx={{ flex: 1, minWidth: 110, maxWidth: 180 }}
          />
          <output className="kt-subtitle-slider-row__value">
            {Math.round(bgRgba.a * 100)}%
          </output>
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
                updateProps({ "border-left": "", "padding-left": "" });
              } else {
                updateProps({
                  "border-left": `2px solid ${borderColor}`,
                  "padding-left": "8px",
                });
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
                updateProps({
                  "border-left": `2px solid ${event.target.value}`,
                  "padding-left": cssObj["padding-left"] || "8px",
                })
              }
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
                updateProps({
                  "text-decoration-line": "",
                  "text-decoration-style": "",
                  "text-underline-offset": "",
                });
              } else {
                updateProps({
                  "text-decoration-line": "underline",
                  "text-decoration-style": value,
                  "text-underline-offset": "3px",
                });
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
          <Slider
            size="small"
            aria-label={i18n("opacity")}
            value={opacityVal}
            min={0.4}
            max={1}
            step={0.05}
            onChange={(_e, val) => {
              const num = Number(val);
              updateProps({ opacity: num >= 1 ? "" : num.toFixed(2) });
            }}
            sx={{ flex: 1, minWidth: 110, maxWidth: 180 }}
          />
          <output className="kt-subtitle-slider-row__value">
            {Math.round(opacityVal * 100)}%
          </output>
        </div>
      </div>
    </div>
  );
}

const UI_LANGUAGE_OPTIONS = [
  { value: "zh", label: "中文" },
  { value: "en", label: "English" },
];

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
 * 单个译文 CSS 样式编辑表单区域
 */
function StyleEditor({
  selectedStyle,
  formData,
  onFieldChange,
  onDuplicate,
  deleteStyle,
  updateStyle,
}) {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(false);
  const isBuiltin = Boolean(selectedStyle?.isBuiltin);

  const isModified = useMemo(
    () =>
      !isBuiltin &&
      JSON.stringify(toPersistedCustomStyle(selectedStyle || {})) !==
        JSON.stringify(toPersistedCustomStyle(formData || {})),
    [formData, isBuiltin, selectedStyle]
  );

  const handleSave = async () => {
    if (saving || isBuiltin || !selectedStyle) return;
    setSaving(true);
    try {
      await updateStyle(
        selectedStyle.styleSlug,
        toPersistedCustomStyle(formData)
      );
      alert.success(i18n("save_success"));
    } catch (error) {
      kissLog("save custom style", error);
      alert.error(i18n("error_got_some_wrong"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isBuiltin || !selectedStyle) return;
    const displayName =
      selectedStyle.styleName || formData.styleName || selectedStyle.styleSlug;
    const isConfirmed = await confirm({
      message: i18n("delete_style_confirm").replace("{name}", displayName),
      confirmText: i18n("delete"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      deleteStyle(selectedStyle.styleSlug);
    }
  };

  const { styleName = "", styleCode = "" } = formData || {};

  return (
    <Stack spacing={2.5}>
      {isBuiltin && (
        <div className="kt-detail-header">
          <div className="kt-detail-header__copy">
            <h3 className="kt-detail-header__title">{styleName}</h3>
            <p className="kt-detail-header__meta">
              {i18n("style_builtin_readonly_note")}
            </p>
          </div>
          <Button
            size="small"
            variant="outlined"
            startIcon={<ContentCopyIcon />}
            onClick={() => onDuplicate?.({ styleName, styleCode })}
          >
            {i18n("duplicate_as_custom_style")}
          </Button>
        </div>
      )}
      <TextField
        className={isBuiltin ? "kt-readonly-field" : undefined}
        size="small"
        label={i18n("style_name")}
        name="styleName"
        value={styleName}
        onChange={onFieldChange}
        disabled={isBuiltin}
      />
      {!isBuiltin && (
        <VisualStyleBuilder
          styleCode={styleCode}
          onChangeCode={(nextCode) =>
            onFieldChange({ target: { name: "styleCode", value: nextCode } })
          }
        />
      )}
      <SettingsAdvanced
        key={selectedStyle?.styleSlug || "custom"}
        label={i18n("advanced_css")}
        open={isBuiltin}
      >
        <CodeField
          fullWidth
          validateMode={isBuiltin ? undefined : "css"}
          className={
            isBuiltin ? "kt-readonly-field" : "kt-resizable-text-field"
          }
          size="small"
          label={i18n("style_code")}
          name="styleCode"
          value={styleCode}
          onChange={onFieldChange}
          minRows={4}
          maxRows={12}
          disabled={isBuiltin}
          inputProps={{
            className: isBuiltin ? undefined : "kt-resizable-textarea",
            style: { resize: isBuiltin ? "none" : "vertical" },
          }}
          sx={{
            mt: 1,
            "& .MuiInputBase-root": {
              overflow: isBuiltin ? "hidden" : "visible",
            },
            '& textarea:not([aria-hidden="true"])': {
              resize: isBuiltin ? "none" : "vertical",
            },
          }}
        />
      </SettingsAdvanced>

      {!isBuiltin && (
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          useFlexGap
          flexWrap="wrap"
        >
          <Button
            size="small"
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSave}
            disabled={!isModified || saving}
          >
            {i18n("save")}
          </Button>
          <Button
            size="small"
            variant="text"
            color="error"
            startIcon={<DeleteIcon />}
            onClick={handleDelete}
          >
            {i18n("delete")}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

/**
 * 译文展现样式设置主页面组件 (StylesSetting)
 */
export default function StylesSetting() {
  const i18n = useI18n();
  const location = useLocation();
  const { setting, updateSetting } = useSetting();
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
  const [selectedSlug, setSelectedSlug] = useState(
    () => location.state?.selectStyleSlug || ""
  );
  useEffect(() => {
    if (location.state?.selectStyleSlug) {
      setSelectedSlug(location.state.selectStyleSlug);
    }
  }, [location.state?.selectStyleSlug]);
  const [previewBgOverride, setPreviewBgOverride] = useState(null);
  const previewBg = previewBgOverride || resolvedThemeMode;
  const [draftStyle, setDraftStyle] = useState(null);
  const pendingSelectNewRef = useRef(false);
  const prevCustomCountRef = useRef(customStyles.length);

  useEffect(() => {
    if (
      pendingSelectNewRef.current &&
      customStyles.length > prevCustomCountRef.current
    ) {
      const newest = customStyles[customStyles.length - 1];
      if (newest?.styleSlug) {
        setSelectedSlug(newest.styleSlug);
      }
      pendingSelectNewRef.current = false;
    }
    prevCustomCountRef.current = customStyles.length;
  }, [customStyles]);

  useEffect(() => {
    if (allTextStyles.length === 0) {
      setSelectedSlug("");
      return;
    }
    const exists = allTextStyles.some(
      (item) => item.styleSlug === selectedSlug
    );
    if (!exists) {
      const fallback = customStyles[0] || builtinStyles[0] || allTextStyles[0];
      if (fallback) setSelectedSlug(fallback.styleSlug);
    }
  }, [allTextStyles, builtinStyles, customStyles, selectedSlug]);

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
    setDraftStyle(selectedStyle ? { ...selectedStyle } : null);
  }, [selectedSnapshot, selectedStyle]);

  const activeDraft =
    draftStyle && draftStyle.styleSlug === selectedStyle?.styleSlug
      ? draftStyle
      : selectedStyle || {};

  const stagePreviewClass = useMemo(
    () =>
      activeDraft.styleCode
        ? css`
            ${activeDraft.styleCode}
          `
        : undefined,
    [activeDraft.styleCode]
  );

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setDraftStyle((prev) => ({
      ...(prev || selectedStyle || {}),
      [name]: value,
    }));
  };

  const handleAddStyle = (event) => {
    event.preventDefault();
    pendingSelectNewRef.current = true;
    addStyle();
  };

  const handleDuplicateStyle = (template) => {
    pendingSelectNewRef.current = true;
    addStyle(template);
  };

  const darkMode = setting.darkMode || "auto";
  const uiLang = normalizeUiLang(setting.uiLang);
  const previewColors = resolveM3Colors(previewBg);

  return (
    <Box>
      <SettingsSection title={i18n("settings_interface_theme")}>
        <SettingsCard>
          <SettingsRow label={i18n("ui_lang")}>
            <SettingsSegmented
              value={uiLang}
              label={i18n("ui_lang")}
              onChange={(value) => updateSetting({ uiLang: value })}
              items={UI_LANGUAGE_OPTIONS}
            />
          </SettingsRow>
          <SettingsRow label={i18n("settings_appearance_mode")}>
            <SettingsSegmented
              value={darkMode}
              label={i18n("settings_appearance_mode")}
              onChange={(value) => updateSetting({ darkMode: value })}
              items={[
                { value: "light", label: i18n("settings_theme_light") },
                { value: "dark", label: i18n("settings_theme_dark") },
                { value: "auto", label: i18n("settings_theme_system") },
              ]}
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={i18n("settings_translation_styles")}
        action={
          <Button
            size="small"
            id="add-style-button"
            variant="outlined"
            onClick={handleAddStyle}
            startIcon={<AddIcon />}
          >
            {i18n("add")}
          </Button>
        }
      >
        <Box className="kt-preview-stage kt-preview-stage--sticky">
          <Box className="kt-preview-stage__header">
            <h3 className="kt-preview-stage__title">
              {activeDraft.styleName || i18n("settings_style_library")}
            </h3>
            <SettingsSegmented
              className="kt-preview-stage__toggle"
              value={previewBg}
              label={i18n("settings_appearance_mode")}
              onChange={setPreviewBgOverride}
              items={[
                { value: "light", label: i18n("preview_bg_light") },
                { value: "dark", label: i18n("preview_bg_dark") },
              ]}
            />
          </Box>
          <Box
            className="kt-style-stage__canvas kt-m3-root"
            data-theme={previewBg}
            style={{
              ...createM3CssVariables(previewColors),
              colorScheme: previewBg,
            }}
          >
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

        <Box className="kt-style-workbench">
          <Box className="kt-master-rail">
            <List
              disablePadding
              className="kt-master-rail__list"
              aria-label={i18n("settings_style_library")}
            >
              <li className="kt-master-rail__group">{i18n("custom_styles")}</li>
              {customStyles.length > 0 ? (
                customStyles.map((item) => (
                  <StyleRailItem
                    key={item.styleSlug}
                    styleItem={
                      item.styleSlug === activeDraft.styleSlug
                        ? activeDraft
                        : item
                    }
                    selected={item.styleSlug === selectedStyle?.styleSlug}
                    onSelect={() => setSelectedSlug(item.styleSlug)}
                  />
                ))
              ) : (
                <li className="kt-master-rail__empty">
                  {i18n("custom_styles_empty")}
                </li>
              )}

              <li className="kt-master-rail__group">
                {i18n("style_group_recommended")}
              </li>
              {recommendedBuiltins.map((item) => (
                <StyleRailItem
                  key={item.styleSlug}
                  styleItem={item}
                  selected={item.styleSlug === selectedStyle?.styleSlug}
                  onSelect={() => setSelectedSlug(item.styleSlug)}
                />
              ))}

              {funBuiltins.length > 0 && (
                <>
                  <li className="kt-master-rail__group">
                    {i18n("style_group_fun")}
                  </li>
                  {funBuiltins.map((item) => (
                    <StyleRailItem
                      key={item.styleSlug}
                      styleItem={item}
                      selected={item.styleSlug === selectedStyle?.styleSlug}
                      onSelect={() => setSelectedSlug(item.styleSlug)}
                    />
                  ))}
                </>
              )}
            </List>
          </Box>

          <Box className="kt-master-detail-pane">
            {selectedStyle && (
              <StyleEditor
                selectedStyle={selectedStyle}
                formData={activeDraft}
                onFieldChange={handleFieldChange}
                onDuplicate={handleDuplicateStyle}
                deleteStyle={deleteStyle}
                updateStyle={updateStyle}
              />
            )}
          </Box>
        </Box>
      </SettingsSection>
    </Box>
  );
}
