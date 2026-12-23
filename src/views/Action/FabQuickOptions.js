import { useEffect, useMemo, useRef, useState } from "react";
import {
  MSG_TRANS_PUTRULE,
  MSG_TRANS_SET_MODEL,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  OPT_STYLE_NONE,
} from "../../config";
import { OPT_STYLE_FUN } from "../../config/styles";
import { getPresetModels } from "../../config/presetModels";
import { useI18n } from "../../hooks/I18n";
import { useRules } from "../../hooks/Rules";
import { useSetting } from "../../hooks/Setting";
import { useAllTextStyles } from "../../hooks/CustomStyles";
import {
  apiSupportsModel,
  getApiDisplayName,
  uniqueModels,
  useApiModelCatalog,
} from "../../hooks/Api";
import ApiKeyEmptyState from "../../components/ApiKeyEmptyState";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import M3Select from "../../components/M3Select";
import { configuredByokApis, isMissingRequiredApiKey } from "../../libs/apiKey";
import { formatLanguageOptionName } from "../../libs/language";
import { kissLog } from "../../libs/log";
import { truncateMiddle } from "../../libs/url";
import {
  readSiteTransOpen,
  SITE_TRANS_OPEN,
  siteRulePattern,
  SITE_TRANS_OPEN_OPTIONS,
  writeSiteApiSlug,
  writeSiteTransOpen,
} from "./sitePolicy";

const FUN_STYLE_SET = new Set(OPT_STYLE_FUN);

/**
 * 悬浮按钮快捷菜单选项（全部使用 Shadow-DOM 安全 M3Select 与分段控件，失败回滚提示原因）。
 */
export default function FabQuickOptions({
  pageRule,
  processActions,
  onPageRule,
  onHideOnSite,
  onOpenSettings,
}) {
  const i18n = useI18n();
  const { setting, updateSetting } = useSetting();
  const { list: rules = [], isLoading: rulesLoading } = useRules();
  const { allTextStyles } = useAllTextStyles();
  const rule = pageRule;
  const [modelOverride, setModelOverride] = useState(null);
  const [siteDraft, setSiteDraft] = useState(null);
  const [actionError, setActionError] = useState("");
  const modeButtonRefs = useRef([]);
  const siteButtonRefs = useRef([]);
  const href = window.location.href;
  const sitePattern = siteRulePattern(href, rules);
  const storedSiteTransOpen = useMemo(() => {
    try {
      return readSiteTransOpen(href, rules, sitePattern);
    } catch (error) {
      kissLog("read site transOpen", error);
      return SITE_TRANS_OPEN.FOLLOW_GLOBAL;
    }
  }, [href, rules, sitePattern]);
  const siteTransOpen = siteDraft ?? storedSiteTransOpen;

  const configuredApis = useMemo(
    () => configuredByokApis(setting?.transApis),
    [setting?.transApis]
  );
  const activeApi = useMemo(
    () =>
      (setting?.transApis || []).find((api) => api.apiSlug === rule?.apiSlug) ||
      null,
    [rule?.apiSlug, setting?.transApis]
  );
  const missingCurrentKey = isMissingRequiredApiKey(activeApi);
  const supportsModel = apiSupportsModel(activeApi);
  const catalogModels = useApiModelCatalog(activeApi, {
    enabled: supportsModel,
  });
  const selectedModel = modelOverride ?? activeApi?.model ?? "";
  const modelOptions = useMemo(
    () =>
      uniqueModels([
        selectedModel,
        ...getPresetModels(activeApi?.apiType),
        ...catalogModels,
      ]),
    [activeApi?.apiType, catalogModels, selectedModel]
  );
  const currentTextStyle = rule?.textStyle || OPT_STYLE_NONE;
  const styleOptions = useMemo(() => {
    const base =
      currentTextStyle &&
      !allTextStyles.some((item) => item.styleSlug === currentTextStyle)
        ? [
            { styleSlug: currentTextStyle, styleName: currentTextStyle },
            ...allTextStyles,
          ]
        : allTextStyles;
    return base.map((style) => ({
      value: style.styleSlug,
      label: style.styleName || style.styleSlug,
      group: FUN_STYLE_SET.has(style.styleSlug)
        ? i18n("style_group_fun")
        : i18n("style_group_recommended"),
    }));
  }, [allTextStyles, currentTextStyle, i18n]);

  useEffect(() => {
    setModelOverride(null);
  }, [rule?.apiSlug, activeApi?.model]);

  useEffect(() => {
    setSiteDraft(null);
  }, [storedSiteTransOpen, href]);

  const reportFailure = (error) => {
    kissLog("fab quick option error", error);
    setActionError(i18n("error_got_some_wrong"));
  };

  const selectSiteTransOpen = (next) => {
    if (!sitePattern || rulesLoading || next === siteTransOpen) return;
    setActionError("");
    setSiteDraft(next);
    const persist = writeSiteTransOpen(href, next, rules);
    void Promise.resolve(persist)
      .then((response) => {
        if (response?.error) throw new Error(response.error);
      })
      .catch((error) => {
        setSiteDraft(null);
        reportFailure(error);
      });
  };

  const showSite = Boolean(sitePattern) && !rulesLoading;
  if (!rule && !showSite) return null;

  const translationOnly = rule?.transOnly === "true";
  const setTranslationOnly = (enabled) => {
    if (enabled === translationOnly) return;
    setActionError("");
    const previous = rule?.transOnly;
    const transOnly = enabled ? "true" : "false";
    onPageRule?.((current) => ({ ...current, transOnly }));
    void Promise.resolve(
      processActions?.({ action: MSG_TRANS_PUTRULE, args: { transOnly } })
    )
      .then((response) => {
        if (response?.error) throw new Error(response.error);
      })
      .catch((error) => {
        onPageRule?.((current) => ({ ...current, transOnly: previous }));
        reportFailure(error);
      });
  };

  const applyModel = (model) => {
    if (!model || model === selectedModel || !activeApi) return;
    setActionError("");
    const previous = selectedModel;
    setModelOverride(model);
    void (async () => {
      let pageUpdated = false;
      try {
        const response = await processActions?.({
          action: MSG_TRANS_SET_MODEL,
          args: { apiSlug: activeApi.apiSlug, model },
        });
        if (response?.error) throw new Error(response.error);
        pageUpdated = true;
        await updateSetting?.((prev) => ({
          ...prev,
          transApis: (prev?.transApis || []).map((api) =>
            api.apiSlug === activeApi.apiSlug ? { ...api, model } : api
          ),
        }));
      } catch (error) {
        setModelOverride(previous);
        if (pageUpdated && previous) {
          void Promise.resolve(
            processActions?.({
              action: MSG_TRANS_SET_MODEL,
              args: { apiSlug: activeApi.apiSlug, model: previous },
            })
          ).catch(() => {});
        }
        reportFailure(error);
      }
    })();
  };

  const applyService = (apiSlug) => {
    if (!apiSlug || apiSlug === rule?.apiSlug) return;
    setActionError("");
    const previous = rule?.apiSlug;
    onPageRule?.((current) => ({ ...current, apiSlug }));
    void (async () => {
      try {
        const response = await processActions?.({
          action: MSG_TRANS_PUTRULE,
          args: { apiSlug },
        });
        if (response?.error) throw new Error(response.error);
        const saved = await writeSiteApiSlug(href, apiSlug);
        if (saved?.error) throw new Error(saved.error);
      } catch (error) {
        onPageRule?.((current) =>
          current?.apiSlug === apiSlug
            ? { ...current, apiSlug: previous }
            : current
        );
        if (previous) {
          void processActions?.({
            action: MSG_TRANS_PUTRULE,
            args: { apiSlug: previous },
          });
        }
        reportFailure(error);
      }
    })();
  };

  const applyToLang = (toLang) => {
    if (!toLang || toLang === rule?.toLang) return;
    setActionError("");
    const previous = rule?.toLang;
    onPageRule?.((current) => ({ ...current, toLang }));
    void Promise.resolve(
      processActions?.({ action: MSG_TRANS_PUTRULE, args: { toLang } })
    )
      .then((response) => {
        if (response?.error) throw new Error(response.error);
      })
      .catch((error) => {
        onPageRule?.((current) => ({ ...current, toLang: previous }));
        reportFailure(error);
      });
  };

  const toLang = rule?.toLang || "";
  const toLangOptions =
    toLang && !OPT_LANGS_TO.some(([code]) => code === toLang)
      ? [[toLang, toLang], ...OPT_LANGS_TO]
      : OPT_LANGS_TO;

  const applyTextStyle = (textStyle) => {
    if (!textStyle || textStyle === currentTextStyle) return;
    setActionError("");
    const previous = rule?.textStyle;
    onPageRule?.((current) => ({ ...current, textStyle }));
    void Promise.resolve(
      processActions?.({ action: MSG_TRANS_PUTRULE, args: { textStyle } })
    )
      .then((response) => {
        if (response?.error) throw new Error(response.error);
      })
      .catch((error) => {
        onPageRule?.((current) => ({ ...current, textStyle: previous }));
        reportFailure(error);
      });
  };

  const hasConfiguredCurrentApi = Boolean(
    rule?.apiSlug && configuredApis.some((api) => api.apiSlug === rule.apiSlug)
  );
  const serviceOptions = [
    ...(rule?.apiSlug && !hasConfiguredCurrentApi
      ? [
          {
            value: rule.apiSlug,
            label: `${activeApi ? getApiDisplayName(activeApi) : rule.apiSlug} (${i18n("unavailable_option")})`,
            icon: activeApi ? (
              <ApiProviderIcon apiType={activeApi.apiType} size={15} disabled />
            ) : null,
            disabled: true,
          },
        ]
      : []),
    ...configuredApis.map((api) => ({
      value: api.apiSlug,
      label: getApiDisplayName(api),
      icon: <ApiProviderIcon apiType={api.apiType} size={15} />,
    })),
  ];

  const modeOptions = [
    { value: false, label: i18n("fab_bilingual") },
    { value: true, label: i18n("show_only_translations") },
  ];

  const handleModeKeyDown = (event, index) => {
    let nextIndex;
    if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = modeOptions.length - 1;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % modeOptions.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + modeOptions.length) % modeOptions.length;
    } else {
      return;
    }
    event.preventDefault();
    modeButtonRefs.current[nextIndex]?.focus();
    setTranslationOnly(modeOptions[nextIndex].value);
  };

  const selectedSiteIndex = SITE_TRANS_OPEN_OPTIONS.findIndex(
    ({ value }) => value === siteTransOpen
  );
  const tabbableSiteIndex = selectedSiteIndex >= 0 ? selectedSiteIndex : 0;

  const handleSitePolicyKeyDown = (event, index) => {
    if (rulesLoading || !sitePattern) return;
    let nextIndex;
    if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SITE_TRANS_OPEN_OPTIONS.length - 1;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % SITE_TRANS_OPEN_OPTIONS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex =
        (index - 1 + SITE_TRANS_OPEN_OPTIONS.length) %
        SITE_TRANS_OPEN_OPTIONS.length;
    } else {
      return;
    }
    event.preventDefault();
    siteButtonRefs.current[nextIndex]?.focus();
    selectSiteTransOpen(SITE_TRANS_OPEN_OPTIONS[nextIndex].value);
  };

  return (
    <div className="kt-content-fab-menu__options">
      {rule && (
        <div className="kt-content-fab-menu__row kt-content-fab-menu__row--stacked">
          <div
            className="kt-fab-segmented"
            role="radiogroup"
            aria-label={i18n("fab_translation_mode")}
          >
            {modeOptions.map((option, index) => {
              const checked = translationOnly === option.value;
              return (
                <button
                  key={option.label}
                  ref={(element) => {
                    modeButtonRefs.current[index] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  className={`kt-fab-segmented__item${
                    checked ? " kt-fab-segmented__item--active" : ""
                  }`}
                  onClick={() => setTranslationOnly(option.value)}
                  onKeyDown={(event) => handleModeKeyDown(event, index)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showSite && (
        <div className="kt-content-fab-menu__row kt-content-fab-menu__row--stacked">
          <div className="kt-content-fab-menu__row-head">
            <span
              className="kt-content-fab-menu__row-label"
              id="kt-site-trans-open-label"
            >
              {i18n("popup_current_site")}
            </span>
            <span
              className="kt-content-fab-menu__site-domain"
              id="kt-site-trans-open-domain"
              title={sitePattern}
            >
              {truncateMiddle(sitePattern, 28)}
            </span>
          </div>
          <div
            className="kt-fab-segmented kt-fab-segmented--3"
            role="radiogroup"
            aria-labelledby="kt-site-trans-open-label kt-site-trans-open-domain"
          >
            {SITE_TRANS_OPEN_OPTIONS.map(({ value, labelKey }, index) => {
              const checked = siteTransOpen === value;
              return (
                <button
                  key={value}
                  ref={(element) => {
                    siteButtonRefs.current[index] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  tabIndex={index === tabbableSiteIndex ? 0 : -1}
                  disabled={rulesLoading}
                  className={`kt-fab-segmented__item${
                    checked ? " kt-fab-segmented__item--active" : ""
                  }`}
                  onClick={() => selectSiteTransOpen(value)}
                  onKeyDown={(event) => handleSitePolicyKeyDown(event, index)}
                >
                  {i18n(labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {rule && (
        <div className="kt-content-fab-menu__service-field">
          {configuredApis.length > 0 ? (
            <div className="kt-content-fab-menu__row">
              <span
                className="kt-content-fab-menu__row-label"
                id="kt-fab-service-label"
              >
                {i18n("translate_service")}
              </span>
              <M3Select
                compact
                ariaLabelledBy="kt-fab-service-label"
                ariaLabel={i18n("translate_service")}
                value={rule.apiSlug || ""}
                options={serviceOptions}
                onChange={applyService}
              />
            </div>
          ) : (
            <span
              className="kt-content-fab-menu__row-label"
              id="kt-fab-service-label"
            >
              {i18n("translate_service")}
            </span>
          )}
          {configuredApis.length === 0 ? (
            <ApiKeyEmptyState
              className="kt-content-fab-menu__empty"
              messageKey={
                missingCurrentKey
                  ? "missing_api_key_empty"
                  : "fab_no_keyed_provider"
              }
            />
          ) : (
            missingCurrentKey && (
              <ApiKeyEmptyState
                className="kt-content-fab-menu__empty"
                messageKey="missing_api_key_empty"
              />
            )
          )}
        </div>
      )}

      {rule && supportsModel && (
        <div className="kt-content-fab-menu__row">
          <span
            className="kt-content-fab-menu__row-label"
            id="kt-fab-model-label"
          >
            {i18n("fab_model")}
          </span>
          <M3Select
            compact
            ariaLabelledBy="kt-fab-model-label"
            ariaLabel={i18n("fab_model")}
            placeholder={i18n("fab_model")}
            searchable={modelOptions.length > 8}
            searchPlaceholder={i18n("search_placeholder")}
            emptyText={i18n("no_options_found")}
            value={modelOptions.includes(selectedModel) ? selectedModel : ""}
            options={modelOptions.map((model) => ({
              value: model,
              label: model,
            }))}
            onChange={applyModel}
          />
        </div>
      )}

      {rule && (
        <div className="kt-content-fab-menu__row">
          <span
            className="kt-content-fab-menu__row-label"
            id="kt-fab-lang-label"
          >
            {i18n("to_lang")}
          </span>
          <M3Select
            compact
            searchable
            searchPlaceholder={i18n("search_placeholder")}
            emptyText={i18n("no_options_found")}
            ariaLabelledBy="kt-fab-lang-label"
            ariaLabel={i18n("to_lang")}
            value={
              toLangOptions.some(([code]) => code === toLang) ? toLang : ""
            }
            options={toLangOptions.map(([code, name]) => ({
              value: code,
              label: String(name || code).split(" - ")[0],
              keywords: formatLanguageOptionName(name),
            }))}
            onChange={applyToLang}
          />
        </div>
      )}

      {rule && (
        <div className="kt-content-fab-menu__row">
          <span
            className="kt-content-fab-menu__row-label"
            id="kt-fab-style-label"
          >
            {i18n("text_style")}
          </span>
          <M3Select
            compact
            ariaLabelledBy="kt-fab-style-label"
            ariaLabel={i18n("text_style")}
            value={currentTextStyle}
            options={styleOptions}
            onChange={applyTextStyle}
          />
        </div>
      )}

      {actionError && (
        <p className="kt-content-fab-menu__error" role="alert">
          {actionError}
        </p>
      )}

      {(onHideOnSite || onOpenSettings) && (
        <div className="kt-content-fab-menu__footer">
          {onHideOnSite && (
            <button
              type="button"
              className="kt-content-fab-menu__hide-fab"
              title={i18n("hide_fab_on_site")}
              onClick={onHideOnSite}
            >
              {i18n("hide_fab_on_site")}
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              className="kt-content-fab-menu__hide-fab"
              title={i18n("open_setting")}
              onClick={onOpenSettings}
            >
              {i18n("open_setting")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
