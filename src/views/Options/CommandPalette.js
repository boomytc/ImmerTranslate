import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Dialog from "@mui/material/Dialog";
import ApiRoundedIcon from "@mui/icons-material/ApiRounded";
import CleaningServicesRoundedIcon from "@mui/icons-material/CleaningServicesRounded";
import CloudSyncRoundedIcon from "@mui/icons-material/CloudSyncRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExploreRoundedIcon from "@mui/icons-material/ExploreRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import PaletteRoundedIcon from "@mui/icons-material/PaletteRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SegmentRoundedIcon from "@mui/icons-material/SegmentRounded";
import SelectAllRoundedIcon from "@mui/icons-material/SelectAllRounded";
import SettingsBrightnessRoundedIcon from "@mui/icons-material/SettingsBrightnessRounded";
import SmartButtonRoundedIcon from "@mui/icons-material/SmartButtonRounded";
import SubtitlesRoundedIcon from "@mui/icons-material/SubtitlesRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import { useI18n } from "../../hooks/I18n";
import { useSetting } from "../../hooks/Setting";
import { useRules } from "../../hooks/Rules";
import { useAllTextStyles } from "../../hooks/CustomStyles";
import { usePromptList } from "../../hooks/Prompt";
import { useAlert } from "../../hooks/Alert";
import { getApiDisplayName } from "../../hooks/Api";
import {
  GLOBAL_KEY,
  getPromptDisplayName,
  normalizePrompt,
} from "../../config";
import { tryClearCaches } from "../../libs/cache";

const INITIAL_GROUP_LIMIT = 4;
const UNTRUNCATED_GROUP_IDS = new Set(["pages", "actions", "settings"]);

/**
 * 设置中心全局命令面板（Cmd/Ctrl + K）。
 */
export default function CommandPalette({ open, onClose }) {
  const i18n = useI18n();
  const navigate = useNavigate();
  const alert = useAlert();
  const { setting, updateSetting } = useSetting();
  const { list: rules = [] } = useRules();
  const { allTextStyles = [] } = useAllTextStyles();
  const { prompts = [] } = usePromptList();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedGroups, setExpandedGroups] = useState({});
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setActiveIndex(0);
    setExpandedGroups({});
    const frameId = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frameId);
  }, [open]);

  const groups = useMemo(() => {
    const pages = [
      {
        id: "page-general",
        label: i18n("options_general"),
        keywords: "general overview language theme 常规 通用 概览 语言 外观",
        Icon: TuneRoundedIcon,
        action: () => navigate("/"),
      },
      {
        id: "page-fab",
        label: i18n("options_fab"),
        keywords: "fab float button 悬浮按钮 悬浮球 大小 不透明度 半隐藏",
        Icon: SmartButtonRoundedIcon,
        action: () => navigate("/fab"),
      },
      {
        id: "page-styles",
        label: i18n("text_style"),
        keywords: "appearance style css 译文样式 外观 样式",
        Icon: PaletteRoundedIcon,
        action: () => navigate("/styles"),
      },
      {
        id: "page-apis",
        label: i18n("options_translation_services"),
        keywords: "api service key model 翻译服务 服务 密钥 模型",
        Icon: ApiRoundedIcon,
        action: () => navigate("/apis"),
      },
      {
        id: "page-rules",
        label: i18n("options_site_rules"),
        keywords: "rules web site 网站规则 规则 网页翻译",
        Icon: LanguageRoundedIcon,
        action: () => navigate("/rules"),
      },
      {
        id: "page-prompts",
        label: i18n("prompt_management"),
        keywords: "prompt template 提示词 模板",
        Icon: DescriptionRoundedIcon,
        action: () => navigate("/prompts"),
      },
      {
        id: "page-tranbox",
        label: i18n("options_selection_panel"),
        keywords: "selection tranbox panel dict 划词面板 划词 词典",
        Icon: SelectAllRoundedIcon,
        action: () => navigate("/tranbox"),
      },
      {
        id: "page-input",
        label: i18n("input_translate"),
        keywords: "input typing dot 输入框 连击",
        Icon: KeyboardRoundedIcon,
        action: () => navigate("/input"),
      },
      {
        id: "page-hover",
        label: i18n("paragraph_translate"),
        keywords: "hover paragraph bubble 段落 悬停 气泡",
        Icon: SegmentRoundedIcon,
        action: () => navigate("/mousehover"),
      },
      {
        id: "page-subtitle",
        label: i18n("subtitle_translate"),
        keywords: "subtitle youtube x twitter video 字幕 双语",
        Icon: SubtitlesRoundedIcon,
        action: () => navigate("/subtitle"),
      },
      {
        id: "page-sync",
        label: i18n("options_data_sync"),
        keywords: "sync backup webdav gist 同步 备份 加密口令",
        Icon: CloudSyncRoundedIcon,
        action: () => navigate("/sync"),
      },
      {
        id: "page-about",
        label: i18n("about"),
        keywords: "about version license 关于 版本",
        Icon: InfoRoundedIcon,
        action: () => navigate("/about"),
      },
    ];

    const settingItems = [
      {
        id: "set-blacklist",
        label: i18n("settings_group_blacklist_cache"),
        meta: i18n("options_general"),
        keywords: "blacklist cache csp orilist 黑名单 缓存 跨域",
        Icon: TuneRoundedIcon,
        action: () =>
          navigate("/", { state: { highlightSetting: "blacklist" } }),
      },
      {
        id: "set-backup",
        label: i18n("backup_and_restore"),
        meta: i18n("options_general"),
        keywords: "import export backup json 导入 导出 备份",
        Icon: TuneRoundedIcon,
        action: () => navigate("/", { state: { highlightSetting: "backup" } }),
      },
      {
        id: "set-shortcuts",
        label: i18n("options_shortcuts"),
        meta: i18n("options_general"),
        keywords: "shortcut hotkey 快捷键",
        Icon: KeyboardRoundedIcon,
        action: () =>
          navigate("/", { state: { highlightSetting: "shortcuts" } }),
      },
    ];

    const services = (setting?.transApis || []).map((api) => {
      const name = getApiDisplayName(api);
      return {
        id: `api-${api.apiSlug}`,
        label: name,
        meta: api.model || api.apiType,
        keywords: `${name} ${api.apiType} ${api.model || ""} service 服务`,
        renderIcon: () => (
          <ApiProviderIcon apiType={api.apiType} size={18} imageSize={14} />
        ),
        action: () =>
          navigate("/apis", { state: { selectApiSlug: api.apiSlug } }),
      };
    });

    const personalRules = rules
      .filter((rule) => rule.pattern && rule.pattern !== GLOBAL_KEY)
      .map((rule) => ({
        id: `rule-${rule.pattern}`,
        label: rule.pattern,
        meta: i18n("personal_rules"),
        keywords: `${rule.pattern} rule 规则 域名`,
        Icon: LanguageRoundedIcon,
        action: () =>
          navigate("/rules", { state: { selectRulePattern: rule.pattern } }),
      }));

    const styles = allTextStyles.map((style) => ({
      id: `style-${style.styleSlug}`,
      label: style.styleName || style.styleSlug,
      meta: i18n("settings_translation_styles"),
      keywords: `${style.styleName} ${style.styleSlug} style 样式`,
      Icon: PaletteRoundedIcon,
      action: () =>
        navigate("/styles", { state: { selectStyleSlug: style.styleSlug } }),
    }));

    const promptItems = prompts.map((prompt) => {
      const normalized = normalizePrompt(prompt);
      const name = getPromptDisplayName(prompt, i18n);
      return {
        id: `prompt-${normalized.slug}`,
        label: name,
        meta: i18n("prompt_management"),
        keywords: `${name} ${normalized.slug} prompt 提示词`,
        Icon: DescriptionRoundedIcon,
        action: () =>
          navigate("/prompts", {
            state: { selectPromptSlug: normalized.slug },
          }),
      };
    });

    const actions = [
      {
        id: "act-light",
        label: i18n("cmdk_action_theme_light"),
        keywords: "light theme 浅色 主题",
        Icon: LightModeRoundedIcon,
        action: () => updateSetting({ darkMode: "light" }),
      },
      {
        id: "act-dark",
        label: i18n("cmdk_action_theme_dark"),
        keywords: "dark theme 深色 主题",
        Icon: DarkModeRoundedIcon,
        action: () => updateSetting({ darkMode: "dark" }),
      },
      {
        id: "act-auto",
        label: i18n("cmdk_action_theme_auto"),
        keywords: "system auto theme 系统 跟随",
        Icon: SettingsBrightnessRoundedIcon,
        action: () => updateSetting({ darkMode: "auto" }),
      },
      {
        id: "act-clear-cache",
        label: i18n("cmdk_action_clear_cache"),
        keywords: "clear cache 清空 缓存",
        Icon: CleaningServicesRoundedIcon,
        action: async () => {
          const ok = await tryClearCaches();
          if (ok) alert.success(i18n("clear_success"));
          else alert.error(i18n("clear_failed"));
        },
      },
      {
        id: "act-welcome",
        label: i18n("cmdk_action_welcome"),
        keywords: "welcome onboarding guide 引导 新手",
        Icon: ExploreRoundedIcon,
        action: () => navigate("/welcome"),
      },
    ];

    return [
      { id: "pages", label: i18n("cmdk_group_pages"), items: pages },
      {
        id: "settings",
        label: i18n("cmdk_group_settings"),
        items: settingItems,
      },
      { id: "actions", label: i18n("cmdk_group_actions"), items: actions },
      { id: "services", label: i18n("cmdk_group_services"), items: services },
      { id: "rules", label: i18n("cmdk_group_rules"), items: personalRules },
      { id: "styles", label: i18n("cmdk_group_styles"), items: styles },
      { id: "prompts", label: i18n("cmdk_group_prompts"), items: promptItems },
    ];
  }, [
    alert,
    allTextStyles,
    i18n,
    navigate,
    prompts,
    rules,
    setting?.transApis,
    updateSetting,
  ]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) {
      return groups
        .map((group) => {
          const shouldTruncate =
            !UNTRUNCATED_GROUP_IDS.has(group.id) &&
            !expandedGroups[group.id] &&
            group.items.length > INITIAL_GROUP_LIMIT;
          if (!shouldTruncate) return group;
          return {
            ...group,
            items: [
              ...group.items.slice(0, INITIAL_GROUP_LIMIT),
              {
                id: `expand-${group.id}`,
                label: i18n("cmdk_show_all").replace(
                  "{count}",
                  String(group.items.length)
                ),
                Icon: ExpandMoreRoundedIcon,
                isExpandAction: true,
                action: () =>
                  setExpandedGroups((prev) => ({ ...prev, [group.id]: true })),
              },
            ],
          };
        })
        .filter((group) => group.items.length > 0);
    }
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          `${item.label} ${item.meta || ""} ${item.keywords || ""}`
            .toLowerCase()
            .includes(normalizedQuery)
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [expandedGroups, groups, i18n, normalizedQuery]);

  const flatItems = useMemo(
    () => filteredGroups.flatMap((group) => group.items),
    [filteredGroups]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery]);

  useEffect(() => {
    if (flatItems.length > 0 && activeIndex >= flatItems.length) {
      setActiveIndex(flatItems.length - 1);
    }
  }, [activeIndex, flatItems.length]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector(
      `[data-cmdk-index="${activeIndex}"]`
    );
    node?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, open]);

  const runItem = (item) => {
    if (!item) return;
    if (item.isExpandAction) {
      item.action();
      return;
    }
    onClose();
    void item.action();
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + flatItems.length) % flatItems.length
        );
      }
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      runItem(flatItems[activeIndex]);
    }
  };

  let cursor = 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth={false}
      scroll="paper"
      onKeyDown={handleKeyDown}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: "color-mix(in oklab, #000 32%, transparent)",
            backdropFilter: "blur(4px)",
          },
        },
      }}
      sx={{
        "& .MuiDialog-container": {
          alignItems: "flex-start",
          padding: "min(12vh, 96px) 16px 24px",
        },
      }}
      PaperProps={{
        className: "kt-cmdk-dialog",
        "aria-modal": "true",
        "aria-label": i18n("cmdk_placeholder"),
        sx: {
          m: 0,
          width: "min(580px, 100%)",
          maxWidth: "none",
          maxHeight: "min(72vh, 540px)",
          borderRadius: "16px",
          backgroundImage: "none",
        },
      }}
    >
      <div className="kt-cmdk-input-row">
        <SearchRoundedIcon aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          autoFocus
          className="kt-cmdk-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={i18n("cmdk_placeholder")}
          aria-label={i18n("cmdk_placeholder")}
        />
      </div>
      <div className="kt-cmdk-list" ref={listRef}>
        {flatItems.length === 0 ? (
          <div className="kt-cmdk-empty">{i18n("options_no_results")}</div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id}>
              <div className="kt-cmdk-group-label">{group.label}</div>
              {group.items.map((item) => {
                const itemIndex = cursor;
                cursor += 1;
                const active = itemIndex === activeIndex;
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-cmdk-index={itemIndex}
                    className={`kt-cmdk-item ${
                      active ? "kt-cmdk-item--active" : ""
                    } ${item.isExpandAction ? "kt-cmdk-item--expand" : ""}`.trim()}
                    onMouseEnter={() => setActiveIndex(itemIndex)}
                    onClick={() => runItem(item)}
                  >
                    {item.renderIcon ? (
                      item.renderIcon()
                    ) : (
                      <Icon aria-hidden="true" />
                    )}
                    <span>{item.label}</span>
                    {item.meta && (
                      <span className="kt-cmdk-item__meta">{item.meta}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
      <div className="kt-cmdk-footer">
        <span>
          <kbd>↑↓</kbd>
          {i18n("cmdk_hint_navigate")}
        </span>
        <span>
          <kbd>↵</kbd>
          {i18n("cmdk_hint_open")}
        </span>
        <span>
          <kbd>Esc</kbd>
          {i18n("cmdk_hint_close")}
        </span>
      </div>
    </Dialog>
  );
}
