import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Button from "@mui/material/Button";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import Box from "@mui/material/Box";
import ExpandInFlow from "../../components/ExpandInFlow";
import IconButton from "@mui/material/IconButton";
import DoneRoundedIcon from "@mui/icons-material/DoneRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ContentPasteRoundedIcon from "@mui/icons-material/ContentPasteRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import M3Select from "../../components/M3Select";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import { useI18n } from "../../hooks/I18n";
import {
  OPT_LANGS_FROM_REVERSED as OPT_LANGS_FROM,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  OPT_DICT_MAP,
  OPT_SUG_MAP,
  API_SPE_TYPES,
  getApiDisplayName,
  PROMPT_CATEGORY_DICTIONARY,
  PROMPT_MODE_FOLLOW_API,
  findPromptBySlug,
} from "../../config";
import {
  useId,
  useState,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import TranCont from "./TranCont";
import DictCont from "./DictCont";
import AiDictCont from "./AiDictCont";
import SugCont from "./SugCont";
import CopyBtn from "./CopyBtn";
import Zdic from "./Zdic";
import { isValidWord, isSingleChineseChar } from "../../libs/utils";
import { kissLog } from "../../libs/log";
import { tryDetectLang } from "../../libs/detect";
import {
  formatLanguageOptionName,
  isSameTranslationLanguage,
} from "../../libs/language";
import { isShadowHostMoving } from "../../libs/shadowHost";
import { openOptionsApisPage } from "../../libs/optionsEntry";

const getPrimaryLanguageName = (formattedName) =>
  String(formattedName || "").split(" - ")[0] || formattedName;

// Treat whitespace-only prompts as unconfigured.
const hasPrompt = (value) => typeof value === "string" && Boolean(value.trim());

const resolveActiveApiSlugs = (apiSlugs, optApis) => {
  if (apiSlugs === undefined || apiSlugs === null) {
    return optApis.slice(0, 1).map((api) => api.key);
  }

  const validSlugs = new Set(optApis.map((api) => api.key));
  return apiSlugs.filter((slug) => validSlugs.has(slug));
};

/**
 * Translation form with language and service choices, dictionaries, detection, and text input.
 */
export default function TranForm({
  text,
  setText,
  apiSlugs: initApiSlugs,
  fromLang: initFromLang,
  toLang: initToLang,
  toLang2,
  transApis,
  simpleStyle = false,
  langDetector = "-",
  translateVariants = true,
  parseLatex = false,
  enDict = "-",
  enSug = "-",
  aiDictApiSlug = "-",
  aiDictPromptSlug = PROMPT_MODE_FOLLOW_API,
  prompts = [],
  selectionContext = "",
  autoFocusInput = true,
  syncExternalTextWhileEditing = false,
}) {
  const i18n = useI18n();
  const dictionaryTabsId = useId();
  const defaultDictionaryTabId = `${dictionaryTabsId}-default-tab`;
  const defaultDictionaryPanelId = `${dictionaryTabsId}-default-panel`;
  const aiDictionaryTabId = `${dictionaryTabsId}-ai-tab`;
  const aiDictionaryPanelId = `${dictionaryTabsId}-ai-panel`;

  // Keep the draft while focus moves between source and result controls.
  const [editMode, setEditMode] = useState(false);
  // Keep draft input until blur or submission updates the outer text state.
  const [editText, setEditText] = useState(text);
  const editTextRef = useRef(editText);
  const [requestRevision, setRequestRevision] = useState(0);
  const [apiSlugs, setApiSlugs] = useState(initApiSlugs);
  const [hasUserChangedApiSlugs, setHasUserChangedApiSlugs] = useState(false);
  const [fromLang, setFromLang] = useState(initFromLang);
  const [toLang, setToLang] = useState(initToLang);
  const [dictTab, setDictTab] = useState("default");
  const [visitedAiDictText, setVisitedAiDictText] = useState("");
  const hasUserChangedDictTabRef = useRef(false);
  // Bind detection results to their input and detector to ignore stale requests.
  const [detection, setDetection] = useState({
    key: "",
    lang: "",
    loading: false,
  });
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const focusedTextControlRef = useRef(null);
  const previousSimpleStyleRef = useRef(simpleStyle);

  const detectionKey = useMemo(
    () => `${langDetector}\u0000${text}`,
    [langDetector, text]
  );
  const hasCurrentDetection = detection.key === detectionKey;
  const deLang = hasCurrentDetection ? detection.lang : "";
  const deLoading =
    Boolean(text.trim()) && (!hasCurrentDetection || detection.loading);

  // Focus the input at the end of its text when autofocus is enabled.
  // autoFocusInput may become true after asynchronous initialization.
  useEffect(() => {
    const expanded = previousSimpleStyleRef.current && !simpleStyle;
    previousSimpleStyleRef.current = simpleStyle;
    if (simpleStyle || (!autoFocusInput && !expanded)) return;

    const input = inputRef.current;
    if (!input) return;

    input.focus();

    const len = input.value.length;
    input.setSelectionRange(len, len);
  }, [autoFocusInput, simpleStyle]);

  // Synchronize the selected APIs from the outer state.
  useEffect(() => {
    if (!hasUserChangedApiSlugs) {
      setApiSlugs(initApiSlugs);
    }
  }, [initApiSlugs, hasUserChangedApiSlugs]);

  useLayoutEffect(() => {
    editTextRef.current = editText;
  }, [editText]);

  // Commit external replacements before removed-control observers can submit a
  // draft from the same render. Hosts opt in for clipboard and selection updates.
  useLayoutEffect(() => {
    if (syncExternalTextWhileEditing || !editMode) {
      editTextRef.current = text;
      setEditText(text);
    }
  }, [text, editMode, syncExternalTextWhileEditing]);

  // Detect the language asynchronously when text or settings change.
  useEffect(() => {
    let active = true;
    if (!text.trim()) {
      setDetection({ key: detectionKey, lang: "", loading: false });
      return () => {
        active = false;
      };
    }

    setDetection({ key: detectionKey, lang: "", loading: true });
    void (async () => {
      try {
        const detectedLang = await tryDetectLang(text, langDetector);
        if (active) {
          setDetection({
            key: detectionKey,
            lang: detectedLang || "",
            loading: false,
          });
        }
      } catch (err) {
        if (active) {
          kissLog("tranbox: detect lang", err);
          setDetection({ key: detectionKey, lang: "", loading: false });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [text, langDetector, detectionKey]);

  // Paste clipboard text into the translation input.
  const handlePaste = async () => {
    try {
      const pastedText = (await navigator.clipboard.readText()).trim();
      // Pasting replaces the draft even while focus stays in the text controls.
      setEditText(pastedText);
      setText(pastedText);
    } catch (err) {
      //
    }
  };

  // Use the secondary target when the detected source matches the primary target.
  const realToLang = useMemo(() => {
    if (
      fromLang === "auto" &&
      toLang !== toLang2 &&
      toLang2 !== "-" &&
      isSameTranslationLanguage(deLang, toLang, translateVariants)
    ) {
      return toLang2;
    }

    return toLang;
  }, [fromLang, toLang, toLang2, deLang, translateVariants]);

  // Keep only enabled translation providers.
  const optApis = useMemo(() => {
    const seen = new Set();
    return transApis
      .filter((api) => !api.isDisabled)
      .map((api) => ({
        key: api.apiSlug,
        name: getApiDisplayName(api),
        apiType: api.apiType,
      }))
      .filter((item) => {
        if (seen.has(item.key)) return false;
        seen.add(item.key);
        return true;
      });
  }, [transApis]);

  const serviceOptions = useMemo(
    () =>
      optApis.map((api) => ({
        value: api.key,
        label: api.name,
        icon: (
          <ApiProviderIcon apiType={api.apiType} size={15} imageSize={13} />
        ),
        keywords: `${api.name} ${api.apiType || ""}`,
      })),
    [optApis]
  );

  const fromLangOptions = useMemo(
    () =>
      OPT_LANGS_FROM.map(([lang, name]) => {
        const formatted =
          lang === "auto"
            ? i18n("auto_detect")
            : formatLanguageOptionName(name);
        return {
          value: lang,
          label: formatted,
          keywords: `${lang} ${name || ""} ${formatted}`,
        };
      }),
    [i18n]
  );

  const toLangOptions = useMemo(
    () =>
      OPT_LANGS_TO.map(([lang, name]) => {
        const formatted = formatLanguageOptionName(name);
        return {
          value: lang,
          label: formatted,
          keywords: `${lang} ${name || ""} ${formatted}`,
        };
      }),
    []
  );

  const isWord = useMemo(() => isValidWord(text), [text]);
  const isSingleLookup = isWord || isSingleChineseChar(text);
  const isAutoSource = !fromLang || fromLang === "auto";
  const canSwapLanguages = Boolean(
    !isAutoSource || (deLang && deLang !== realToLang)
  );
  // 绑定到当前查询词，文本变化时同步收起且首帧不挂载折叠译文，避免触发多余付费请求。
  const [expandedWordTransText, setExpandedWordTransText] = useState("");
  const wordTransExpanded = Boolean(text) && expandedWordTransText === text;
  const wordTransPanelId = `${dictionaryTabsId}-word-trans-panel`;

  useEffect(() => {
    setExpandedWordTransText((prev) => (prev && prev !== text ? "" : prev));
  }, [text]);

  const handleSwapLanguages = () => {
    if (!canSwapLanguages) return;
    const effectiveFrom = isAutoSource ? deLang : fromLang;
    if (!effectiveFrom) return;
    setFromLang(realToLang);
    setToLang(effectiveFrom);
  };

  const activeApiSlugs = useMemo(
    () => resolveActiveApiSlugs(apiSlugs, optApis),
    [apiSlugs, optApis]
  );

  // Use Bing/Youdao for English words and Zdic for single Chinese characters.
  const defaultDictAvailable =
    (isWord && OPT_DICT_MAP.has(enDict)) || isSingleChineseChar(text);
  const aiDictApiSetting = useMemo(() => {
    if (!aiDictApiSlug || aiDictApiSlug === "-") {
      return null;
    }

    // Stored slugs can outlive changes to API availability, API type, or prompt category.
    // Recheck eligibility to avoid sending dictionary prompts to a non-AI endpoint.
    const apiSetting = transApis.find(
      (api) =>
        api.apiSlug === aiDictApiSlug &&
        !api.isDisabled &&
        API_SPE_TYPES.ai.has(api.apiType)
    );
    if (!apiSetting) {
      return null;
    }

    // Following the API requires a resolved, nonblank dictPrompt.
    // Empty prompts would create a billed request without useful instructions.
    if (aiDictPromptSlug === PROMPT_MODE_FOLLOW_API) {
      return hasPrompt(apiSetting.dictPrompt) ? apiSetting : null;
    }

    // Override the API's dictionary prompt with the selected global prompt.
    const prompt = findPromptBySlug(prompts, aiDictPromptSlug);
    if (
      !prompt ||
      prompt.category !== PROMPT_CATEGORY_DICTIONARY ||
      !hasPrompt(prompt.systemPrompt)
    ) {
      return null;
    }

    return {
      ...apiSetting,
      dictPromptSlug: prompt.slug,
      dictPrompt: prompt.systemPrompt,
      dictUserPrompt: prompt.userPrompt,
    };
  }, [aiDictApiSlug, aiDictPromptSlug, prompts, transApis]);
  const aiDictAvailable = Boolean(text?.trim() && aiDictApiSetting);

  useEffect(() => {
    if (hasUserChangedDictTabRef.current) {
      return;
    }

    // Prefer the faster default dictionary when available, otherwise select the AI dictionary.
    if (defaultDictAvailable) {
      setDictTab("default");
      return;
    }

    if (aiDictAvailable) {
      setDictTab("ai");
    }
  }, [text, defaultDictAvailable, aiDictAvailable]);

  const commitEditText = useCallback(() => {
    setEditMode(false);
    setText(editTextRef.current.trim());
  }, [setText]);

  useLayoutEffect(() => {
    if (!editMode) return;
    const form = formRef.current;
    const commitRemovedControl = () => {
      const control = focusedTextControlRef.current;
      if (control && !form.contains(control)) {
        focusedTextControlRef.current = null;
        commitEditText();
      }
    };
    // Removing a focused action does not emit blur. Results can remove their
    // actions after streaming ends without rerendering this form.
    commitRemovedControl();
    const observer = new MutationObserver(commitRemovedControl);
    observer.observe(form, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [editMode, commitEditText]);

  const submitTranslation = () => {
    // Keyboard submissions keep editing active while the input retains focus.
    setText(editText.trim());
    // Explicit submissions retry unchanged text; ordinary blur commits do not.
    setRequestRevision((revision) => revision + 1);
  };

  const submitAndBlur = (event) => {
    event.stopPropagation();
    const input = inputRef.current;
    // A focused input commits through blur, including inside a shadow root.
    // Otherwise commit directly so pointer submissions update the text once.
    if (input && input.getRootNode().activeElement === input) {
      input.blur();
    } else {
      commitEditText();
    }
    setRequestRevision((revision) => revision + 1);
  };

  const preserveSourceFocus = useCallback((event) => {
    const input = inputRef.current;
    // Result actions use the current translation without submitting a draft.
    // Preserve pointer focus without preventing keyboard navigation.
    if (
      event.button === 0 &&
      event.target.closest("button") &&
      input?.ownerDocument.hasFocus() &&
      input?.getRootNode().activeElement === input
    ) {
      event.preventDefault();
    }
  }, []);

  const translationResults = activeApiSlugs.map((slug) => (
    <TranCont
      key={slug}
      text={text}
      fromLang={fromLang}
      toLang={realToLang}
      simpleStyle={simpleStyle}
      showServiceLabel={activeApiSlugs.length > 1}
      apiSlug={slug}
      transApis={transApis}
      translateVariants={translateVariants}
      parseLatex={parseLatex}
      detectedLang={deLang}
      sourceDetectionPending={fromLang === "auto" && deLoading}
      requestRevision={requestRevision}
      onActionPointerDown={preserveSourceFocus}
    />
  ));

  const shouldMountAiDict =
    aiDictAvailable &&
    (!defaultDictAvailable || dictTab === "ai" || visitedAiDictText === text);

  return (
    <Stack
      ref={formRef}
      spacing={simpleStyle ? 1 : 1.5}
      onFocusCapture={(event) => {
        const control = event.target.closest?.(
          ".kt-translation-source, .kt-translation-result"
        );
        focusedTextControlRef.current =
          control && event.currentTarget.contains(control)
            ? event.target
            : null;
      }}
      onBlur={(event) => {
        if (!editMode || isShadowHostMoving(event.target)) return;
        const textControls = ".kt-translation-source, .kt-translation-result";
        const current = event.target.closest?.(textControls);
        const next = event.relatedTarget?.closest?.(textControls);
        // Tab can reach the old result's copy/speech controls before submitting.
        // Leaving this form's text controls still commits through normal blur.
        if (
          current &&
          event.currentTarget.contains(current) &&
          (!next || !event.currentTarget.contains(next))
        ) {
          commitEditText();
        }
      }}
    >
      {!simpleStyle && (
        <Box className="kt-translation-toolbar">
          {/* Multi-select translation engines to compare results. */}
          <Box className="kt-translation-toolbar__service">
            <M3Select
              multiple
              disabled={optApis.length === 0}
              className="kt-translation-toolbar__select"
              value={activeApiSlugs}
              options={serviceOptions}
              placeholder={
                optApis.length === 0
                  ? i18n("overview_no_service_short")
                  : i18n("translate_service")
              }
              ariaLabel={i18n("translate_service_multiple")}
              searchable={serviceOptions.length > 8}
              searchPlaceholder={i18n("search_placeholder")}
              emptyText={i18n("no_options_found")}
              menuMinWidth={200}
              renderValue={(selected) => {
                if (!selected || selected.length === 0) {
                  return optApis.length === 0
                    ? i18n("overview_no_service_short")
                    : i18n("translate_service");
                }
                const label = selected.map((item) => item.label).join(", ");
                const previewIcons = selected.slice(0, 2);
                return (
                  <span
                    className="kt-translation-toolbar__service-value"
                    title={label}
                  >
                    <span
                      className="kt-translation-toolbar__service-icons"
                      aria-hidden="true"
                    >
                      {previewIcons.map((item) => (
                        <span
                          key={item.value}
                          className="kt-translation-toolbar__service-icon"
                        >
                          {item.icon}
                        </span>
                      ))}
                    </span>
                    <span className="kt-translation-toolbar__service-text">
                      {label}
                    </span>
                  </span>
                );
              }}
              onChange={(nextSlugs) => {
                setHasUserChangedApiSlugs(true);
                setApiSlugs(nextSlugs);
              }}
            />
          </Box>
          <span
            className="kt-translation-toolbar__divider"
            aria-hidden="true"
          />
          {/* Source and target languages with swap button. */}
          <Box className="kt-translation-toolbar__langs">
            <M3Select
              searchable
              className="kt-translation-toolbar__select"
              value={fromLang}
              options={fromLangOptions}
              ariaLabel={i18n("from_lang")}
              searchPlaceholder={i18n("search_placeholder")}
              emptyText={i18n("no_options_found")}
              menuMinWidth={200}
              renderValue={(selected) => {
                if (!selected) return fromLang;
                if (selected.value === "auto") {
                  return <span title={selected.label}>{selected.label}</span>;
                }
                return (
                  <span title={selected.label}>
                    {getPrimaryLanguageName(selected.label)}
                  </span>
                );
              }}
              onChange={(nextLang) => {
                setFromLang(nextLang);
              }}
            />
            <IconButton
              size="small"
              className="kt-translation-toolbar__swap"
              disabled={!canSwapLanguages}
              title={i18n("swap_languages")}
              aria-label={i18n("swap_languages")}
              onClick={handleSwapLanguages}
            >
              <SwapHorizRoundedIcon fontSize="small" />
            </IconButton>
            <M3Select
              searchable
              className="kt-translation-toolbar__select"
              value={toLang}
              options={toLangOptions}
              ariaLabel={i18n("to_lang")}
              searchPlaceholder={i18n("search_placeholder")}
              emptyText={i18n("no_options_found")}
              menuMinWidth={200}
              renderValue={(selected) => {
                if (!selected) return toLang;
                return (
                  <span title={selected.label}>
                    {getPrimaryLanguageName(selected.label)}
                  </span>
                );
              }}
              onChange={(nextLang) => {
                setToLang(nextLang);
              }}
            />
          </Box>
        </Box>
      )}
      {/* Hide the source input in simple mode. */}
      {!simpleStyle && (
        <Box>
          <TextField
            className="kt-translation-source kt-resizable-text-field"
            size="small"
            label={i18n("original_text")}
            fullWidth
            multiline
            inputRef={inputRef}
            minRows={2}
            maxRows={10}
            inputProps={{
              className: "kt-resizable-textarea",
              style: {
                resize: "vertical",
                boxSizing: "border-box",
                paddingInlineEnd: 68,
              },
            }}
            sx={{
              "& .MuiInputBase-root": {
                overflow: "visible",
              },
              '& textarea:not([aria-hidden="true"])': {
                resize: "vertical",
              },
            }}
            value={editText}
            onChange={(e) => {
              setEditText(e.target.value);
            }}
            onFocus={() => {
              setEditMode(true);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                if (!event.repeat && editText.trim()) submitTranslation();
              }
            }}
            InputProps={{
              endAdornment: (
                <Stack
                  direction="row"
                  spacing={0.25}
                  sx={{
                    position: "absolute",
                    right: 4,
                    top: 4,
                  }}
                >
                  {editMode && editText !== text ? (
                    /* Show the translate checkmark while editing. */
                    <IconButton
                      size="small"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={submitAndBlur}
                      title={i18n("translate")}
                      aria-label={i18n("translate")}
                    >
                      <DoneRoundedIcon fontSize="inherit" />
                    </IconButton>
                  ) : text ? (
                    /* Show the copy action when text is present. */
                    <CopyBtn
                      text={text}
                      title={i18n("copy")}
                      copiedLabel={i18n("copy_success", "Copied")}
                    />
                  ) : (
                    /* Show the paste action when the input is empty. */
                    <IconButton
                      size="small"
                      onClick={handlePaste}
                      title={i18n("paste")}
                      aria-label={i18n("paste")}
                    >
                      <ContentPasteRoundedIcon fontSize="inherit" />
                    </IconButton>
                  )}
                  {text && editText.trim() === text && (
                    <IconButton
                      size="small"
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={submitAndBlur}
                      title={i18n("translate")}
                      aria-label={i18n("translate")}
                    >
                      <ReplayRoundedIcon fontSize="inherit" />
                    </IconButton>
                  )}
                </Stack>
              ),
            }}
          />
        </Box>
      )}

      {/* 查单词且词典可用时，词典卡升格首屏首位，整句译文折叠按需展开 */}
      {(() => {
        const emptyNoService =
          activeApiSlugs.length === 0 &&
          !defaultDictAvailable &&
          !aiDictAvailable;
        const dictFirst =
          !simpleStyle &&
          Boolean(text?.trim()) &&
          isSingleLookup &&
          (defaultDictAvailable || aiDictAvailable);
        const dictNode = (defaultDictAvailable || aiDictAvailable) && (
          <Box className="kt-translation-dict">
            {aiDictAvailable ? (
              <>
                {defaultDictAvailable ? (
                  <Tabs
                    className="kt-translation-dict__tabs"
                    value={dictTab}
                    onChange={(_, value) => {
                      hasUserChangedDictTabRef.current = true;
                      if (dictTab === "ai" || value === "ai") {
                        setVisitedAiDictText(text);
                      }
                      setDictTab(value);
                    }}
                    variant="scrollable"
                    aria-label={i18n("dictionary")}
                    sx={{ minHeight: 36, mb: 1 }}
                  >
                    <Tab
                      id={defaultDictionaryTabId}
                      aria-controls={defaultDictionaryPanelId}
                      value="default"
                      label={i18n("default_dict")}
                      sx={{ minHeight: 30, py: 0.5 }}
                    />
                    <Tab
                      id={aiDictionaryTabId}
                      aria-controls={aiDictionaryPanelId}
                      value="ai"
                      label={i18n("ai_dict")}
                      sx={{ minHeight: 30, py: 0.5 }}
                    />
                  </Tabs>
                ) : (
                  <div className="kt-translation-dict__heading">
                    {i18n("ai_dict")}
                  </div>
                )}
                {defaultDictAvailable && (
                  <Box
                    id={defaultDictionaryPanelId}
                    role="tabpanel"
                    aria-labelledby={defaultDictionaryTabId}
                    hidden={dictTab !== "default"}
                  >
                    {isWord && OPT_DICT_MAP.has(enDict) && (
                      <DictCont text={text} enDict={enDict} />
                    )}
                    {isSingleChineseChar(text) && <Zdic text={text} />}
                  </Box>
                )}
                {shouldMountAiDict && (
                  <Box
                    id={aiDictionaryPanelId}
                    role={defaultDictAvailable ? "tabpanel" : undefined}
                    aria-labelledby={
                      defaultDictAvailable ? aiDictionaryTabId : undefined
                    }
                    hidden={defaultDictAvailable && dictTab !== "ai"}
                  >
                    <AiDictCont
                      text={text}
                      fromLang={fromLang}
                      speechLang={fromLang === "auto" ? deLang : fromLang}
                      toLang={realToLang}
                      apiSetting={aiDictApiSetting}
                      context={
                        selectionContext && selectionContext.includes(text)
                          ? selectionContext
                          : ""
                      }
                    />
                  </Box>
                )}
              </>
            ) : (
              <>
                {isWord && OPT_DICT_MAP.has(enDict) && (
                  <DictCont text={text} enDict={enDict} />
                )}
                {isSingleChineseChar(text) && <Zdic text={text} />}
              </>
            )}
          </Box>
        );

        if (emptyNoService) {
          if (optApis.length === 0) {
            return (
              <div className="kt-api-key-empty" role="status">
                <p>{i18n("apis_filter_empty")}</p>
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    openOptionsApisPage();
                  }}
                >
                  {i18n("open_service_settings")}
                </button>
              </div>
            );
          }
          return (
            <Box
              sx={{
                py: 2,
                textAlign: "center",
                color: "var(--kt-onv)",
                fontSize: "var(--kt-text-sm, 13px)",
              }}
            >
              {i18n("no_service_selected")}
            </Box>
          );
        }

        if (dictFirst) {
          return (
            <>
              {dictNode}
              {activeApiSlugs.length > 0 && (
                <Box>
                  <Button
                    size="small"
                    variant="text"
                    aria-expanded={wordTransExpanded}
                    aria-controls={wordTransPanelId}
                    onClick={() =>
                      setExpandedWordTransText((prev) =>
                        prev === text ? "" : text
                      )
                    }
                    endIcon={
                      <ExpandMoreRoundedIcon
                        sx={{
                          fontSize: 16,
                          transform: wordTransExpanded
                            ? "rotate(180deg)"
                            : "none",
                          transition: "transform 150ms ease-out",
                        }}
                      />
                    }
                    sx={{ px: 0.5, minHeight: 28, fontSize: 13 }}
                  >
                    {i18n("sentence_translation")}
                  </Button>
                  <ExpandInFlow
                    id={wordTransPanelId}
                    open={wordTransExpanded}
                    unmountOnClose
                  >
                    <Stack spacing={1} sx={{ mt: 0.5 }}>
                      {translationResults}
                    </Stack>
                  </ExpandInFlow>
                </Box>
              )}
            </>
          );
        }

        return (
          <>
            {translationResults}
            {dictNode}
          </>
        );
      })()}

      {/* 3. Show enabled input suggestions for valid English words (clickable to look up). */}
      {isWord && OPT_SUG_MAP.has(enSug) && (
        <SugCont
          text={text}
          enSug={enSug}
          onSelectWord={(word) => {
            setEditText(word);
            setText(word);
            setRequestRevision((n) => n + 1);
          }}
        />
      )}
    </Stack>
  );
}
