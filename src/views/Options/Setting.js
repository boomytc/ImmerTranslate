import { useCallback, useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import Link from "@mui/material/Link";
import { useSetting } from "../../hooks/Setting";
import { useI18n } from "../../hooks/I18n";
import { useAlert } from "../../hooks/Alert";
import { useConfirm } from "../../hooks/Confirm";
import { isAutoTranslateClipboardSupported } from "../../libs/client";
import { browser } from "../../libs/browser";
import {
  CLIPBOARD_READ_PERMISSION,
  hasClipboardReadPermission,
  requestClipboardReadPermission,
} from "../../libs/clipboard";
import {
  OPT_LANGDETECTOR_ALL,
  DEFAULT_BLACKLIST,
  DEFAULT_CSPLIST,
  DEFAULT_ORILIST,
  OPT_POPUP_DEFAULT_VIEW_PAGE,
  OPT_POPUP_DEFAULT_VIEW_TEXT,
  OPT_POPUP_DEFAULT_VIEW_ALL,
  MSG_CONTEXT_MENUS,
  MSG_UPDATE_CSP,
  CURRENT_SETTINGS_VERSION,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  APP_LCNAME,
} from "../../config";
import { normalizeUiLang } from "../../config/i18n";
import { sendBgMsg } from "../../libs/msg";
import { tryClearCaches } from "../../libs/cache";
import { kissLog, LogLevel } from "../../libs/log";
import UploadButton from "./UploadButton";
import DownloadButton from "./DownloadButton";
import OverviewHero from "./OverviewHero";
import DomainChipInput from "./DomainChipInput";
import {
  SettingsAdvanced,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
  ShortcutKeys,
} from "./SettingsCard";

const UI_LANGUAGE_OPTIONS = [
  { value: "zh", label: "中文" },
  { value: "en", label: "English" },
];

export function openExtensionsShortcutsPage() {
  let url = "chrome://extensions/shortcuts";
  const ua = navigator.userAgent;
  if (ua.includes("Edg/")) {
    url = "edge://extensions/shortcuts";
  } else if (ua.includes("OPR/")) {
    url = "opera://extensions/shortcuts";
  } else if (ua.includes("Brave/")) {
    url = "brave://extensions/shortcuts";
  }

  if (browser?.tabs?.create) {
    browser.tabs.create({ url });
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/**
 * 展示扩展版快捷键的组件 (仅 Extension 模式)
 */
function ExtCommands() {
  const hasCommandsApi = Boolean(browser?.commands?.getAll);
  const [commands, setCommands] = useState([]);
  const [loading, setLoading] = useState(hasCommandsApi);
  const i18n = useI18n();

  useEffect(() => {
    if (!hasCommandsApi) return undefined;
    let active = true;
    browser.commands
      .getAll()
      .then((cmds) => {
        if (!active) return;
        if (cmds) {
          setCommands(cmds.filter((c) => c.description));
        }
      })
      .catch((err) => {
        kissLog("fetch commands", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasCommandsApi]);

  if (!hasCommandsApi) return null;
  if (!loading && commands.length === 0) return null;

  return (
    <SettingsSection
      title={i18n("options_shortcuts")}
      data-setting-id="shortcuts"
      aria-busy={loading ? "true" : undefined}
    >
      <SettingsCard>
        {loading
          ? [0, 1].map((idx) => (
              <li
                key={idx}
                className="kt-settings-row kt-settings-row--skeleton"
                aria-hidden="true"
              >
                <span className="kt-settings-skeleton__label" />
                <span className="kt-settings-skeleton__control" />
              </li>
            ))
          : commands.map((cmd) => {
              const actionLabel = `${i18n("edit")} ${cmd.description}`;
              const keys = cmd.shortcut ? cmd.shortcut.split("+") : [];
              return (
                <SettingsRow
                  key={cmd.name}
                  label={cmd.description}
                  onClick={openExtensionsShortcutsPage}
                  actionLabel={actionLabel}
                >
                  <ShortcutKeys keys={keys} />
                  <ChevronRightRoundedIcon
                    className="kt-settings-row__chevron"
                    aria-hidden="true"
                  />
                </SettingsRow>
              );
            })}
      </SettingsCard>
    </SettingsSection>
  );
}

function AutoTranslateClipboardSetting({ value, onChange }) {
  const i18n = useI18n();
  const alert = useAlert();
  const [hasPermission, setHasPermission] = useState(null);

  const refreshPermission = useCallback(async () => {
    setHasPermission(await hasClipboardReadPermission());
  }, []);

  useEffect(() => {
    refreshPermission();

    const handlePermissionChange = (permissions) => {
      if (permissions?.permissions?.includes(CLIPBOARD_READ_PERMISSION)) {
        refreshPermission();
      }
    };
    browser?.permissions?.onAdded?.addListener?.(handlePermissionChange);
    browser?.permissions?.onRemoved?.addListener?.(handlePermissionChange);

    return () => {
      browser?.permissions?.onAdded?.removeListener?.(handlePermissionChange);
      browser?.permissions?.onRemoved?.removeListener?.(handlePermissionChange);
    };
  }, [refreshPermission]);

  const enableAutoTranslate = async () => {
    const granted = await requestClipboardReadPermission();
    setHasPermission(granted);
    if (granted) {
      onChange(true);
      alert.success(i18n("clipboard_permission_granted"));
    } else {
      onChange(false);
      alert.warning(i18n("clipboard_permission_denied"));
    }
  };

  const handleToggle = async (checked) => {
    if (checked) {
      await enableAutoTranslate();
    } else {
      onChange(false);
    }
  };

  return (
    <SettingsRow
      label={i18n("auto_translate_clipboard")}
      tooltip={i18n("auto_translate_clipboard_helper")}
      description={
        value && hasPermission === false ? (
          <Link
            component="button"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              enableAutoTranslate();
            }}
          >
            {i18n("clipboard_permission_required")}
          </Link>
        ) : undefined
      }
    >
      <SettingsSwitch
        checked={Boolean(value)}
        label={i18n("auto_translate_clipboard")}
        onChange={handleToggle}
      />
    </SettingsRow>
  );
}

/**
 * 常规设置页 (General Settings)
 */
export default function Settings() {
  const i18n = useI18n();
  const { setting, updateSetting } = useSetting();
  const alert = useAlert();
  const confirm = useConfirm();

  const updateField = (name, value) => {
    switch (name) {
      case "contextMenuType":
        sendBgMsg(MSG_CONTEXT_MENUS, value);
        break;
      case "csplist":
        sendBgMsg(MSG_UPDATE_CSP, { csplist: value });
        break;
      case "orilist":
        sendBgMsg(MSG_UPDATE_CSP, { orilist: value });
        break;
      default:
    }
    updateSetting({
      [name]: value,
    });
  };

  const handleClearCache = async () => {
    if (await tryClearCaches()) {
      alert.success(i18n("clear_success"));
    } else {
      alert.error(i18n("clear_failed"));
    }
  };

  const handleImport = async (data) => {
    try {
      const imported = JSON.parse(data);
      if (
        !imported ||
        typeof imported !== "object" ||
        Array.isArray(imported)
      ) {
        alert.error(i18n("import_failed"));
        return;
      }
      const confirmed = await confirm({
        message: i18n("import_setting_confirm"),
        confirmText: i18n("import_settings"),
        cancelText: i18n("cancel"),
        tone: "danger",
      });
      if (!confirmed) return;
      await updateSetting({ ...imported, version: CURRENT_SETTINGS_VERSION });
      if (imported.contextMenuType !== undefined) {
        sendBgMsg(MSG_CONTEXT_MENUS, imported.contextMenuType);
      }
      const cspPayload = {};
      if (imported.csplist !== undefined) {
        cspPayload.csplist = imported.csplist;
      }
      if (imported.orilist !== undefined) {
        cspPayload.orilist = imported.orilist;
      }
      if (Object.keys(cspPayload).length > 0) {
        sendBgMsg(MSG_UPDATE_CSP, cspPayload);
      }
      alert.success(i18n("import_success"));
    } catch (err) {
      kissLog("import setting", err);
      alert.error(i18n("import_failed"));
    }
  };

  const {
    darkMode = "auto",
    uiLang: rawUiLang,
    clearCache = false,
    contextMenuType = 1,
    blacklist = DEFAULT_BLACKLIST.join(",\n"),
    csplist = DEFAULT_CSPLIST.join(",\n"),
    orilist = DEFAULT_ORILIST.join(",\n"),
    langDetector = "-",
    logLevel = 1,
    skipLangs = [],
    translateVariants = true,
    parseLatex = false,
    autoTranslateClipboard = false,
    popupDefaultView = OPT_POPUP_DEFAULT_VIEW_PAGE,
  } = setting;
  const uiLang = normalizeUiLang(rawUiLang);
  const normalizedPopupDefaultView = OPT_POPUP_DEFAULT_VIEW_ALL.includes(
    popupDefaultView
  )
    ? popupDefaultView
    : OPT_POPUP_DEFAULT_VIEW_PAGE;

  return (
    <Box>
      <OverviewHero />
      <Box>
        {/* 常规与界面 */}
        <SettingsSection title={i18n("general")} data-setting-id="general">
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
                value={darkMode || "auto"}
                label={i18n("settings_appearance_mode")}
                onChange={(value) => updateSetting({ darkMode: value })}
                items={[
                  { value: "light", label: i18n("settings_theme_light") },
                  { value: "dark", label: i18n("settings_theme_dark") },
                  { value: "auto", label: i18n("settings_theme_system") },
                ]}
              />
            </SettingsRow>
            <SettingsRow label={i18n("popup_default_view")}>
              <SettingsSegmented
                value={normalizedPopupDefaultView}
                label={i18n("popup_default_view")}
                onChange={(value) => updateField("popupDefaultView", value)}
                items={[
                  {
                    value: OPT_POPUP_DEFAULT_VIEW_PAGE,
                    label: i18n("popup_default_view_page"),
                  },
                  {
                    value: OPT_POPUP_DEFAULT_VIEW_TEXT,
                    label: i18n("popup_default_view_text"),
                  },
                ]}
              />
            </SettingsRow>
            {isAutoTranslateClipboardSupported && (
              <AutoTranslateClipboardSetting
                value={autoTranslateClipboard}
                onChange={(value) =>
                  updateSetting({ autoTranslateClipboard: value })
                }
              />
            )}
            <SettingsRow label={i18n("context_menus")}>
              <SettingsSelect
                value={contextMenuType}
                label={i18n("context_menus")}
                onChange={(value) => updateField("contextMenuType", value)}
                options={[
                  { value: 0, label: i18n("hide_context_menus") },
                  { value: 1, label: i18n("simple_context_menus") },
                  { value: 2, label: i18n("secondary_context_menus") },
                ]}
              />
            </SettingsRow>
            <SettingsRow label={i18n("detected_lang")}>
              <SettingsSelect
                value={langDetector}
                label={i18n("detected_lang")}
                onChange={(value) => updateField("langDetector", value)}
                options={[
                  { value: "-", label: i18n("disable") },
                  ...OPT_LANGDETECTOR_ALL.map((item) => ({
                    value: item,
                    label: item,
                  })),
                ]}
              />
            </SettingsRow>
            <SettingsRow
              label={i18n("translate_variants")}
              tooltip={i18n("translate_variants_helper")}
            >
              <SettingsSwitch
                checked={Boolean(translateVariants)}
                label={i18n("translate_variants")}
                onChange={(checked) =>
                  updateField("translateVariants", checked)
                }
              />
            </SettingsRow>
            <SettingsRow
              label={i18n("parse_latex")}
              tooltip={i18n("parse_latex_helper")}
            >
              <SettingsSwitch
                checked={Boolean(parseLatex)}
                label={i18n("parse_latex")}
                onChange={(checked) => updateField("parseLatex", checked)}
              />
            </SettingsRow>
            <SettingsRow
              label={i18n("skip_langs")}
              tooltip={i18n("skip_langs_helper")}
            >
              <SettingsSelect
                multiple
                value={skipLangs}
                label={i18n("skip_langs")}
                onChange={(value) => updateField("skipLangs", value)}
                options={OPT_LANGS_TO}
              />
            </SettingsRow>
          </SettingsCard>
        </SettingsSection>

        {/* 黑名单与缓存 */}
        <SettingsSection
          title={i18n("settings_group_blacklist_cache")}
          data-setting-id="blacklist"
        >
          <SettingsCard>
            <SettingsRow label={i18n("if_clear_cache")}>
              <SettingsSegmented
                value={Boolean(clearCache)}
                label={i18n("if_clear_cache")}
                onChange={(value) => updateField("clearCache", value)}
                items={[
                  { value: false, label: i18n("clear_cache_never") },
                  { value: true, label: i18n("clear_cache_restart") },
                ]}
              />
            </SettingsRow>
            <SettingsRow label={i18n("clear_cache_action_label")}>
              <Button
                size="small"
                variant="outlined"
                onClick={handleClearCache}
              >
                {i18n("clear_all_cache_now")}
              </Button>
            </SettingsRow>
            <SettingsRow
              stacked
              label={i18n("translate_blacklist")}
              tooltip={i18n("pattern_helper")}
            >
              <DomainChipInput
                ariaLabel={i18n("translate_blacklist")}
                value={blacklist}
                onChange={(nextValue) =>
                  updateSetting({ blacklist: nextValue })
                }
              />
            </SettingsRow>
          </SettingsCard>
          <SettingsAdvanced rows label={i18n("settings_detailed_controls")}>
            <SettingsRow
              stacked
              label={i18n("disabled_orilist")}
              tooltip={i18n("disabled_orilist_helper")}
            >
              <DomainChipInput
                ariaLabel={i18n("disabled_orilist")}
                value={orilist}
                onChange={(nextValue) => updateField("orilist", nextValue)}
              />
            </SettingsRow>
            <SettingsRow
              stacked
              label={i18n("disabled_csplist")}
              tooltip={i18n("disabled_csplist_helper")}
            >
              <DomainChipInput
                ariaLabel={i18n("disabled_csplist")}
                value={csplist}
                onChange={(nextValue) => updateField("csplist", nextValue)}
              />
            </SettingsRow>
            <SettingsRow label={i18n("log_level")}>
              <SettingsSelect
                value={logLevel}
                label={i18n("log_level")}
                onChange={(value) => updateField("logLevel", value)}
                options={Object.values(LogLevel).map(({ value, name }) => ({
                  value,
                  label: i18n(`log_level_${name.toLowerCase()}`, name),
                }))}
              />
            </SettingsRow>
          </SettingsAdvanced>
        </SettingsSection>

        {/* 备份与恢复 */}
        <SettingsSection
          title={i18n("backup_and_restore")}
          data-setting-id="backup"
        >
          <SettingsCard>
            <SettingsRow label={i18n("local_backup_file")}>
              <UploadButton
                variant="outlined"
                text={i18n("import_settings")}
                handleImport={handleImport}
              />
              <DownloadButton
                variant="outlined"
                handleData={() => JSON.stringify(setting, null, 2)}
                text={i18n("export_settings")}
                fileName={`${APP_LCNAME}-setting_${Date.now()}.json`}
              />
            </SettingsRow>
          </SettingsCard>
        </SettingsSection>

        <ExtCommands />
      </Box>
    </Box>
  );
}
