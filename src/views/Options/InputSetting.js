import Box from "@mui/material/Box";
import { useI18n } from "../../hooks/I18n";
import {
  OPT_LANGS_FROM_REVERSED as OPT_LANGS_FROM,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  OPT_INPUT_TRANS_SIGNS,
  OPT_INPUT_DOT_DISABLE,
  OPT_INPUT_DOT_ALWAYS,
  isInputDotShown,
  DEFAULT_INPUT_RULE,
} from "../../config";
import ShortcutInput from "./ShortcutInput";
import { useInputRule } from "../../hooks/InputRule";
import { useMouseHoverSetting } from "../../hooks/MouseHover";
import { useCallback, useMemo } from "react";
import { useApiList } from "../../hooks/Api";
import { limitNumber } from "../../libs/utils";
import { buildSafeApiOptions } from "./optionHelpers";
import ExpandInFlow from "../../components/ExpandInFlow";
import DomainChipInput from "./DomainChipInput";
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

const MIN_TRIGGER_TIME = 10;
const MAX_TRIGGER_TIME = 1000;

function normalizeTriggerTime(value) {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_INPUT_RULE.triggerTime;
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return DEFAULT_INPUT_RULE.triggerTime;
  }

  return limitNumber(numericValue, MIN_TRIGGER_TIME, MAX_TRIGGER_TIME);
}

/**
 * 网页输入框快捷输入翻译设置页面 (InputSetting)
 */
export default function InputSetting() {
  const i18n = useI18n();
  const { inputRule, updateInputRule } = useInputRule();
  const { mouseHoverSetting } = useMouseHoverSetting();
  const { enabledApis } = useApiList();

  const handleShortcutInput = useCallback(
    (val) => {
      updateInputRule({ triggerShortcut: val });
    },
    [updateInputRule]
  );

  const conflictKeys = useMemo(
    () => [
      {
        label: i18n("paragraph_translate"),
        keys: mouseHoverSetting?.mouseHoverKey || [],
      },
      {
        label: `${i18n("paragraph_translate")} 2`,
        keys: mouseHoverSetting?.mouseHoverKey2 || [],
      },
    ],
    [i18n, mouseHoverSetting?.mouseHoverKey, mouseHoverSetting?.mouseHoverKey2]
  );

  const {
    transOpen,
    apiSlug,
    fromLang,
    toLang,
    triggerShortcut,
    triggerCount,
    triggerTime,
    transSign,
    showDot,
    blacklist = "",
  } = inputRule;
  const normalizedTriggerTime = normalizeTriggerTime(triggerTime);

  const { options: safeApiOptions, safeValue: safeApiSlug } = useMemo(
    () => buildSafeApiOptions(enabledApis, apiSlug, i18n),
    [enabledApis, apiSlug, i18n]
  );
  const safeTransSign =
    transSign === "" || OPT_INPUT_TRANS_SIGNS.includes(transSign)
      ? transSign
      : "";
  const safeFromLang = OPT_LANGS_FROM.some(([lang]) => lang === fromLang)
    ? fromLang
    : OPT_LANGS_FROM[0]?.[0] || "auto";
  const safeToLang = OPT_LANGS_TO.some(([lang]) => lang === toLang)
    ? toLang
    : OPT_LANGS_TO[0]?.[0] || "en";

  return (
    <Box data-setting-id="input">
      <SettingsSection>
        <SettingsCard>
          <SettingsRow label={i18n("use_input_box_translation")}>
            <SettingsSwitch
              checked={transOpen}
              label={i18n("use_input_box_translation")}
              onChange={(checked) => updateInputRule({ transOpen: checked })}
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <ExpandInFlow open={Boolean(transOpen)}>
        <Box>
          <SettingsSection className="kt-settings-section--continued">
            <SettingsCard>
              <SettingsRow label={i18n("trigger_trans_shortcut")}>
                <ShortcutInput
                  compact
                  value={triggerShortcut}
                  conflictKeys={conflictKeys}
                  onChange={handleShortcutInput}
                  label={i18n("trigger_trans_shortcut")}
                />
              </SettingsRow>
              <SettingsRow label={i18n("shortcut_press_count")}>
                <SettingsSegmented
                  className="kt-settings-segmented--numeric"
                  value={Number(triggerCount)}
                  label={i18n("shortcut_press_count")}
                  onChange={(value) => updateInputRule({ triggerCount: value })}
                  items={[1, 2, 3, 4, 5].map((value) => ({
                    value,
                    label: `${value}×`,
                  }))}
                />
              </SettingsRow>
              <SettingsRow
                label={i18n("input_trans_start_sign")}
                tooltip={i18n("input_trans_start_sign_help")}
              >
                <SettingsSelect
                  value={safeTransSign}
                  label={i18n("input_trans_start_sign")}
                  onChange={(value) => updateInputRule({ transSign: value })}
                  options={[
                    { value: "", label: i18n("none") },
                    ...OPT_INPUT_TRANS_SIGNS.map((value) => ({
                      value,
                      label: value,
                    })),
                  ]}
                />
              </SettingsRow>
              <SettingsRow label={i18n("to_lang")}>
                <SettingsSelect
                  value={safeToLang}
                  label={i18n("to_lang")}
                  onChange={(value) => updateInputRule({ toLang: value })}
                  options={OPT_LANGS_TO}
                />
              </SettingsRow>
              <SettingsRow label={i18n("translate_service")}>
                <SettingsSelect
                  value={safeApiSlug}
                  label={i18n("translate_service")}
                  onChange={(value) => updateInputRule({ apiSlug: value })}
                  options={safeApiOptions}
                />
              </SettingsRow>
              <SettingsRow label={i18n("show_translation_dot")}>
                <SettingsSwitch
                  checked={isInputDotShown(showDot)}
                  label={i18n("show_translation_dot")}
                  onChange={(checked) =>
                    updateInputRule({
                      showDot: checked
                        ? OPT_INPUT_DOT_ALWAYS
                        : OPT_INPUT_DOT_DISABLE,
                    })
                  }
                />
              </SettingsRow>
            </SettingsCard>
          </SettingsSection>

          <SettingsAdvanced rows label={i18n("settings_detailed_controls")}>
            <SettingsRow label={i18n("from_lang")}>
              <SettingsSelect
                value={safeFromLang}
                label={i18n("from_lang")}
                onChange={(value) => updateInputRule({ fromLang: value })}
                options={OPT_LANGS_FROM}
              />
            </SettingsRow>
            <SettingsRow label={i18n("combo_timeout")}>
              <SettingsRange
                value={normalizedTriggerTime}
                min={MIN_TRIGGER_TIME}
                max={MAX_TRIGGER_TIME}
                step={1}
                unit=" ms"
                label={i18n("combo_timeout")}
                onChange={(value) => updateInputRule({ triggerTime: value })}
              />
            </SettingsRow>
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
                    updateInputRule({ blacklist: nextValue })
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
