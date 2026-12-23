import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import {
  MSG_NO_RECEIVER,
  sendTabMsg,
  sendTopFrameMsg,
  getCurTab,
} from "../../libs/msg";
import { useI18n } from "../../hooks/I18n";
import {
  EVENT_KISS_INNER,
  MSG_FAB_TOGGLE,
  MSG_TRANS_TOGGLE,
  MSG_TRANS_CURRULE,
  MSG_RULE_EDITOR,
  MSG_TRANS_PUTRULE,
  MSG_TRANS_SET_MODEL,
  OPT_LANGS_FROM_REVERSED as OPT_LANGS_FROM,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  STOKEY_FAB,
  STOKEY_RULES,
  DEFAULT_RULES,
  DEFAULT_TRANBOX_SETTING,
  DEFAULT_INPUT_RULE,
  MSG_TRANSBOX_TOGGLE,
} from "../../config";
import {
  OPT_INPUT_DOT_ALWAYS,
  OPT_INPUT_DOT_DISABLE,
  isInputDotShown,
} from "../../config/inputDot";
import { getPresetModels } from "../../config/presetModels";
import {
  apiSupportsModel,
  uniqueModels,
  useApiModelCatalog,
} from "../../hooks/Api";
import {
  DEFAULT_FAB,
  isFabVisible,
  applyFabSitePolicy,
  normalizeFabConfig,
  undoFabWrite,
} from "../../config/fab";
import { useStorage } from "../../hooks/Storage";
import {
  readSiteTransOpen,
  siteRulePattern,
  SITE_TRANS_OPEN_OPTIONS,
  writeSiteApiSlug,
  writeSiteTransOpen,
} from "../Action/sitePolicy";
import { browser } from "../../libs/browser";
import { saveRule } from "../../libs/rules";
import { tryClearCaches } from "../../libs/cache";
import { kissLog } from "../../libs/log";
import { getDomainOptions, truncateMiddle } from "../../libs/url";
import { confirmPageAction, undoTranboxTransOpen } from "./confirmPageAction";
import { useAllTextStyles } from "../../hooks/CustomStyles";
import { OPT_STYLE_FUN } from "../../config/styles";
import ExpandInFlow from "../../components/ExpandInFlow";
import M3Select from "../../components/M3Select";
import {
  isInBlacklist,
  matchingBlacklistEntries,
  removeBlacklistEntry,
} from "../../libs/blacklist";
import { useSetting } from "../../hooks/Setting";
import ApiKeyEmptyState from "../../components/ApiKeyEmptyState";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import { getApiDisplayName } from "../../hooks/Api";
import { configuredByokApis, isMissingRequiredApiKey } from "../../libs/apiKey";
import { COLLAPSED_SERVICE_LIMIT, getVisibleServices } from "./services";
import CompactLanguageSelect from "./CompactLanguageSelect";
import { queryPopupData } from "./loadData";
import { useConfirmedPopupUpdate } from "./useConfirmedPopupUpdate";
import { isPageSwitch, PAGE_SWITCH } from "../../libs/pageSwitch";

// 「保存本站规则」带上弹窗里的语言、样式和高级开关，也带上当前服务。
// 切换翻译服务时已经由 writeSiteApiSlug 记到网站规则。
// 站点策略 transOpen 不在这份数据里，只由策略按钮 / writeSiteTransOpen 写入。
// 选择器、术语、注入样式、enabled 等也不在这里。
const POPUP_SAVED_RULE_FIELDS = [
  "apiSlug",
  "fromLang",
  "toLang",
  "textStyle",
  "transOnly",
  "hasRichText",
  "scanAll",
  "isPlainText",
  "autoScan",
];

function popupSavedRule(rule, pattern) {
  const source = rule && typeof rule === "object" ? rule : {};
  const saved = { pattern };
  for (const key of POPUP_SAVED_RULE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      saved[key] = source[key];
    }
  }
  return saved;
}

const POPUP_FUN_STYLE_SET = new Set(OPT_STYLE_FUN);

function PopupSegmented({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  busy = false,
  className = "",
}) {
  const buttonRefs = useRef([]);
  const selectedIndex = options.findIndex((item) => item.value === value);
  const tabbableIndex = selectedIndex >= 0 ? selectedIndex : 0;

  const handleKeyDown = (event, currentIndex) => {
    if (disabled || options.length === 0) return;
    let nextIndex;
    if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else {
      return;
    }
    event.preventDefault();
    buttonRefs.current[nextIndex]?.focus();
    const nextValue = options[nextIndex].value;
    if (nextValue !== value) onChange(nextValue);
  };

  return (
    <div
      className={`kt-popup-segmented ${className}`.trim()}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-busy={busy || undefined}
    >
      {options.map((option, index) => {
        const checked = !busy && option.value === value;
        return (
          <button
            key={String(option.value)}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            tabIndex={index === tabbableIndex ? 0 : -1}
            className="kt-popup-segmented__item"
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function PopupHelpTooltip({ title, label }) {
  if (!title) return null;
  return (
    <Tooltip title={title} arrow placement="top" enterTouchDelay={0}>
      <button
        type="button"
        className="kt-popup-help-trigger"
        aria-label={label ? `${label}: ${title}` : title}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <HelpOutlineRoundedIcon aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

export default function PopupCont({
  rule,
  setting,
  setRule,
  targetTab,
  documentInfo,
  isVisible = true,
  onPageUnavailable,
  capabilities,
  isTopFrame = true,
  pageSwitch: pageSwitchFromPage = null,
}) {
  const i18n = useI18n();
  const advancedPanelId = useId();
  const fromLangLabelId = `${advancedPanelId}-from-lang`;
  const toLangLabelId = `${advancedPanelId}-to-lang`;
  const modelSelectId = `${advancedPanelId}-model`;
  const fabGlobalSwitchId = `${advancedPanelId}-fab-global`;
  const selectionSwitchId = `${advancedPanelId}-selection`;
  const inputDotSwitchId = `${advancedPanelId}-input-dot`;
  const { setting: contextSetting, updateSetting } = useSetting();
  const [domainOptions, setDomainOptions] = useState([]);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [currentHref, setCurrentHref] = useState("");
  const [snackbar, setSnackbar] = useState({
    id: 0,
    open: false,
    message: "",
    severity: "success",
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showAllServices, setShowAllServices] = useState(false);
  const [translationBusy, setTranslationBusy] = useState(false);
  const [translationTogglePending, setTranslationTogglePending] =
    useState(false);
  const [pageSwitch, setPageSwitch] = useState(pageSwitchFromPage);
  const busyTimerRef = useRef(null);
  const translationTogglePendingRef = useRef(false);
  useEffect(() => {
    if (translationTogglePendingRef.current) return;
    setPageSwitch(pageSwitchFromPage);
  }, [pageSwitchFromPage]);
  const snackbarSequenceRef = useRef(0);
  const ruleRef = useRef(rule);
  const activeRef = useRef(true);
  const visibleRef = useRef(isVisible);
  const pageActionSequenceRef = useRef(0);
  const hasTargetTab = targetTab != null;
  const targetTabUrl = targetTab?.url;
  const blacklistValue = contextSetting?.blacklist || "";
  const blacklistHits = useMemo(
    () => matchingBlacklistEntries(blacklistValue, currentHref),
    [blacklistValue, currentHref]
  );
  const pageBlocked = blacklistHits.length > 0;
  const canTranslatePage =
    capabilities?.pageTranslation !== false && !pageBlocked;
  const canEditRule = isTopFrame && capabilities?.ruleEditor !== false;
  const { allTextStyles } = useAllTextStyles();
  const groupedStyleOptions = useMemo(
    () =>
      allTextStyles.map((style) => ({
        value: style.styleSlug,
        label: style.styleName || style.styleSlug,
        group: POPUP_FUN_STYLE_SET.has(style.styleSlug)
          ? i18n("style_group_fun")
          : i18n("style_group_recommended"),
      })),
    [allTextStyles, i18n]
  );

  const showMessage = useCallback((message, severity = "success") => {
    setSnackbar({
      id: ++snackbarSequenceRef.current,
      open: true,
      message,
      severity,
    });
  }, []);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (busyTimerRef.current) window.clearTimeout(busyTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    ruleRef.current = rule;
  }, [rule]);
  useLayoutEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);

  const handleAddToBlacklist = useCallback(async () => {
    if (!selectedDomain) return;
    try {
      await updateSetting((previous) => {
        const entries = (previous?.blacklist || "")
          .split(/\n|,/)
          .map((entry) => entry.trim())
          .filter(Boolean);
        if (entries.includes(selectedDomain)) return previous;
        return {
          ...previous,
          blacklist: [...entries, selectedDomain].join("\n"),
        };
      });
      showMessage(`${i18n("add_to_blacklist")}: ${selectedDomain}`);
    } catch (error) {
      kissLog("add to blacklist", error);
      showMessage(i18n("error_got_some_wrong"), "error");
    }
  }, [i18n, selectedDomain, showMessage, updateSetting]);

  const handleRemoveBlacklistEntry = useCallback(
    async (entry) => {
      if (!entry) return;
      try {
        await updateSetting((previous) => ({
          ...previous,
          blacklist: removeBlacklistEntry(previous?.blacklist, entry),
        }));
        showMessage(`${i18n("remove_from_blacklist")}: ${entry}`);
      } catch (error) {
        kissLog("remove from blacklist", error);
        showMessage(i18n("error_got_some_wrong"), "error");
      }
    },
    [i18n, showMessage, updateSetting]
  );

  const sendPageMessage = useCallback(
    (action, args, topFrame = false) => {
      if (targetTab?.id !== undefined) {
        return topFrame
          ? documentInfo?.frameId === 0
            ? sendTopFrameMsg(action, args, targetTab.id, documentInfo.token)
            : sendTopFrameMsg(action, args, targetTab.id)
          : documentInfo?.token
            ? sendTabMsg(
                action,
                args,
                undefined,
                targetTab.id,
                undefined,
                documentInfo.token
              )
            : sendTabMsg(action, args, undefined, targetTab.id);
      }
      return topFrame
        ? args === undefined
          ? sendTopFrameMsg(action)
          : sendTopFrameMsg(action, args)
        : sendTabMsg(action, args);
    },
    [targetTab?.id, documentInfo]
  );

  const dispatchPageAction = useCallback(
    async (action, args) => {
      const sequence = ++pageActionSequenceRef.current;
      let result;
      try {
        result = await sendPageMessage(action, args);
      } catch (error) {
        if (documentInfo) {
          // A frame can disappear after receiving the command. A separate
          // availability check may recover the panel, but cannot confirm it.
          const current = await queryPopupData(
            targetTab?.id,
            documentInfo
          ).catch(() => undefined);
          if (current == null && sequence === pageActionSequenceRef.current) {
            onPageUnavailable?.();
          }
        }
        throw error;
      }
      if (result?.error) {
        if (
          result.code === "STALE_DOCUMENT" &&
          sequence === pageActionSequenceRef.current
        ) {
          onPageUnavailable?.();
        }
        throw new Error(result.error);
      }
      // Only the selected document acknowledges a broadcast. Verify that it
      // is still current before accepting its resulting state.
      const response = await queryPopupData(targetTab?.id, documentInfo);
      if (response == null && sequence === pageActionSequenceRef.current) {
        onPageUnavailable?.();
      }
      if (response?.error) throw new Error(response.error);
      return response;
    },
    [onPageUnavailable, sendPageMessage, targetTab?.id, documentInfo]
  );

  const reportActionFailure = useCallback(
    (error) => {
      kissLog("update popup page state", error);
      if (activeRef.current) showMessage(i18n("popup_action_failed"), "error");
    },
    [i18n, showMessage]
  );
  const updateRule = useConfirmedPopupUpdate({
    value: rule,
    setValue: setRule,
    onError: reportActionFailure,
  });
  const applyExternalRule = useCallback(
    (nextRule) => {
      if (!nextRule || typeof nextRule !== "object") return;
      const patch = { ...nextRule };
      // The main switch confirms pageSwitch itself. A folded transOpen must
      // not move the switch, including while a toggle is still in flight.
      delete patch.transOpen;
      updateRule.applyExternal?.(patch);
    },
    [updateRule]
  );
  const applyPublishedPage = useCallback(
    (detail) => {
      if (!detail || typeof detail !== "object") return;
      if (detail.rule) applyExternalRule(detail.rule);
      if (
        !translationTogglePendingRef.current &&
        isPageSwitch(detail.pageSwitch)
      ) {
        setPageSwitch(detail.pageSwitch);
      }
    },
    [applyExternalRule]
  );
  const documentToken = documentInfo?.token;
  const targetTabId = targetTab?.id;

  useEffect(() => {
    const matchesDocument = (sourceDocument) =>
      !documentToken ||
      !sourceDocument?.token ||
      sourceDocument.token === documentToken;
    const onInner = (event) => {
      if (event.detail?.action !== MSG_TRANS_CURRULE) return;
      if (!matchesDocument(event.detail.document)) return;
      applyPublishedPage(event.detail);
    };
    const onRuntime = (message, sender) => {
      if (message?.action !== MSG_TRANS_CURRULE) return;
      if (
        targetTabId != null &&
        sender?.tab?.id != null &&
        sender.tab.id !== targetTabId
      ) {
        return;
      }
      const sourceDocument = message.args?.document;
      if (documentToken) {
        if (sourceDocument?.token !== documentToken) return;
      } else if (message.args?.isTopFrame === false) {
        return;
      }
      applyPublishedPage(message.args);
    };
    document.addEventListener(EVENT_KISS_INNER, onInner);
    const runtimeEvents = browser?.runtime?.onMessage;
    if (typeof runtimeEvents?.addListener === "function") {
      runtimeEvents.addListener(onRuntime);
    }
    return () => {
      document.removeEventListener(EVENT_KISS_INNER, onInner);
      runtimeEvents?.removeListener?.(onRuntime);
    };
  }, [applyPublishedPage, documentToken, targetTabId]);
  const putRuleValues = useCallback(
    (values) => {
      if (!canTranslatePage) return;
      // Keep consecutive actions current even before React commits their updates.
      ruleRef.current = { ...ruleRef.current, ...values };
      return updateRule(values, async () => {
        const response = await dispatchPageAction(MSG_TRANS_PUTRULE, values);
        return response?.rule;
      });
    },
    [canTranslatePage, dispatchPageAction, updateRule]
  );

  const putRuleValue = useCallback(
    (name, value) => putRuleValues({ [name]: value }),
    [putRuleValues]
  );
  const pendingSiteServiceRef = useRef("");
  const previousSiteServiceRef = useRef("");

  const pageHref = currentHref;

  const persistSiteService = useCallback(
    (href, apiSlug, previous) => {
      void writeSiteApiSlug(href, apiSlug, {
        throughBackground: false,
      })
        .then((response) => {
          if (response?.error) throw new Error(response.error);
        })
        .catch((error) => {
          kissLog("save site apiSlug", error);
          pendingSiteServiceRef.current = "";
          if (previous && ruleRef.current?.apiSlug === apiSlug) {
            putRuleValue("apiSlug", previous);
          }
          showMessage(i18n("error_got_some_wrong"), "error");
        });
    },
    [i18n, putRuleValue, showMessage]
  );

  const handleSelectService = useCallback(
    (apiSlug) => {
      if (
        !canTranslatePage ||
        !apiSlug ||
        apiSlug === ruleRef.current?.apiSlug
      ) {
        return;
      }
      const previous = ruleRef.current?.apiSlug;
      previousSiteServiceRef.current = previous || "";
      putRuleValue("apiSlug", apiSlug);
      if (!pageHref) {
        pendingSiteServiceRef.current = apiSlug;
        return;
      }
      pendingSiteServiceRef.current = "";
      persistSiteService(pageHref, apiSlug, previous);
    },
    [canTranslatePage, pageHref, persistSiteService, putRuleValue]
  );

  useEffect(() => {
    const apiSlug = pendingSiteServiceRef.current;
    if (!apiSlug || !pageHref) return;
    pendingSiteServiceRef.current = "";
    persistSiteService(pageHref, apiSlug, previousSiteServiceRef.current);
  }, [pageHref, persistSiteService]);

  const handleSwapLanguages = useCallback(() => {
    const { fromLang, toLang } = ruleRef.current;
    void putRuleValues({ fromLang: toLang, toLang: fromLang });
  }, [putRuleValues]);

  const handleTransToggle = useCallback(
    async (enabled) => {
      if (
        !canTranslatePage ||
        translationTogglePendingRef.current ||
        pageSwitch === PAGE_SWITCH.PAUSED
      ) {
        return;
      }
      translationTogglePendingRef.current = true;
      setTranslationTogglePending(true);
      const previousPageSwitch = pageSwitch;
      if (busyTimerRef.current) {
        window.clearTimeout(busyTimerRef.current);
        busyTimerRef.current = null;
      }
      setPageSwitch(enabled ? PAGE_SWITCH.ON : PAGE_SWITCH.OFF);
      // 仅在真实请求超过 150ms 仍未完成时展示轻态忙碌指示，不再使用 900ms 假进度条
      busyTimerRef.current = window.setTimeout(() => {
        if (activeRef.current && translationTogglePendingRef.current) {
          setTranslationBusy(true);
        }
      }, 150);
      try {
        const response = await dispatchPageAction(MSG_TRANS_TOGGLE, {
          enabled,
        });
        if (!activeRef.current) return;

        const confirmed = response?.pageSwitch;
        if (!isPageSwitch(confirmed)) {
          throw new Error("Page translation state was not confirmed");
        }
        if (confirmed !== PAGE_SWITCH.PAUSED) {
          const resolvedEnabled = confirmed === PAGE_SWITCH.ON;
          if (resolvedEnabled !== enabled) {
            throw new Error("Page translation state did not match the request");
          }
        }
        setPageSwitch(confirmed);
      } catch (error) {
        if (!activeRef.current) return;
        kissLog("toggle translation", error);
        setPageSwitch(previousPageSwitch);
        showMessage(i18n("rule_toggle_failed"), "error");
      } finally {
        if (busyTimerRef.current) {
          window.clearTimeout(busyTimerRef.current);
          busyTimerRef.current = null;
        }
        if (activeRef.current) {
          setTranslationBusy(false);
          translationTogglePendingRef.current = false;
          setTranslationTogglePending(false);
        }
      }
    },
    [canTranslatePage, dispatchPageAction, i18n, pageSwitch, showMessage]
  );

  const handleOpenRuleEditor = useCallback(async () => {
    if (!canEditRule) return;
    try {
      const response = await sendPageMessage(MSG_RULE_EDITOR, undefined, true);
      if (!activeRef.current || !visibleRef.current) return;
      if (response?.error || response?.ruleEditorOpened !== true) {
        throw new Error(response?.error || "Rule editor did not open");
      }
      window.close();
    } catch (error) {
      reportActionFailure(error);
    }
  }, [canEditRule, reportActionFailure, sendPageMessage]);

  const handleClearCache = useCallback(async () => {
    const cleared = await tryClearCaches();
    showMessage(
      i18n(cleared ? "clear_success" : "clear_failed"),
      cleared ? "success" : "error"
    );
  }, [i18n, showMessage]);

  const handleSaveRule = useCallback(async () => {
    if (!selectedDomain) return;
    try {
      const currentRule = popupSavedRule(ruleRef.current, selectedDomain);
      const response = await saveRule(currentRule);
      if (response?.error) throw new Error(response.error);
      showMessage(`${i18n("save_rule")}: ${selectedDomain}`);
    } catch (error) {
      kissLog("save rule", error);
      showMessage(i18n("error_got_some_wrong"), "error");
    }
  }, [i18n, selectedDomain, showMessage]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const href = targetTabUrl || (await getCurTab())?.url || "";
        if (!active || !href) return;
        const options = getDomainOptions(href);
        setCurrentHref(href);
        setDomainOptions(options);
        setSelectedDomain(options[0] || "");
      } catch (error) {
        kissLog("get domain options", error);
      }
    })();
    return () => {
      active = false;
    };
  }, [hasTargetTab, targetTabUrl]);

  const services = useMemo(
    () =>
      configuredByokApis(setting?.transApis).map((api) => ({
        key: api.apiSlug,
        type: api.apiType || api.apiSlug,
        name: getApiDisplayName(api),
      })),
    [setting?.transApis]
  );

  const {
    apiSlug,
    fromLang,
    toLang,
    textStyle,
    autoScan,
    transOnly,
    hasRichText,
    scanAll,
    isPlainText: plainTextValue = false,
  } = rule || {};
  const translationEnabled = canTranslatePage && pageSwitch === PAGE_SWITCH.ON;
  const isPlainText = plainTextValue === "true";
  const effectiveTransApis =
    contextSetting?.transApis || setting?.transApis || [];
  const activeApiSetting = effectiveTransApis.find(
    (api) => api?.apiSlug === apiSlug
  );
  const [modelOverride, setModelOverride] = useState(null);
  const confirmedModelRef = useRef({});
  const pendingModelRef = useRef({});
  const modelSwitchSeqRef = useRef(0);

  const supportsModel = apiSupportsModel(activeApiSetting);
  const handleModelCatalogError = useCallback((err) => {
    kissLog("fetchModelCatalog popup error", err);
  }, []);
  const catalogModels = useApiModelCatalog(activeApiSetting, {
    enabled: supportsModel,
    onError: handleModelCatalogError,
  });
  const overrideForActiveSlug =
    modelOverride && modelOverride.apiSlug === apiSlug
      ? modelOverride.model
      : undefined;
  const selectedModel = overrideForActiveSlug ?? activeApiSetting?.model ?? "";
  const modelOptions = useMemo(
    () =>
      uniqueModels([
        selectedModel,
        ...getPresetModels(activeApiSetting?.apiType),
        ...catalogModels,
      ]),
    [activeApiSetting?.apiType, catalogModels, selectedModel]
  );

  useLayoutEffect(() => {
    if (!apiSlug || pendingModelRef.current[apiSlug]) return;
    if (activeApiSetting?.model !== undefined) {
      confirmedModelRef.current[apiSlug] = activeApiSetting.model;
    }
    setModelOverride((current) => {
      if (!current || current.apiSlug !== apiSlug) return null;
      if (current.model === activeApiSetting?.model) return null;
      return current;
    });
  }, [activeApiSetting?.model, apiSlug]);

  const handleSelectModel = useCallback(
    async (model) => {
      if (!model || model === selectedModel || !activeApiSetting) return;
      const targetSlug = activeApiSetting.apiSlug;
      if (confirmedModelRef.current[targetSlug] === undefined) {
        confirmedModelRef.current[targetSlug] = activeApiSetting.model ?? "";
      }
      const requestId = ++modelSwitchSeqRef.current;
      pendingModelRef.current[targetSlug] = { requestId, model };
      setModelOverride({ apiSlug: targetSlug, model, requestId });

      const sendToPage = (nextModel) =>
        sendPageMessage(MSG_TRANS_SET_MODEL, {
          apiSlug: targetSlug,
          model: nextModel,
        });
      const persistModel = (nextModel) =>
        updateSetting((previous) => ({
          ...previous,
          transApis: (previous?.transApis || setting?.transApis || []).map(
            (api) =>
              api.apiSlug === targetSlug ? { ...api, model: nextModel } : api
          ),
        }));

      let pageConfirmed = false;
      try {
        if (canTranslatePage) {
          const response = await sendToPage(model);
          if (
            !response ||
            response.error ||
            response.code === MSG_NO_RECEIVER
          ) {
            throw new Error(
              response?.error || "The page did not confirm the model change."
            );
          }
          const pageApis = response?.setting?.transApis;
          if (Array.isArray(pageApis)) {
            const matched = pageApis.find((api) => api?.apiSlug === targetSlug);
            if (!matched || matched.model !== model) {
              throw new Error("The page did not confirm the model change.");
            }
          }
          pageConfirmed = true;
        }
        if (pendingModelRef.current[targetSlug]?.requestId !== requestId) {
          return;
        }
        await persistModel(model);
        if (pendingModelRef.current[targetSlug]?.requestId === requestId) {
          confirmedModelRef.current[targetSlug] = model;
          delete pendingModelRef.current[targetSlug];
          if (activeRef.current) {
            setModelOverride({ apiSlug: targetSlug, model, requestId });
          }
        }
      } catch (error) {
        if (pendingModelRef.current[targetSlug]?.requestId === requestId) {
          delete pendingModelRef.current[targetSlug];
          const fallbackModel =
            confirmedModelRef.current[targetSlug] ??
            activeApiSetting.model ??
            "";
          if (activeRef.current) {
            setModelOverride({
              apiSlug: targetSlug,
              model: fallbackModel,
              requestId,
            });
          }
          if (pageConfirmed && canTranslatePage) {
            void Promise.resolve(sendToPage(fallbackModel)).catch((err) =>
              kissLog("rollback model on page", err)
            );
          }
          reportActionFailure(error);
        }
      }
    },
    [
      activeApiSetting,
      canTranslatePage,
      reportActionFailure,
      selectedModel,
      sendPageMessage,
      setting?.transApis,
      updateSetting,
    ]
  );

  const {
    data: rawFabData,
    save: updateFab,
    isLoading: fabLoading,
  } = useStorage(STOKEY_FAB, DEFAULT_FAB);
  const fabData = normalizeFabConfig(rawFabData);
  const fabPageReady = Boolean(currentHref);
  const [echoFabVisible, setEchoFabVisible] = useState(null);
  const confirmedFabKeyRef = useRef("");
  const fabVisibilityKey = `${fabData.isHide}\n${fabData.hiddenSites}\n${fabData.shownSites}`;
  const storedFabVisible = isFabVisible(currentHref, fabData);
  const isCurrentSiteFabVisible = echoFabVisible ?? storedFabVisible;

  useEffect(() => {
    if (confirmedFabKeyRef.current === fabVisibilityKey) return;
    confirmedFabKeyRef.current = "";
    setEchoFabVisible(null);
  }, [fabVisibilityKey]);

  const reportFabFailure = useCallback(
    (error) => {
      kissLog("fab page control", error);
      showMessage(i18n("popup_action_failed"), "error");
    },
    [i18n, showMessage]
  );

  const publishFab = useCallback(
    (nextFab) => {
      const shouldShow = isFabVisible(currentHref, nextFab);
      const args = { fabConfig: nextFab, enabled: shouldShow };
      return sendPageMessage(MSG_FAB_TOGGLE, args, true);
    },
    [currentHref, sendPageMessage]
  );

  const confirmFabChange = useCallback(
    async ({ previous, next }) => {
      const undo = undoFabWrite(previous, next);
      const result = await confirmPageAction({
        send: () => publishFab(next),
        confirm: (response) => {
          if (typeof response?.fabVisible !== "boolean") {
            throw new Error("FAB visibility was not confirmed");
          }
          confirmedFabKeyRef.current = `${next.isHide}\n${next.hiddenSites}\n${next.shownSites}`;
          setEchoFabVisible(response.fabVisible);
        },
        rollback: () => updateFab(undo),
      });
      if (!result.ok) reportFabFailure(result.error);
      return result;
    },
    [publishFab, reportFabFailure, updateFab]
  );

  const handleToggleGlobalFab = useCallback(
    async (enabled) => {
      if (fabLoading || !fabPageReady) return;
      let previous = fabData;
      let next = fabData;
      try {
        await updateFab((prev) => {
          previous = normalizeFabConfig(prev);
          next = normalizeFabConfig({ ...previous, isHide: !enabled });
          return next;
        });
        if (canTranslatePage) await confirmFabChange({ previous, next });
      } catch (error) {
        reportFabFailure(error);
      }
    },
    [
      canTranslatePage,
      confirmFabChange,
      fabData,
      fabLoading,
      fabPageReady,
      reportFabFailure,
      updateFab,
    ]
  );

  const handleToggleSiteFab = useCallback(async () => {
    if (fabLoading || !fabPageReady) return;
    let previous = fabData;
    let next = fabData;
    let targetVisible = false;
    try {
      await updateFab((prev) => {
        previous = normalizeFabConfig(prev);
        targetVisible = !isFabVisible(currentHref, previous);
        next = applyFabSitePolicy(previous, currentHref, targetVisible);
        return next;
      });
      if (canTranslatePage) {
        const result = await confirmFabChange({ previous, next });
        if (!result.ok) return;
      }
      showMessage(
        i18n(
          targetVisible ? "fab_shown_on_site_toast" : "fab_hidden_on_site_toast"
        )
      );
    } catch (error) {
      reportFabFailure(error);
    }
  }, [
    canTranslatePage,
    confirmFabChange,
    currentHref,
    fabData,
    fabLoading,
    fabPageReady,
    i18n,
    reportFabFailure,
    showMessage,
    updateFab,
  ]);

  const [localSelectionTranslateOpen, setLocalSelectionTranslateOpen] =
    useState(null);
  const activeTranboxSetting =
    contextSetting?.tranboxSetting ||
    setting?.tranboxSetting ||
    DEFAULT_TRANBOX_SETTING;
  const selectionBlockedOnSite = Boolean(
    currentHref &&
      isInBlacklist(currentHref, activeTranboxSetting?.blacklist || "")
  );
  const selectionTranslateOpen =
    localSelectionTranslateOpen ?? activeTranboxSetting?.transOpen !== false;

  const handleToggleSelectionTranslate = useCallback(
    async (enabled) => {
      const previous = selectionTranslateOpen;
      setLocalSelectionTranslateOpen(enabled);
      const undoSelection = undoTranboxTransOpen(previous, enabled);
      const revertLocalSelection = () =>
        setLocalSelectionTranslateOpen((current) =>
          current === enabled ? previous : current
        );
      const persist = (transOpen) =>
        updateSetting((prev) => ({
          ...prev,
          tranboxSetting: {
            ...(prev?.tranboxSetting ||
              setting?.tranboxSetting ||
              DEFAULT_TRANBOX_SETTING),
            transOpen,
          },
        }));
      try {
        if (!canTranslatePage) {
          await persist(enabled);
          return;
        }
        const result = await confirmPageAction({
          send: () => sendPageMessage(MSG_TRANSBOX_TOGGLE, { enabled }),
          confirm: async (response) => {
            const transOpen = response?.setting?.tranboxSetting?.transOpen;
            if (typeof transOpen !== "boolean") {
              throw new Error("Selection translation state was not confirmed");
            }
            setLocalSelectionTranslateOpen(transOpen);
            await persist(transOpen);
          },
          rollback: () => {
            revertLocalSelection();
            return updateSetting(undoSelection);
          },
        });
        if (!result.ok) reportFabFailure(result.error);
      } catch (error) {
        revertLocalSelection();
        reportFabFailure(error);
      }
    },
    [
      canTranslatePage,
      reportFabFailure,
      selectionTranslateOpen,
      sendPageMessage,
      setting?.tranboxSetting,
      updateSetting,
    ]
  );

  const activeInputRule =
    contextSetting?.inputRule || setting?.inputRule || DEFAULT_INPUT_RULE;
  const inputBlockedOnSite = Boolean(
    currentHref && isInBlacklist(currentHref, activeInputRule?.blacklist || "")
  );
  const inputDotVisible =
    activeInputRule?.transOpen !== false &&
    isInputDotShown(activeInputRule?.showDot);

  // 关掉只藏图标，快捷键和结尾符号仍可触发；打开要让图标真的出现。
  const handleToggleInputDot = useCallback(
    async (visible) => {
      try {
        await updateSetting((prev) => ({
          ...prev,
          inputRule: {
            ...(prev?.inputRule || DEFAULT_INPUT_RULE),
            ...(visible ? { transOpen: true } : {}),
            showDot: visible ? OPT_INPUT_DOT_ALWAYS : OPT_INPUT_DOT_DISABLE,
          },
        }));
      } catch (error) {
        reportFabFailure(error);
      }
    },
    [reportFabFailure, updateSetting]
  );

  const { data: rulesData, isLoading: rulesLoading } = useStorage(
    STOKEY_RULES,
    DEFAULT_RULES
  );
  const rules = useMemo(
    () => (Array.isArray(rulesData) ? rulesData : DEFAULT_RULES),
    [rulesData]
  );
  const [siteDraft, setSiteDraft] = useState(null);
  const sitePattern = useMemo(
    () => selectedDomain || siteRulePattern(currentHref, rules),
    [currentHref, rules, selectedDomain]
  );
  const storedSitePolicy = useMemo(() => {
    try {
      return {
        transOpen: readSiteTransOpen(currentHref, rules, sitePattern),
        error: "",
      };
    } catch (error) {
      return { transOpen: null, error: error?.message || String(error) };
    }
  }, [currentHref, rules, sitePattern]);
  const storedSiteTransOpen = storedSitePolicy.transOpen;
  const sitePolicyError = storedSitePolicy.error;
  const siteTransOpen = siteDraft ?? storedSiteTransOpen;

  useEffect(() => {
    setSiteDraft(null);
  }, [storedSiteTransOpen, currentHref, selectedDomain]);

  const handleSelectSitePolicy = useCallback(
    async (next) => {
      if (rulesLoading || !sitePattern || next === siteTransOpen) return;
      setSiteDraft(next);
      try {
        const response = await writeSiteTransOpen(currentHref, next, rules, {
          throughBackground: false,
          pattern: sitePattern,
        });
        if (response?.error) throw new Error(response.error);
        showMessage(i18n("save_success"));
      } catch (error) {
        kissLog("save site transOpen", error);
        setSiteDraft(null);
        showMessage(i18n("error_got_some_wrong"), "error");
      }
    },
    [
      currentHref,
      i18n,
      rules,
      rulesLoading,
      showMessage,
      sitePattern,
      siteTransOpen,
    ]
  );
  const missingApiKey = isMissingRequiredApiKey(activeApiSetting);
  const heroDisabled = !canTranslatePage || pageSwitch === PAGE_SWITCH.PAUSED;
  const heroActive = translationEnabled && !missingApiKey;
  const heroBusy = translationBusy && !missingApiKey;
  const heroSubtitle = !canTranslatePage
    ? i18n("popup_unavailable")
    : heroBusy
      ? i18n("popup_translating")
      : heroActive
        ? ""
        : i18n("popup_disabled");
  const isAutoSource =
    !fromLang || fromLang === "auto" || fromLang === "$global";

  const visibleServices = useMemo(
    () => getVisibleServices(services, apiSlug, showAllServices),
    [apiSlug, services, showAllServices]
  );
  const hiddenServiceCount = services.length - visibleServices.length;
  const serviceDisclosureLabel = showAllServices
    ? `${i18n("popup_collapse")}: ${i18n("popup_more_services")}`
    : `${i18n("popup_more_services")} (${hiddenServiceCount})`;

  const displayModeOptions = useMemo(
    () => [
      { value: "false", label: i18n("fab_bilingual") },
      { value: "true", label: i18n("show_only_translations") },
    ],
    [i18n]
  );

  const sitePolicyOptions = useMemo(
    () =>
      SITE_TRANS_OPEN_OPTIONS.map(({ value, labelKey }) => ({
        value,
        label: i18n(labelKey),
      })),
    [i18n]
  );

  const advancedRows = [
    [
      "hasRichText",
      i18n("richtext_alt"),
      i18n("popup_rich_text_tooltip"),
      hasRichText === "true",
    ],
    [
      "scanAll",
      i18n("scan_all_nodes"),
      i18n("popup_scan_all_tooltip"),
      scanAll === "true",
    ],
    [
      "isPlainText",
      i18n("plain_text_translate"),
      i18n("popup_plain_text_tooltip"),
      isPlainText,
    ],
    [
      "autoScan",
      i18n("autoscan_alt"),
      i18n("popup_auto_scan_tooltip"),
      autoScan === "true",
    ],
  ];

  const handleRestoreBlockedFeature = useCallback(
    async (featureKey) => {
      try {
        await updateSetting((prev) => {
          const target = prev?.[featureKey] || {};
          const nextList = matchingBlacklistEntries(
            target.blacklist || "",
            currentHref
          ).reduce(
            (list, entry) => removeBlacklistEntry(list, entry),
            target.blacklist || ""
          );
          return {
            ...prev,
            [featureKey]: { ...target, blacklist: nextList },
          };
        });
        showMessage(i18n("save_success"));
      } catch (error) {
        kissLog("restore blocked feature", error);
        showMessage(i18n("error_got_some_wrong"), "error");
      }
    },
    [currentHref, i18n, showMessage, updateSetting]
  );

  return (
    <section className="kt-popup-content">
      {pageBlocked ? (
        <div className="kt-popup-surface kt-popup-blocked-card">
          <div className="kt-popup-blocked-card__head">
            <span className="kt-popup-blocked-card__title">
              {i18n("popup_site_blocked_title")}
            </span>
          </div>
          <ul className="kt-popup-blacklist" aria-label={i18n("blacklist")}>
            {blacklistHits.map((entry, index) => (
              <li key={`${entry}-${index}`}>
                <span className="kt-popup-blacklist__entry">{entry}</span>
                <Button
                  variant={index === 0 ? "contained" : "outlined"}
                  color="primary"
                  size="small"
                  onClick={() => void handleRemoveBlacklistEntry(entry)}
                >
                  {i18n("remove_from_blacklist")}
                </Button>
              </li>
            ))}
          </ul>
          {(selectionBlockedOnSite || inputBlockedOnSite) && (
            <div className="kt-popup-site__restore-row">
              {selectionBlockedOnSite && (
                <button
                  type="button"
                  className="kt-popup-site__restore-btn"
                  onClick={() =>
                    void handleRestoreBlockedFeature("tranboxSetting")
                  }
                >
                  {i18n("popup_reenable_selection")}
                </button>
              )}
              {inputBlockedOnSite && (
                <button
                  type="button"
                  className="kt-popup-site__restore-btn"
                  onClick={() => void handleRestoreBlockedFeature("inputRule")}
                >
                  {i18n("popup_reenable_input")}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div
            className={`kt-popup-hero ${
              heroActive ? "" : "kt-popup-hero--off"
            } ${heroBusy ? "kt-popup-hero--busy" : ""} ${
              heroDisabled ? "kt-popup-hero--disabled" : ""
            }`}
            data-page-switch={pageSwitch || ""}
            aria-busy={translationTogglePending || heroBusy}
            aria-disabled={heroDisabled ? "true" : undefined}
            onClick={() => {
              if (!heroDisabled && !translationTogglePending) {
                void handleTransToggle(!translationEnabled);
              }
            }}
          >
            <span className="kt-popup-hero__icon" aria-hidden="true">
              {heroBusy ? <AutorenewRoundedIcon /> : <TranslateRoundedIcon />}
            </span>
            <span className="kt-popup-hero__copy">
              <span className="kt-popup-hero__title">
                {i18n("popup_translate_page")}
              </span>
              {heroSubtitle && (
                <span className="kt-popup-hero__subtitle">{heroSubtitle}</span>
              )}
            </span>
            <Switch
              className="kt-popup-main-switch"
              checked={translationEnabled}
              disabled={
                !canTranslatePage ||
                translationTogglePending ||
                pageSwitch === PAGE_SWITCH.PAUSED
              }
              onChange={(_event, checked) => void handleTransToggle(checked)}
              onClick={(event) => event.stopPropagation()}
              inputProps={{
                "aria-label": i18n("popup_translate_page"),
                "aria-busy": translationTogglePending || heroBusy,
              }}
            />
            {heroBusy && <span className="kt-popup-hero__progress" />}
          </div>

          {canTranslatePage && missingApiKey && services.length > 0 && (
            <ApiKeyEmptyState
              className="kt-popup-key-empty"
              messageKey="missing_api_key_empty"
            />
          )}

          {canTranslatePage && (
            <div className="kt-popup-surface kt-popup-controls">
              <div className="kt-popup-language-row">
                <div className="kt-popup-language">
                  <span className="kt-popup-field-label" id={fromLangLabelId}>
                    {i18n("from_lang")}
                  </span>
                  <CompactLanguageSelect
                    labelId={fromLangLabelId}
                    value={fromLang}
                    ariaLabel={i18n("from_lang")}
                    options={OPT_LANGS_FROM}
                    onChange={(nextLang) => putRuleValue("fromLang", nextLang)}
                  />
                </div>
                <IconButton
                  className="kt-popup-swap"
                  disabled={isAutoSource}
                  title={i18n("swap_languages")}
                  aria-label={i18n("swap_languages")}
                  onClick={handleSwapLanguages}
                >
                  <SwapHorizRoundedIcon fontSize="small" />
                </IconButton>
                <div className="kt-popup-language">
                  <span className="kt-popup-field-label" id={toLangLabelId}>
                    {i18n("to_lang")}
                  </span>
                  <CompactLanguageSelect
                    labelId={toLangLabelId}
                    value={toLang}
                    ariaLabel={i18n("to_lang")}
                    options={OPT_LANGS_TO}
                    onChange={(nextLang) => putRuleValue("toLang", nextLang)}
                  />
                </div>
              </div>

              <div className="kt-popup-display-row">
                <PopupSegmented
                  ariaLabel={i18n("fab_translation_mode")}
                  value={transOnly === "true" ? "true" : "false"}
                  options={displayModeOptions}
                  onChange={(nextMode) => putRuleValue("transOnly", nextMode)}
                />
                <M3Select
                  compact
                  value={textStyle}
                  ariaLabel={i18n("text_style")}
                  options={groupedStyleOptions}
                  onChange={(nextStyle) => putRuleValue("textStyle", nextStyle)}
                />
              </div>

              <div className="kt-popup-services-block">
                <div className="kt-popup-section-label">
                  {i18n("translate_service")}
                </div>
                {services.length === 0 ? (
                  <ApiKeyEmptyState
                    className="kt-popup-key-empty"
                    messageKey="fab_no_keyed_provider"
                  />
                ) : (
                  <div
                    className={`kt-popup-services ${
                      showAllServices ? "kt-popup-services--open" : ""
                    }`}
                  >
                    {visibleServices.map((service) => (
                      <button
                        type="button"
                        className="kt-popup-service"
                        aria-pressed={service.key === apiSlug}
                        key={service.key}
                        onClick={() => handleSelectService(service.key)}
                      >
                        <ApiProviderIcon
                          apiType={service.type}
                          size={20}
                          imageSize={14}
                          className="kt-service-logo"
                          lightSurface
                        />
                        <span className="kt-popup-service__name">
                          {service.name}
                        </span>
                      </button>
                    ))}
                    {services.length > COLLAPSED_SERVICE_LIMIT && (
                      <button
                        type="button"
                        className={`kt-popup-service kt-popup-more-service ${
                          showAllServices ? "kt-popup-more-service--open" : ""
                        }`}
                        aria-label={serviceDisclosureLabel}
                        aria-expanded={showAllServices}
                        title={serviceDisclosureLabel}
                        onClick={() =>
                          setShowAllServices((current) => !current)
                        }
                      >
                        {showAllServices
                          ? i18n("popup_collapse")
                          : `+${services.length - visibleServices.length}`}
                        <ExpandMoreRoundedIcon aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
                {supportsModel && (
                  <div className="kt-popup-model-row">
                    <span className="kt-popup-model-label" id={modelSelectId}>
                      {i18n("fab_model")}
                    </span>
                    <M3Select
                      compact
                      ariaLabelledBy={modelSelectId}
                      ariaLabel={i18n("fab_model")}
                      placeholder={i18n("fab_model")}
                      searchable={modelOptions.length > 8}
                      searchPlaceholder={i18n("search_placeholder")}
                      emptyText={i18n("no_options_found")}
                      value={
                        modelOptions.includes(selectedModel)
                          ? selectedModel
                          : ""
                      }
                      options={modelOptions.map((model) => ({
                        value: model,
                        label: model,
                      }))}
                      onChange={(nextModel) => handleSelectModel(nextModel)}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {domainOptions.length > 0 && (
            <div className="kt-popup-surface kt-popup-site">
              <div className="kt-popup-site__top">
                <span className="kt-popup-site__label">
                  {i18n("popup_current_site")}
                </span>
                <M3Select
                  compact
                  ariaLabel={i18n("domain")}
                  value={selectedDomain}
                  options={domainOptions.map((domain) => ({
                    value: domain,
                    label: truncateMiddle(domain),
                    keywords: domain,
                  }))}
                  onChange={(nextDomain) => setSelectedDomain(nextDomain)}
                />
              </div>
              {canTranslatePage && (
                <>
                  {sitePolicyError && (
                    <p className="kt-popup-site-policy__error" role="alert">
                      {sitePolicyError}
                    </p>
                  )}
                  <PopupSegmented
                    className="kt-popup-segmented--3 kt-popup-policy-modes"
                    ariaLabel={i18n("site_trans_policy")}
                    disabled={rulesLoading}
                    busy={rulesLoading}
                    value={siteTransOpen}
                    options={sitePolicyOptions}
                    onChange={(nextPolicy) =>
                      void handleSelectSitePolicy(nextPolicy)
                    }
                  />
                </>
              )}
              <div className="kt-popup-site__actions">
                <Button
                  className="kt-popup-site__save-btn"
                  variant="text"
                  color="primary"
                  onClick={handleSaveRule}
                  disabled={!canTranslatePage}
                >
                  {i18n("save_rule")}
                </Button>
                <Button
                  variant="text"
                  color="error"
                  onClick={handleAddToBlacklist}
                >
                  {i18n("add_to_blacklist")}
                </Button>
              </div>
              {canTranslatePage && (
                <div className="kt-popup-site__fab-row">
                  <button
                    type="button"
                    className="kt-popup-site__fab-btn"
                    disabled={fabLoading || !fabPageReady}
                    onClick={() => void handleToggleSiteFab()}
                  >
                    {i18n(
                      isCurrentSiteFabVisible
                        ? "popup_fab_hide_site"
                        : "popup_fab_show_site"
                    )}
                  </button>
                </div>
              )}
              {(selectionBlockedOnSite || inputBlockedOnSite) && (
                <div className="kt-popup-site__restore-row">
                  {selectionBlockedOnSite && (
                    <button
                      type="button"
                      className="kt-popup-site__restore-btn"
                      onClick={() =>
                        void handleRestoreBlockedFeature("tranboxSetting")
                      }
                    >
                      {i18n("popup_reenable_selection")}
                    </button>
                  )}
                  {inputBlockedOnSite && (
                    <button
                      type="button"
                      className="kt-popup-site__restore-btn"
                      onClick={() =>
                        void handleRestoreBlockedFeature("inputRule")
                      }
                    >
                      {i18n("popup_reenable_input")}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="kt-popup-disclosure-row">
        <button
          type="button"
          className="kt-popup-disclosure"
          aria-expanded={showAdvanced}
          aria-controls={advancedPanelId}
          onClick={() => setShowAdvanced((current) => !current)}
        >
          {i18n("popup_advanced_options")}
          <ExpandMoreRoundedIcon aria-hidden="true" />
        </button>
      </div>

      <ExpandInFlow id={advancedPanelId} open={showAdvanced}>
        <div className="kt-popup-surface kt-popup-advanced">
          <div className="kt-popup-quick-toggles">
            <div className="kt-popup-section-label">
              {i18n("quick_toggles")}
            </div>
            <div className="kt-popup-quick-toggles__list">
              <label
                className="kt-popup-toggle-row"
                htmlFor={fabGlobalSwitchId}
              >
                <span className="kt-popup-toggle-row__label">
                  {i18n("fab_global_switch")}
                </span>
                <Switch
                  id={fabGlobalSwitchId}
                  size="small"
                  checked={!fabLoading && !fabData?.isHide}
                  disabled={fabLoading || !fabPageReady}
                  onChange={(_event, checked) =>
                    void handleToggleGlobalFab(checked)
                  }
                  inputProps={{ "aria-label": i18n("fab_global_switch") }}
                />
              </label>
              <label
                className="kt-popup-toggle-row"
                htmlFor={selectionSwitchId}
              >
                <span className="kt-popup-toggle-row__label">
                  {i18n("selection_translate")}
                </span>
                <Switch
                  id={selectionSwitchId}
                  size="small"
                  checked={selectionTranslateOpen}
                  onChange={(_event, checked) =>
                    void handleToggleSelectionTranslate(checked)
                  }
                  inputProps={{ "aria-label": i18n("selection_translate") }}
                />
              </label>
              <label className="kt-popup-toggle-row" htmlFor={inputDotSwitchId}>
                <span className="kt-popup-toggle-row__label">
                  {i18n("input_dot_switch")}
                </span>
                <Switch
                  id={inputDotSwitchId}
                  size="small"
                  checked={inputDotVisible}
                  onChange={(_event, checked) =>
                    void handleToggleInputDot(checked)
                  }
                  inputProps={{ "aria-label": i18n("input_dot_switch") }}
                />
              </label>
            </div>
          </div>
          {canTranslatePage && (
            <div className="kt-popup-advanced-grid">
              {advancedRows.map(([name, label, tooltip, checked]) => {
                const rowId = `${advancedPanelId}-${name}`;
                return (
                  <label
                    className="kt-popup-advanced-row"
                    htmlFor={rowId}
                    key={name}
                  >
                    <span className="kt-popup-advanced-row__label">
                      <span>{label}</span>
                      <PopupHelpTooltip title={tooltip} label={label} />
                    </span>
                    <Switch
                      id={rowId}
                      size="small"
                      checked={checked}
                      onChange={(event) =>
                        putRuleValue(
                          name,
                          event.target.checked ? "true" : "false"
                        )
                      }
                      inputProps={{ "aria-label": label }}
                    />
                  </label>
                );
              })}
            </div>
          )}
          <div className="kt-popup-advanced-tools">
            {canEditRule && (
              <Button
                variant="text"
                startIcon={<EditRoundedIcon />}
                onClick={handleOpenRuleEditor}
              >
                {i18n("rule_editor_open")}
              </Button>
            )}
            <Button
              variant="text"
              startIcon={<DeleteSweepRoundedIcon />}
              onClick={handleClearCache}
              aria-label={i18n("clear_cache")}
            >
              {i18n("clear_cache")}
            </Button>
          </div>
        </div>
      </ExpandInFlow>

      <Snackbar
        key={snackbar.id}
        open={snackbar.open}
        autoHideDuration={2200}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        onClose={(_, reason) => {
          if (reason === "clickaway") return;
          setSnackbar((current) => ({ ...current, open: false }));
        }}
      >
        <Alert
          severity={snackbar.severity}
          variant="filled"
          onClose={() =>
            setSnackbar((current) => ({ ...current, open: false }))
          }
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </section>
  );
}
