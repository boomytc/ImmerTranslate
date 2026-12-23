import Box from "@mui/material/Box";
import { useCallback, useMemo, useRef } from "react";
import { useI18n } from "../../hooks/I18n";
import ShortcutInput from "./ShortcutInput";
import CodeField, { isValidCssText } from "./CodeField";
import { useMouseHoverSetting } from "../../hooks/MouseHover";
import { useInputRule } from "../../hooks/InputRule";
import { useApiList } from "../../hooks/Api";
import { buildSafeApiOptions, useBlurDraft } from "./optionHelpers";
import { limitNumber } from "../../libs/utils";
import ExpandInFlow from "../../components/ExpandInFlow";
import DomainChipInput from "./DomainChipInput";
import {
  DEFAULT_MOUSEHOVER_KEY,
  DEFAULT_MOUSE_HOVER_BUBBLE_STYLE,
  DEFAULT_MOUSE_HOVER_HOLD_DELAY,
  GLOBAL_KEY,
  OPT_MOUSE_HOVER_DISPLAY_BILINGUAL,
  OPT_MOUSE_HOVER_DISPLAY_BUBBLE,
  OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK,
  OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE,
  OPT_MOUSE_HOVER_TRANS_AREA,
  OPT_MOUSE_HOVER_TRANS_PARAGRAPH,
  OPT_MOUSE_HOVER_TRANS_REGION,
} from "../../config";
import {
  SettingsAdvanced,
  SettingsCard,
  SettingsRange,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from "./SettingsCard";

const MIN_HOLD_DELAY = 50;
const MAX_HOLD_DELAY = 3000;
const TRANS_MODES = [
  OPT_MOUSE_HOVER_TRANS_PARAGRAPH,
  OPT_MOUSE_HOVER_TRANS_REGION,
  OPT_MOUSE_HOVER_TRANS_AREA,
];
const TRANS_DISPLAYS = [
  OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK,
  OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE,
];

function normalizeHoldDelay(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_MOUSE_HOVER_HOLD_DELAY;
  }
  return limitNumber(num, MIN_HOLD_DELAY, MAX_HOLD_DELAY);
}

function ScopeDiagram({ mode }) {
  return (
    <svg
      className="kt-visual-radio-card__svg"
      viewBox="0 0 120 44"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="112"
        height="36"
        rx="4"
        stroke="currentColor"
        strokeOpacity="0.25"
        fill={mode === OPT_MOUSE_HOVER_TRANS_AREA ? "currentColor" : "none"}
        fillOpacity={mode === OPT_MOUSE_HOVER_TRANS_AREA ? "0.1" : "0"}
      />
      <rect
        x="10"
        y="9"
        width="100"
        height="26"
        rx="3"
        fill={mode === OPT_MOUSE_HOVER_TRANS_REGION ? "currentColor" : "none"}
        fillOpacity={mode === OPT_MOUSE_HOVER_TRANS_REGION ? "0.14" : "0"}
        stroke={mode === OPT_MOUSE_HOVER_TRANS_REGION ? "currentColor" : "none"}
        strokeOpacity="0.45"
      />
      <rect
        x="16"
        y="13"
        width="88"
        height="7"
        rx="2"
        fill="currentColor"
        fillOpacity={mode === OPT_MOUSE_HOVER_TRANS_PARAGRAPH ? "0.75" : "0.28"}
      />
      <rect
        x="16"
        y="24"
        width="64"
        height="7"
        rx="2"
        fill="currentColor"
        fillOpacity={mode === OPT_MOUSE_HOVER_TRANS_PARAGRAPH ? "0.18" : "0.35"}
      />
    </svg>
  );
}

function DisplayDiagram({ mode }) {
  const isInline = mode === OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE;
  return (
    <svg
      className="kt-visual-radio-card__svg"
      viewBox="0 0 120 44"
      fill="none"
      aria-hidden="true"
    >
      {isInline ? (
        <>
          <rect
            x="10"
            y="14"
            width="46"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.28"
          />
          <rect
            x="60"
            y="14"
            width="50"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.82"
          />
          <rect
            x="10"
            y="26"
            width="38"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.28"
          />
          <rect
            x="52"
            y="26"
            width="42"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.82"
          />
        </>
      ) : (
        <>
          <rect
            x="10"
            y="10"
            width="86"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.28"
          />
          <rect
            x="10"
            y="21"
            width="96"
            height="7"
            rx="2"
            fill="currentColor"
            fillOpacity="0.82"
          />
          <rect
            x="10"
            y="32"
            width="52"
            height="5"
            rx="2"
            fill="currentColor"
            fillOpacity="0.55"
          />
        </>
      )}
    </svg>
  );
}

/**
 * 段落悬停翻译设置面板。
 */
export default function MouseHoverSetting() {
  const i18n = useI18n();
  const { mouseHoverSetting, updateMouseHoverSetting } = useMouseHoverSetting();
  const { inputRule } = useInputRule();
  const { enabledApis } = useApiList();
  const scopeRadioRefs = useRef([]);
  const displayRadioRefs = useRef([]);

  const handleRadioKeyDown = useCallback(
    (event, currentIndex, options, refs, onSelect) => {
      const lastIndex = options.length - 1;
      let targetIndex;

      switch (event.key) {
        case "ArrowRight":
        case "ArrowDown":
          targetIndex = currentIndex === lastIndex ? 0 : currentIndex + 1;
          break;
        case "ArrowLeft":
        case "ArrowUp":
          targetIndex = currentIndex === 0 ? lastIndex : currentIndex - 1;
          break;
        case "Home":
          targetIndex = 0;
          break;
        case "End":
          targetIndex = lastIndex;
          break;
        default:
          return;
      }

      event.preventDefault();
      refs.current[targetIndex]?.focus();
      onSelect(options[targetIndex].value);
    },
    []
  );

  const handleShortcutInput = useCallback(
    (val) => {
      updateMouseHoverSetting({ mouseHoverKey: val });
    },
    [updateMouseHoverSetting]
  );

  const handleAltShortcutInput = useCallback(
    (val) => {
      updateMouseHoverSetting({ mouseHoverKey2: val });
    },
    [updateMouseHoverSetting]
  );

  const handleHoldKeyChange = useCallback(
    (checked) => {
      updateMouseHoverSetting({ mouseHoverKeyHold: checked });
    },
    [updateMouseHoverSetting]
  );

  const handleAltHoldKeyChange = useCallback(
    (checked) => {
      updateMouseHoverSetting({ mouseHoverKey2Hold: checked });
    },
    [updateMouseHoverSetting]
  );

  const handleHoldDelayChange = useCallback(
    (value) => {
      updateMouseHoverSetting({
        mouseHoverHoldDelay: normalizeHoldDelay(value),
      });
    },
    [updateMouseHoverSetting]
  );

  const handlePreventClickChange = useCallback(
    (checked) => {
      updateMouseHoverSetting({ mouseHoverPreventClick: checked });
    },
    [updateMouseHoverSetting]
  );

  const {
    useMouseHover = true,
    mouseHoverKey = DEFAULT_MOUSEHOVER_KEY,
    mouseHoverKey2 = [],
    mouseHoverKeyHold = false,
    mouseHoverKey2Hold = false,
    mouseHoverHoldDelay = DEFAULT_MOUSE_HOVER_HOLD_DELAY,
    mouseHoverTransMode = OPT_MOUSE_HOVER_TRANS_AREA,
    mouseHoverTransDisplay = OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK,
    mouseHoverPreventClick = false,
    blacklist = "",
    displayMode = OPT_MOUSE_HOVER_DISPLAY_BILINGUAL,
    apiSlug = GLOBAL_KEY,
    bubbleStyle = DEFAULT_MOUSE_HOVER_BUBBLE_STYLE,
  } = mouseHoverSetting;

  const {
    value: bubbleStyleValue,
    setDraft: setBubbleStyleDraft,
    commit: commitBubbleStyle,
  } = useBlurDraft(bubbleStyle, (value) => {
    if (!isValidCssText(value)) return;
    updateMouseHoverSetting({ bubbleStyle: value });
  });

  const { options: apiOptions, safeValue: selectedApiSlug } = useMemo(() => {
    const base = buildSafeApiOptions(
      enabledApis,
      apiSlug === GLOBAL_KEY ? "" : apiSlug,
      i18n
    );
    return {
      options: [
        {
          value: GLOBAL_KEY,
          label: i18n("mousehover_follow_page_rule"),
        },
        ...base.options,
      ],
      safeValue: base.safeValue || GLOBAL_KEY,
    };
  }, [apiSlug, enabledApis, i18n]);
  const selectedTransMode = TRANS_MODES.includes(mouseHoverTransMode)
    ? mouseHoverTransMode
    : OPT_MOUSE_HOVER_TRANS_AREA;
  const selectedTransDisplay = TRANS_DISPLAYS.includes(mouseHoverTransDisplay)
    ? mouseHoverTransDisplay
    : OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK;
  const normalizedHoldDelay = normalizeHoldDelay(mouseHoverHoldDelay);

  const primaryConflicts = useMemo(
    () => [
      {
        label: `${i18n("trigger_trans_shortcut")} 2`,
        keys: mouseHoverKey2,
      },
      {
        label: i18n("input_translate"),
        keys: inputRule?.triggerShortcut || [],
      },
    ],
    [i18n, inputRule?.triggerShortcut, mouseHoverKey2]
  );

  const secondaryConflicts = useMemo(
    () => [
      {
        label: i18n("trigger_trans_shortcut"),
        keys: mouseHoverKey,
      },
      {
        label: i18n("input_translate"),
        keys: inputRule?.triggerShortcut || [],
      },
    ],
    [i18n, inputRule?.triggerShortcut, mouseHoverKey]
  );

  const scopeOptions = [
    {
      value: OPT_MOUSE_HOVER_TRANS_PARAGRAPH,
      label: i18n("mousehover_hold_scope_paragraph"),
    },
    {
      value: OPT_MOUSE_HOVER_TRANS_REGION,
      label: i18n("mousehover_hold_scope_region"),
    },
    {
      value: OPT_MOUSE_HOVER_TRANS_AREA,
      label: i18n("mousehover_hold_scope_area"),
    },
  ];

  const displayOptions = [
    {
      value: OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK,
      label: i18n("mousehover_hold_display_block"),
    },
    {
      value: OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE,
      label: i18n("mousehover_hold_display_inline"),
    },
  ];

  return (
    <Box data-setting-id="hover">
      <SettingsSection title={i18n("mouse_controls")}>
        <SettingsCard>
          <SettingsRow label={i18n("use_mousehover_translation")}>
            <SettingsSwitch
              checked={useMouseHover}
              label={i18n("use_mousehover_translation")}
              onChange={(checked) =>
                updateMouseHoverSetting({ useMouseHover: checked })
              }
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <ExpandInFlow open={Boolean(useMouseHover)}>
        <Box>
          <SettingsSection className="kt-settings-section--continued">
            <SettingsCard>
              <SettingsRow
                label={i18n("trigger_trans_shortcut")}
                tooltip={i18n("mousehover_key_help")}
              >
                <ShortcutInput
                  compact
                  value={mouseHoverKey}
                  conflictKeys={primaryConflicts}
                  onChange={handleShortcutInput}
                  label={i18n("trigger_trans_shortcut")}
                />
              </SettingsRow>
              <SettingsRow
                label={i18n("mousehover_hold_key")}
                tooltip={i18n("mousehover_hold_key_helper")}
              >
                <SettingsSwitch
                  checked={mouseHoverKeyHold}
                  label={i18n("mousehover_hold_key")}
                  onChange={handleHoldKeyChange}
                />
              </SettingsRow>
              <SettingsRow label={i18n("mousehover_display_mode")}>
                <SettingsSegmented
                  value={displayMode}
                  label={i18n("mousehover_display_mode")}
                  onChange={(value) =>
                    updateMouseHoverSetting({ displayMode: value })
                  }
                  items={[
                    {
                      value: OPT_MOUSE_HOVER_DISPLAY_BILINGUAL,
                      label: i18n("mousehover_display_bilingual"),
                    },
                    {
                      value: OPT_MOUSE_HOVER_DISPLAY_BUBBLE,
                      label: i18n("mousehover_display_bubble"),
                    },
                  ]}
                />
              </SettingsRow>
              {displayMode === OPT_MOUSE_HOVER_DISPLAY_BUBBLE && (
                <SettingsRow
                  label={i18n("translate_service")}
                  tooltip={i18n("mousehover_bubble_api_helper")}
                >
                  <SettingsSelect
                    value={selectedApiSlug}
                    label={i18n("translate_service")}
                    onChange={(value) =>
                      updateMouseHoverSetting({ apiSlug: value })
                    }
                    options={apiOptions}
                  />
                </SettingsRow>
              )}
            </SettingsCard>
          </SettingsSection>

          <ExpandInFlow open={Boolean(mouseHoverKeyHold || mouseHoverKey2Hold)}>
            <SettingsSection className="kt-settings-section--continued">
              <SettingsCard>
                <SettingsRow label={i18n("mousehover_hold_delay")}>
                  <SettingsRange
                    value={normalizedHoldDelay}
                    min={MIN_HOLD_DELAY}
                    max={MAX_HOLD_DELAY}
                    step={50}
                    unit=" ms"
                    label={i18n("mousehover_hold_delay")}
                    onChange={handleHoldDelayChange}
                  />
                </SettingsRow>
                <SettingsRow stacked label={i18n("mousehover_hold_scope")}>
                  <div
                    className="kt-visual-radio-grid"
                    role="radiogroup"
                    aria-label={i18n("mousehover_hold_scope")}
                  >
                    {scopeOptions.map((item, index) => {
                      const selected = selectedTransMode === item.value;
                      return (
                        <button
                          key={item.value}
                          ref={(node) => {
                            scopeRadioRefs.current[index] = node;
                          }}
                          type="button"
                          role="radio"
                          tabIndex={selected ? 0 : -1}
                          className="kt-visual-radio-card"
                          aria-checked={selected}
                          onClick={() =>
                            updateMouseHoverSetting({
                              mouseHoverTransMode: item.value,
                            })
                          }
                          onKeyDown={(event) =>
                            handleRadioKeyDown(
                              event,
                              index,
                              scopeOptions,
                              scopeRadioRefs,
                              (value) =>
                                updateMouseHoverSetting({
                                  mouseHoverTransMode: value,
                                })
                            )
                          }
                        >
                          <ScopeDiagram mode={item.value} />
                          <span className="kt-visual-radio-card__label">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SettingsRow>
                <SettingsRow stacked label={i18n("mousehover_hold_display")}>
                  <div
                    className="kt-visual-radio-grid kt-visual-radio-grid--2"
                    role="radiogroup"
                    aria-label={i18n("mousehover_hold_display")}
                  >
                    {displayOptions.map((item, index) => {
                      const selected = selectedTransDisplay === item.value;
                      return (
                        <button
                          key={item.value}
                          ref={(node) => {
                            displayRadioRefs.current[index] = node;
                          }}
                          type="button"
                          role="radio"
                          tabIndex={selected ? 0 : -1}
                          className="kt-visual-radio-card"
                          aria-checked={selected}
                          onClick={() =>
                            updateMouseHoverSetting({
                              mouseHoverTransDisplay: item.value,
                            })
                          }
                          onKeyDown={(event) =>
                            handleRadioKeyDown(
                              event,
                              index,
                              displayOptions,
                              displayRadioRefs,
                              (value) =>
                                updateMouseHoverSetting({
                                  mouseHoverTransDisplay: value,
                                })
                            )
                          }
                        >
                          <DisplayDiagram mode={item.value} />
                          <span className="kt-visual-radio-card__label">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SettingsRow>
                <SettingsRow label={i18n("mousehover_hold_prevent_click")}>
                  <SettingsSwitch
                    checked={mouseHoverPreventClick}
                    label={i18n("mousehover_hold_prevent_click")}
                    onChange={handlePreventClickChange}
                  />
                </SettingsRow>
              </SettingsCard>
            </SettingsSection>
          </ExpandInFlow>

          <SettingsAdvanced rows label={i18n("settings_detailed_controls")}>
            <SettingsRow label={`${i18n("trigger_trans_shortcut")} 2`}>
              <ShortcutInput
                compact
                value={mouseHoverKey2}
                conflictKeys={secondaryConflicts}
                onChange={handleAltShortcutInput}
                label={`${i18n("trigger_trans_shortcut")} 2`}
              />
            </SettingsRow>
            <SettingsRow label={`${i18n("mousehover_hold_key")} 2`}>
              <SettingsSwitch
                checked={mouseHoverKey2Hold}
                label={`${i18n("mousehover_hold_key")} 2`}
                onChange={handleAltHoldKeyChange}
              />
            </SettingsRow>
            {displayMode === OPT_MOUSE_HOVER_DISPLAY_BUBBLE && (
              <SettingsRow
                stacked
                label={i18n("mousehover_bubble_style")}
                tooltip={i18n("mousehover_bubble_style_helper")}
              >
                <CodeField
                  fullWidth
                  hiddenLabel
                  size="small"
                  name="bubbleStyle"
                  validateMode="css"
                  value={bubbleStyleValue}
                  inputProps={{ "aria-label": i18n("mousehover_bubble_style") }}
                  onChange={(e) => setBubbleStyleDraft(e.target.value)}
                  onBlur={(e) => {
                    if (!isValidCssText(e.target.value)) return;
                    commitBubbleStyle(e.target.value);
                  }}
                  maxRows={12}
                />
              </SettingsRow>
            )}
          </SettingsAdvanced>

          <SettingsSection>
            <SettingsCard>
              <SettingsRow
                stacked
                label={i18n("blacklist")}
                tooltip={i18n("pattern_helper")}
              >
                <DomainChipInput
                  ariaLabel={i18n("blacklist")}
                  value={blacklist}
                  onChange={(nextValue) =>
                    updateMouseHoverSetting({ blacklist: nextValue })
                  }
                />
              </SettingsRow>
            </SettingsCard>
          </SettingsSection>
        </Box>
      </ExpandInFlow>
    </Box>
  );
}
