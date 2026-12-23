import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import AddIcon from "@mui/icons-material/Add";
import ClearAllIcon from "@mui/icons-material/ClearAll";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteIcon from "@mui/icons-material/Delete";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import FileUploadIcon from "@mui/icons-material/FileUpload";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import PublicRoundedIcon from "@mui/icons-material/PublicRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  GLOBAL_KEY,
  DEFAULT_RULE,
  GLOBLA_RULE,
  OPT_LANGS_FROM_REVERSED as OPT_LANGS_FROM,
  OPT_LANGS_TO_REVERSED as OPT_LANGS_TO,
  DEFAULT_TRANS_TAG,
  OPT_SPLIT_PARAGRAPH_DISABLE,
  OPT_SPLIT_PARAGRAPH_ALL,
} from "../../config";
import { useI18n } from "../../hooks/I18n";
import { useRules } from "../../hooks/Rules";
import { useAlert } from "../../hooks/Alert";
import { useConfirm } from "../../hooks/Confirm";
import { useApiList } from "../../hooks/Api";
import { useAllTextStyles } from "../../hooks/CustomStyles";
import ValidationInput from "../../hooks/ValidationInput";
import { kissLog } from "../../libs/log";
import { isValidSiteRulePattern } from "../../libs/rules";
import { sameRulePattern } from "../../libs/siteMatch";
import { formatLanguageOptionName } from "../../libs/language";
import { downloadBlobFile } from "../../libs/utils";
import CodeField, { isValidCssText } from "./CodeField";
import { buildSafeApiOptions } from "./optionHelpers";
import {
  SettingsAdvanced,
  SettingsCard,
  SettingsDisclosure,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from "./SettingsCard";

const GLOBAL_URL_VALUE = "global";
const DRAFT_SELECTION_KEY = "__draft__";
const DEFAULT_VISIBLE_RULES = 8;
const AUTOSAVE_DEBOUNCE_MS = 400;

const PRIMARY_RULE_BOOLEAN_FIELDS = [
  { name: "transOpen", labelKey: "translate_alt" },
  { name: "autoScan", labelKey: "auto_scan_page" },
  { name: "hasRichText", labelKey: "has_rich_text" },
  { name: "transOnly", labelKey: "show_only_translations" },
  { name: "transOnlyRevert", labelKey: "transonly_revert" },
  { name: "transTitle", labelKey: "translate_page_title" },
];

const ADVANCED_RULE_BOOLEAN_FIELDS = [
  {
    name: "hasShadowroot",
    labelKey: "has_shadowroot",
    tooltipKey: "has_shadowroot_helper",
  },
  { name: "scanAll", labelKey: "scan_all_nodes" },
  { name: "isPlainText", labelKey: "plain_text_translate" },
  { name: "wrapOriginal", labelKey: "wrap_original" },
];

const CSS_RULE_FIELDS = [
  { name: "termsStyle", labelKey: "terms_style" },
  { name: "highlightStyle", labelKey: "highlight_style" },
  { name: "textExtStyle", labelKey: "text_ext_style" },
  { name: "selectStyle", labelKey: "selector_style" },
  { name: "parentStyle", labelKey: "selector_parent_style" },
  { name: "grandStyle", labelKey: "selector_grand_style" },
  {
    name: "injectCss",
    labelKey: "inject_css",
    tooltipKey: "inject_css_helper",
  },
];

const CSS_FIELD_SET = new Set(CSS_RULE_FIELDS.map((item) => item.name));

// 存储里的个人规则可以是稀疏的（popup / FAB 只写 pattern + transOpen），
// 编辑器在这里用整份默认结构补齐缺的字段。
function calculateInitialValues(rule) {
  const base = rule?.pattern === GLOBAL_KEY ? GLOBLA_RULE : DEFAULT_RULE;
  return { ...base, ...(rule || {}) };
}

// 编辑保存只写用户改过的字段，稀疏规则保持稀疏。
function ruleEditPatch(storedRule, values) {
  const before = calculateInitialValues(storedRule);
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => before[key] !== value)
  );
}

function validateRulePattern(
  rawPattern,
  currentStoredPattern,
  ruleList,
  i18n,
  isDraft
) {
  const trimmed = String(rawPattern || "").trim();
  if (!trimmed) {
    return isDraft
      ? i18n("rules_draft_pattern_required")
      : i18n("error_cant_be_blank");
  }
  if (!isValidSiteRulePattern(trimmed)) {
    return i18n("error_invalid_pattern");
  }
  if (trimmed !== currentStoredPattern) {
    for (const item of ruleList || []) {
      if (
        sameRulePattern(item.pattern, trimmed) &&
        item.pattern !== currentStoredPattern
      ) {
        return i18n("error_duplicate_values");
      }
    }
  }
  return "";
}

function RulesWorkbenchSkeleton() {
  return (
    <Box
      className="kt-master-detail kt-master-skeleton"
      aria-busy="true"
      aria-hidden="true"
    >
      <Box className="kt-master-rail kt-master-skeleton__rail">
        <Box className="kt-master-skeleton__field" />
        {[0, 1, 2, 3, 4].map((idx) => (
          <Box key={idx} className="kt-master-skeleton__row">
            <span className="kt-master-skeleton__bar" />
            {idx > 0 && (
              <span className="kt-master-skeleton__bar kt-master-skeleton__bar--short" />
            )}
          </Box>
        ))}
      </Box>

      <Box className="kt-master-detail-pane kt-master-skeleton__pane">
        <span className="kt-master-skeleton__bar kt-master-skeleton__bar--title" />
        <Box className="kt-master-skeleton__block" />
        <Box className="kt-master-skeleton__block" />
        <Box className="kt-master-skeleton__field" />
      </Box>
    </Box>
  );
}

function RuleDetailEditor({
  mode,
  rule,
  rules,
  globalRule,
  onDraftCreated,
  onPatternRenameStart,
  onPatternRenamed,
  onPatternRenameFailed,
  onCancelDraft,
  onDeleted,
  onDraftTitleChange,
  flushRef,
}) {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const { enabledApis } = useApiList();
  const { allTextStyles } = useAllTextStyles();

  const [formValues, setFormValues] = useState(() =>
    calculateInitialValues(rule)
  );
  const [errors, setErrors] = useState({});

  const formValuesRef = useRef(formValues);
  const ruleRef = useRef(rule);
  const rulesRef = useRef(rules);
  const modeRef = useRef(mode);
  const storedPatternRef = useRef(rule?.pattern || null);
  const dirtyFieldsRef = useRef(new Set());
  const debounceTimerRef = useRef(null);
  // 串行化创建、重命名、即时开关与恢复/删除写入，防止并发写落到旧 pattern。
  const saveQueueRef = useRef(Promise.resolve());
  const inFlightCountRef = useRef(0);
  const deletedRef = useRef(false);
  const patternInputRef = useRef(null);
  const mountedRef = useRef(true);

  rulesRef.current = rules;
  modeRef.current = mode;

  const enqueueSave = useCallback((task) => {
    inFlightCountRef.current += 1;
    const run = saveQueueRef.current.then(async () => {
      try {
        return await task();
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
      }
    });
    saveQueueRef.current = run.catch(() => {});
    return run;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 新建草稿时自动聚焦域名输入框
  useEffect(() => {
    if (mode === "draft") {
      patternInputRef.current?.focus();
    }
  }, [mode]);

  // 存储中同条规则更新时，同步非编辑中字段，避免覆盖正在输入的文本或排队中的本地写入
  useEffect(() => {
    ruleRef.current = rule;
    if (!rule || deletedRef.current || inFlightCountRef.current > 0) return;
    storedPatternRef.current = rule.pattern;
    const incoming = calculateInitialValues(rule);
    const next = { ...incoming };
    dirtyFieldsRef.current.forEach((dirtyKey) => {
      next[dirtyKey] = formValuesRef.current[dirtyKey];
    });
    formValuesRef.current = next;
    setFormValues(next);
  }, [rule]);

  const isGlobalRule = mode === "global" || rule?.pattern === GLOBAL_KEY;
  const isDraft = mode === "draft";

  const commitPendingTask = useCallback(
    async ({ triggerField, isBlur = false } = {}) => {
      if (deletedRef.current) return;

      const currentValues = formValuesRef.current;
      const currentStoredPattern = storedPatternRef.current;
      const currentRule = ruleRef.current;
      const currentRules = rulesRef.current;

      // 未落盘草稿：仅在域名合法且不冲突时自动创建
      if (!currentStoredPattern) {
        const rawPattern = String(currentValues.pattern || "");
        const trimmedPattern = rawPattern.trim();
        if (!trimmedPattern) {
          if (isBlur && triggerField === "pattern" && mountedRef.current) {
            setErrors((prev) => ({
              ...prev,
              pattern: i18n("rules_draft_pattern_required"),
            }));
          }
          return;
        }

        const patternError = validateRulePattern(
          rawPattern,
          null,
          currentRules.list,
          i18n,
          true
        );
        if (patternError) {
          if (mountedRef.current) {
            setErrors((prev) => ({ ...prev, pattern: patternError }));
          }
          return;
        }

        const draftPatch = ruleEditPatch(null, {
          ...currentValues,
          pattern: trimmedPattern,
        });
        const nextErrors = { pattern: "" };
        Object.keys(draftPatch).forEach((key) => {
          if (CSS_FIELD_SET.has(key) && !isValidCssText(draftPatch[key])) {
            delete draftPatch[key];
            nextErrors[key] = i18n("code_invalid_css");
          }
        });

        if (mountedRef.current) {
          setErrors((prev) => ({ ...prev, ...nextErrors }));
        }

        const newRule = {
          pattern: trimmedPattern,
          enabled: currentValues.enabled !== false,
          ...draftPatch,
        };

        try {
          await currentRules.add(newRule);
          storedPatternRef.current = trimmedPattern;
          modeRef.current = "personal";
          Object.keys(newRule).forEach((key) => {
            const latest =
              key === "pattern"
                ? String(formValuesRef.current.pattern || "").trim()
                : formValuesRef.current[key];
            if (latest === newRule[key]) {
              dirtyFieldsRef.current.delete(key);
            }
          });
          if (mountedRef.current) {
            onDraftCreated?.(trimmedPattern);
          }
        } catch (err) {
          kissLog("add rule", err);
          if (mountedRef.current) {
            alert.error(i18n("error_got_some_wrong"));
          }
        }
        return;
      }

      // 已有规则：仅提交脏字段且校验通过的修改
      const candidateFields = new Set(dirtyFieldsRef.current);
      if (triggerField) {
        candidateFields.add(triggerField);
      }
      if (candidateFields.size === 0) return;

      const isGlobal = currentStoredPattern === GLOBAL_KEY;
      const before = calculateInitialValues(currentRule);
      const patch = {};
      const nextErrors = {};
      const cleanUnchangedFields = [];

      candidateFields.forEach((field) => {
        const val = currentValues[field];
        if (field === "pattern") {
          if (isGlobal) return;
          const patternError = validateRulePattern(
            val,
            currentStoredPattern,
            currentRules.list,
            i18n,
            false
          );
          if (patternError) {
            nextErrors.pattern = patternError;
            return;
          }
          nextErrors.pattern = "";
          const trimmed = String(val || "").trim();
          if (trimmed !== currentStoredPattern) {
            patch.pattern = trimmed;
          } else {
            cleanUnchangedFields.push(field);
          }
          return;
        }

        if (field === "selector") {
          if (isGlobal && currentValues.autoScan !== "true") {
            if (!String(val || "").trim()) {
              nextErrors.selector = i18n("error_cant_be_blank");
              return;
            }
          }
          nextErrors.selector = "";
          if (val !== before.selector) {
            patch.selector = val;
          } else {
            cleanUnchangedFields.push(field);
          }
          return;
        }

        if (CSS_FIELD_SET.has(field)) {
          if (!isValidCssText(val)) {
            nextErrors[field] = i18n("code_invalid_css");
            return;
          }
          nextErrors[field] = "";
          if (val !== before[field]) {
            patch[field] = val;
          } else {
            cleanUnchangedFields.push(field);
          }
          return;
        }

        if (val !== before[field]) {
          patch[field] = val;
        } else {
          cleanUnchangedFields.push(field);
        }
      });

      if (mountedRef.current && Object.keys(nextErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...nextErrors }));
      }

      cleanUnchangedFields.forEach((field) => {
        dirtyFieldsRef.current.delete(field);
      });

      if (Object.keys(patch).length === 0) return;

      const targetPattern = currentStoredPattern;
      const renamedTo =
        typeof patch.pattern === "string" && patch.pattern !== targetPattern
          ? patch.pattern
          : null;

      if (renamedTo) {
        onPatternRenameStart?.(targetPattern, renamedTo);
      }

      try {
        await currentRules.put(targetPattern, patch);
        if (renamedTo) {
          storedPatternRef.current = renamedTo;
          if (mountedRef.current) {
            onPatternRenamed?.(targetPattern, renamedTo);
          }
        }
        Object.entries(patch).forEach(([key, savedValue]) => {
          const latest =
            key === "pattern"
              ? String(formValuesRef.current.pattern || "").trim()
              : formValuesRef.current[key];
          if (latest === savedValue) {
            dirtyFieldsRef.current.delete(key);
          }
        });
      } catch (err) {
        if (renamedTo) {
          onPatternRenameFailed?.(targetPattern, renamedTo);
        }
        kissLog("save rule", err);
        if (mountedRef.current) {
          alert.error(i18n("error_got_some_wrong"));
        }
      }
    },
    [
      alert,
      i18n,
      onDraftCreated,
      onPatternRenameFailed,
      onPatternRenameStart,
      onPatternRenamed,
    ]
  );

  const commitPending = useCallback(
    (options = {}) => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return enqueueSave(() => commitPendingTask(options));
    },
    [commitPendingTask, enqueueSave]
  );

  const commitPendingRef = useRef(commitPending);
  commitPendingRef.current = commitPending;

  useEffect(() => {
    flushRef.current = () => commitPendingRef.current({ isBlur: false });
    return () => {
      flushRef.current = null;
    };
  }, [flushRef]);

  // 路由切换或卸载前冲刷已有规则的合法待存草稿
  useEffect(() => {
    const dirtyFields = dirtyFieldsRef.current;
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (storedPatternRef.current && dirtyFields.size > 0) {
        void commitPendingRef.current({ isBlur: false });
      }
    };
  }, []);

  const scheduleDebouncedCommit = useCallback(() => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void commitPending({ isBlur: false });
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [commitPending]);

  const updateLocalValue = useCallback((name, value) => {
    const next = { ...formValuesRef.current, [name]: value };
    formValuesRef.current = next;
    setFormValues(next);
  }, []);

  const handleImmediateChange = useCallback(
    (name, value) => {
      updateLocalValue(name, value);
      if (name === "autoScan" && value === "true") {
        setErrors((prev) => (prev.selector ? { ...prev, selector: "" } : prev));
      }

      return enqueueSave(async () => {
        if (deletedRef.current) return;

        if (!storedPatternRef.current) {
          const rawPattern = String(formValuesRef.current.pattern || "");
          const patternError = validateRulePattern(
            rawPattern,
            null,
            rulesRef.current.list,
            i18n,
            true
          );
          if (patternError) {
            if (mountedRef.current) {
              setErrors((prev) => ({ ...prev, pattern: patternError }));
            }
            return;
          }
          await commitPendingTask({ isBlur: false });
          return;
        }

        try {
          await rulesRef.current.put(storedPatternRef.current, {
            [name]: value,
          });
        } catch (err) {
          kissLog("save rule", err);
          if (mountedRef.current) {
            if (ruleRef.current && !dirtyFieldsRef.current.has(name)) {
              const fallback = calculateInitialValues(ruleRef.current);
              updateLocalValue(name, fallback[name]);
            }
            alert.error(i18n("error_got_some_wrong"));
          }
        }
      });
    },
    [alert, commitPendingTask, enqueueSave, i18n, updateLocalValue]
  );

  const handleTextChange = useCallback(
    (name, value) => {
      updateLocalValue(name, value);
      dirtyFieldsRef.current.add(name);
      if (name === "pattern" && !storedPatternRef.current) {
        onDraftTitleChange?.(String(value || "").trim());
      }
      setErrors((prev) => (prev[name] ? { ...prev, [name]: "" } : prev));
      scheduleDebouncedCommit();
    },
    [onDraftTitleChange, scheduleDebouncedCommit, updateLocalValue]
  );

  const handleTextFieldChange = useCallback(
    (event) => {
      handleTextChange(event.target.name, event.target.value);
    },
    [handleTextChange]
  );

  const handleTextFieldBlur = useCallback(
    (event) => {
      const fieldName = event.target.name;
      // 微任务刷新，兼容 ValidationInput 在 onBlur 后同步发出的钳位值。
      Promise.resolve().then(() => {
        void commitPending({ triggerField: fieldName, isBlur: true });
      });
    },
    [commitPending]
  );

  const handleRestore = async () => {
    const targetPattern = storedPatternRef.current;
    if (!targetPattern) return;

    const targetName =
      targetPattern === GLOBAL_KEY
        ? i18n("rules_global_default")
        : targetPattern;
    const confirmed = await confirm({
      message: i18n("restore_rule_confirm").replace("{name}", targetName),
      confirmText: i18n("restore_default"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });
    if (!confirmed) return;

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    await enqueueSave(async () => {
      const currentPattern = storedPatternRef.current;
      if (!currentPattern || deletedRef.current) return;

      const nextValues =
        currentPattern === GLOBAL_KEY
          ? { ...GLOBLA_RULE }
          : {
              ...DEFAULT_RULE,
              pattern: currentPattern,
              enabled: formValuesRef.current.enabled !== false,
            };

      try {
        await rulesRef.current.put(currentPattern, nextValues);
        dirtyFieldsRef.current.clear();
        formValuesRef.current = nextValues;
        if (mountedRef.current) {
          setErrors({});
          setFormValues(nextValues);
          alert.success(i18n("restore_default_success"));
        }
      } catch (err) {
        kissLog("restore rule", err);
        if (mountedRef.current) {
          alert.error(i18n("error_got_some_wrong"));
        }
      }
    });
  };

  const handleDelete = async () => {
    const targetPattern = storedPatternRef.current;
    if (!targetPattern || targetPattern === GLOBAL_KEY) return;

    const confirmed = await confirm({
      message: i18n("delete_rule_confirm").replace("{name}", targetPattern),
      confirmText: i18n("delete_rule"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });
    if (!confirmed) return;

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    await enqueueSave(async () => {
      const currentPattern = storedPatternRef.current;
      if (!currentPattern || currentPattern === GLOBAL_KEY) return;

      try {
        await rulesRef.current.del(currentPattern);
        dirtyFieldsRef.current.clear();
        deletedRef.current = true;
        storedPatternRef.current = null;
        if (mountedRef.current) {
          onDeleted?.(currentPattern);
        }
      } catch (err) {
        kissLog("delete rule", err);
        if (mountedRef.current) {
          alert.error(i18n("error_got_some_wrong"));
        }
      }
    });
  };

  const {
    pattern = "",
    enabled = true,
    selector = "",
    keepSelector = "",
    blockSelector = "",
    rootsSelector = "",
    ignoreSelector = "",
    terms = "",
    aiTerms = "",
    apiSlug = GLOBAL_KEY,
    fromLang = GLOBAL_KEY,
    toLang = GLOBAL_KEY,
    textStyle = GLOBAL_KEY,
    wrapOriginal = "false",
    originalTextStyle = "style_none",
    transOnlyRevert = "false",
    transOnlyRevertDelay = "0.5",
    autoScan = "true",
    transTag = DEFAULT_TRANS_TAG,
    splitParagraph = OPT_SPLIT_PARAGRAPH_DISABLE,
    splitLength = 0,
    transOrder = "original-first",
  } = formValues;

  const parsedRevertDelay =
    transOnlyRevertDelay !== "" &&
    transOnlyRevertDelay !== null &&
    transOnlyRevertDelay !== undefined
      ? Number(transOnlyRevertDelay)
      : NaN;
  const fallbackRevertDelay = Number(
    globalRule?.transOnlyRevertDelay ?? GLOBLA_RULE.transOnlyRevertDelay
  );
  const revertDelayValue = Number.isFinite(parsedRevertDelay)
    ? parsedRevertDelay
    : Number.isFinite(fallbackRevertDelay)
      ? fallbackRevertDelay
      : Number(GLOBLA_RULE.transOnlyRevertDelay);

  const effectiveWrapOriginal =
    wrapOriginal === GLOBAL_KEY
      ? globalRule?.wrapOriginal === "true"
      : wrapOriginal === "true";

  const effectiveTransOnlyRevert =
    transOnlyRevert === GLOBAL_KEY
      ? globalRule?.transOnlyRevert === "true"
      : transOnlyRevert === "true";

  const effectiveSplitParagraph =
    splitParagraph === GLOBAL_KEY
      ? globalRule?.splitParagraph || OPT_SPLIT_PARAGRAPH_DISABLE
      : splitParagraph;

  const showSelectorInput = autoScan !== "true";

  const triStateItems = useMemo(
    () => [
      { value: GLOBAL_KEY, label: i18n("rule_tri_inherit") },
      { value: "false", label: i18n("rule_tri_off") },
      { value: "true", label: i18n("rule_tri_on") },
    ],
    [i18n]
  );

  const { options: apiOptions, safeValue: safeApiSlug } = useMemo(() => {
    const base = buildSafeApiOptions(
      enabledApis,
      !isGlobalRule && apiSlug === GLOBAL_KEY ? "" : apiSlug,
      i18n
    );
    if (isGlobalRule) return base;
    return {
      options: [
        { value: GLOBAL_KEY, label: i18n("inherit_global") },
        ...base.options,
      ],
      safeValue: apiSlug || GLOBAL_KEY,
    };
  }, [apiSlug, enabledApis, i18n, isGlobalRule]);

  const fromLangOptions = useMemo(() => {
    const base = OPT_LANGS_FROM.map(([lang, name]) => ({
      value: lang,
      label:
        lang === "auto" ? i18n("auto_detect") : formatLanguageOptionName(name),
    }));
    const list = isGlobalRule
      ? base
      : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
    if (fromLang && !list.some((opt) => opt.value === fromLang)) {
      return [{ value: fromLang, label: fromLang, disabled: true }, ...list];
    }
    return list;
  }, [fromLang, i18n, isGlobalRule]);

  const toLangOptions = useMemo(() => {
    const base = OPT_LANGS_TO.map(([lang, name]) => ({
      value: lang,
      label: formatLanguageOptionName(name),
    }));
    const list = isGlobalRule
      ? base
      : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
    if (toLang && !list.some((opt) => opt.value === toLang)) {
      return [{ value: toLang, label: toLang, disabled: true }, ...list];
    }
    return list;
  }, [i18n, isGlobalRule, toLang]);

  const transOrderOptions = useMemo(() => {
    const base = [
      { value: "original-first", label: i18n("original_first") },
      { value: "translation-first", label: i18n("translation_first") },
    ];
    return isGlobalRule
      ? base
      : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
  }, [i18n, isGlobalRule]);

  const buildStyleOptions = useCallback(
    (selectedValue) => {
      const base = allTextStyles.map((item) => ({
        value: item.styleSlug,
        label: item.styleName,
      }));
      const list = isGlobalRule
        ? base
        : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
      if (selectedValue && !list.some((opt) => opt.value === selectedValue)) {
        return [
          {
            value: selectedValue,
            label: `${selectedValue} (${i18n("unavailable_option")})`,
            disabled: true,
          },
          ...list,
        ];
      }
      return list;
    },
    [allTextStyles, i18n, isGlobalRule]
  );

  const textStyleOptions = useMemo(
    () => buildStyleOptions(textStyle),
    [buildStyleOptions, textStyle]
  );

  const originalTextStyleOptions = useMemo(
    () => buildStyleOptions(originalTextStyle),
    [buildStyleOptions, originalTextStyle]
  );

  const splitParagraphOptions = useMemo(() => {
    const base = OPT_SPLIT_PARAGRAPH_ALL.map((item) => ({
      value: item,
      label: i18n(item),
    }));
    return isGlobalRule
      ? base
      : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
  }, [i18n, isGlobalRule]);

  const transTagOptions = useMemo(() => {
    const base = [
      { value: "span", label: "<span>" },
      { value: "font", label: "<font>" },
    ];
    return isGlobalRule
      ? base
      : [{ value: GLOBAL_KEY, label: i18n("inherit_global") }, ...base];
  }, [i18n, isGlobalRule]);

  const hasInitialCustomAdvanced = useMemo(() => {
    const initial = calculateInitialValues(rule);
    return Boolean(
      (!isGlobalRule &&
        (initial.rootsSelector ||
          initial.ignoreSelector ||
          initial.selector ||
          initial.keepSelector ||
          initial.blockSelector)) ||
        (isGlobalRule && initial.autoScan !== "true")
    );
  }, [isGlobalRule, rule]);

  const hasAdvancedError = useMemo(
    () =>
      Boolean(
        errors.selector ||
          CSS_RULE_FIELDS.some((item) => Boolean(errors[item.name]))
      ),
    [errors]
  );

  const autoExpandAdvanced = hasInitialCustomAdvanced || hasAdvancedError;

  const renderBooleanRow = ({ name, labelKey, tooltipKey }) => {
    const label = i18n(labelKey);
    const tooltip = tooltipKey ? i18n(tooltipKey) : undefined;
    if (isGlobalRule) {
      return (
        <SettingsRow key={name} label={label} tooltip={tooltip}>
          <SettingsSwitch
            checked={(formValues[name] ?? "false") === "true"}
            label={label}
            onChange={(checked) =>
              void handleImmediateChange(name, checked ? "true" : "false")
            }
          />
        </SettingsRow>
      );
    }
    return (
      <SettingsRow key={name} label={label} tooltip={tooltip}>
        <SettingsSegmented
          value={formValues[name] ?? GLOBAL_KEY}
          label={label}
          onChange={(nextValue) => void handleImmediateChange(name, nextValue)}
          items={triStateItems}
        />
      </SettingsRow>
    );
  };

  const headerTitle = isGlobalRule
    ? i18n("rules_global_default")
    : isDraft
      ? pattern.trim() || i18n("rules_draft_title")
      : rule?.pattern || pattern.trim();

  return (
    <Box>
      <div className="kt-detail-header">
        <div className="kt-detail-header__copy">
          <h2 className="kt-detail-header__title">{headerTitle}</h2>
        </div>
        <Stack direction="row" alignItems="center" spacing={1} useFlexGap>
          {isDraft ? (
            <Button size="small" variant="text" onClick={onCancelDraft}>
              {i18n("cancel")}
            </Button>
          ) : (
            <>
              <Button size="small" variant="text" onClick={handleRestore}>
                {i18n("restore_default")}
              </Button>
              {!isGlobalRule && (
                <Button
                  size="small"
                  variant="text"
                  color="error"
                  onClick={handleDelete}
                  startIcon={<DeleteIcon />}
                >
                  {i18n("delete_rule")}
                </Button>
              )}
            </>
          )}
        </Stack>
      </div>

      {!isGlobalRule && (
        <SettingsSection title={i18n("rules_section_site")}>
          <SettingsCard>
            <SettingsRow
              label={i18n("pattern")}
              tooltip={i18n("rule_pattern_helper")}
              stacked
            >
              <CodeField
                hiddenLabel
                size="small"
                fullWidth
                minRows={1}
                maxRows={4}
                inputRef={patternInputRef}
                name="pattern"
                value={pattern}
                placeholder="example.com"
                error={Boolean(errors.pattern)}
                helperText={errors.pattern || undefined}
                onChange={handleTextFieldChange}
                onBlur={handleTextFieldBlur}
                inputProps={{ "aria-label": i18n("pattern") }}
              />
            </SettingsRow>
            {!isDraft && (
              <SettingsRow label={i18n("rule_enable_site")}>
                <SettingsSwitch
                  checked={enabled !== false}
                  label={i18n("rule_enable_site")}
                  onChange={(checked) =>
                    void handleImmediateChange("enabled", checked)
                  }
                />
              </SettingsRow>
            )}
          </SettingsCard>
        </SettingsSection>
      )}

      <SettingsSection title={i18n("rules_section_basic")}>
        <SettingsCard>
          <SettingsRow label={i18n("translate_service")}>
            <SettingsSelect
              value={safeApiSlug}
              label={i18n("translate_service")}
              onChange={(nextValue) =>
                void handleImmediateChange("apiSlug", nextValue)
              }
              options={apiOptions}
            />
          </SettingsRow>
          <SettingsRow label={i18n("from_lang")}>
            <SettingsSelect
              value={fromLang}
              label={i18n("from_lang")}
              onChange={(nextValue) =>
                void handleImmediateChange("fromLang", nextValue)
              }
              options={fromLangOptions}
            />
          </SettingsRow>
          <SettingsRow label={i18n("to_lang")}>
            <SettingsSelect
              value={toLang}
              label={i18n("to_lang")}
              onChange={(nextValue) =>
                void handleImmediateChange("toLang", nextValue)
              }
              options={toLangOptions}
            />
          </SettingsRow>
          <SettingsRow label={i18n("trans_order")}>
            <SettingsSelect
              value={transOrder}
              label={i18n("trans_order")}
              onChange={(nextValue) =>
                void handleImmediateChange("transOrder", nextValue)
              }
              options={transOrderOptions}
            />
          </SettingsRow>
          <SettingsRow label={i18n("text_style")}>
            <SettingsSelect
              value={textStyle}
              label={i18n("text_style")}
              onChange={(nextValue) =>
                void handleImmediateChange("textStyle", nextValue)
              }
              options={textStyleOptions}
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={i18n("rules_section_behavior")}>
        <SettingsCard>
          {PRIMARY_RULE_BOOLEAN_FIELDS.map(renderBooleanRow)}
        </SettingsCard>
      </SettingsSection>

      <Box sx={{ mt: 3 }}>
        <SettingsAdvanced
          rows
          label={i18n("rules_advanced_group")}
          open={autoExpandAdvanced}
        >
          {effectiveTransOnlyRevert && (
            <SettingsRow label={i18n("transonly_revert_delay")}>
              <ValidationInput
                hiddenLabel
                size="small"
                fullWidth
                isFloat
                min={0}
                name="transOnlyRevertDelay"
                value={revertDelayValue}
                onChange={(event) =>
                  handleTextChange(
                    "transOnlyRevertDelay",
                    String(event.target.value)
                  )
                }
                onBlur={handleTextFieldBlur}
                endAdornment="s"
                inputProps={{
                  step: 0.1,
                  "aria-label": i18n("transonly_revert_delay"),
                }}
              />
            </SettingsRow>
          )}

          <SettingsRow label={i18n("split_paragraph")}>
            <SettingsSelect
              value={splitParagraph}
              label={i18n("split_paragraph")}
              onChange={(nextValue) =>
                void handleImmediateChange("splitParagraph", nextValue)
              }
              options={splitParagraphOptions}
            />
          </SettingsRow>

          {effectiveSplitParagraph !== OPT_SPLIT_PARAGRAPH_DISABLE && (
            <SettingsRow label={i18n("split_length")}>
              <ValidationInput
                hiddenLabel
                size="small"
                fullWidth
                name="splitLength"
                value={splitLength}
                onChange={(event) =>
                  handleTextChange("splitLength", event.target.value)
                }
                onBlur={handleTextFieldBlur}
                min={0}
                max={1000}
                endAdornment="ch"
                inputProps={{ "aria-label": i18n("split_length") }}
              />
            </SettingsRow>
          )}

          <SettingsRow label={i18n("translation_element_tag")}>
            <SettingsSelect
              value={transTag}
              label={i18n("translation_element_tag")}
              onChange={(nextValue) =>
                void handleImmediateChange("transTag", nextValue)
              }
              options={transTagOptions}
            />
          </SettingsRow>

          {ADVANCED_RULE_BOOLEAN_FIELDS.map(renderBooleanRow)}

          {effectiveWrapOriginal && (
            <SettingsRow label={i18n("original_text_style")}>
              <SettingsSelect
                value={originalTextStyle}
                label={i18n("original_text_style")}
                onChange={(nextValue) =>
                  void handleImmediateChange("originalTextStyle", nextValue)
                }
                options={originalTextStyleOptions}
              />
            </SettingsRow>
          )}

          <SettingsRow
            label={i18n("root_selector")}
            tooltip={i18n("root_selector_helper")}
            stacked
          >
            <CodeField
              hiddenLabel
              size="small"
              fullWidth
              name="rootsSelector"
              value={rootsSelector}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              inputProps={{ "aria-label": i18n("root_selector") }}
            />
          </SettingsRow>

          <SettingsRow
            label={i18n("ignore_selector")}
            tooltip={i18n("ignore_selector_helper")}
            stacked
          >
            <CodeField
              hiddenLabel
              size="small"
              fullWidth
              name="ignoreSelector"
              value={ignoreSelector}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              inputProps={{ "aria-label": i18n("ignore_selector") }}
            />
          </SettingsRow>

          {showSelectorInput && (
            <SettingsRow
              label={i18n("target_selector")}
              tooltip={i18n("selector_helper")}
              stacked
            >
              <CodeField
                hiddenLabel
                size="small"
                fullWidth
                name="selector"
                value={selector}
                error={Boolean(errors.selector)}
                helperText={errors.selector || undefined}
                onChange={handleTextFieldChange}
                onBlur={handleTextFieldBlur}
                inputProps={{ "aria-label": i18n("target_selector") }}
              />
            </SettingsRow>
          )}

          <SettingsRow
            label={i18n("keep_selector")}
            tooltip={i18n("keep_selector_helper")}
            stacked
          >
            <CodeField
              hiddenLabel
              size="small"
              fullWidth
              name="keepSelector"
              value={keepSelector}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              inputProps={{ "aria-label": i18n("keep_selector") }}
            />
          </SettingsRow>

          <SettingsRow
            label={i18n("block_selector")}
            tooltip={i18n("block_selector_helper")}
            stacked
          >
            <CodeField
              hiddenLabel
              size="small"
              fullWidth
              name="blockSelector"
              value={blockSelector}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              inputProps={{ "aria-label": i18n("block_selector") }}
            />
          </SettingsRow>

          <SettingsRow
            label={i18n("terms")}
            tooltip={i18n("terms_helper")}
            stacked
          >
            <TextField
              hiddenLabel
              size="small"
              fullWidth
              name="terms"
              value={terms}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              multiline
              maxRows={10}
              inputProps={{ "aria-label": i18n("terms") }}
            />
          </SettingsRow>

          <SettingsRow
            label={i18n("ai_terms")}
            tooltip={i18n("ai_terms_helper")}
            stacked
          >
            <TextField
              hiddenLabel
              size="small"
              fullWidth
              name="aiTerms"
              value={aiTerms}
              onChange={handleTextFieldChange}
              onBlur={handleTextFieldBlur}
              multiline
              maxRows={10}
              inputProps={{ "aria-label": i18n("ai_terms") }}
            />
          </SettingsRow>

          {CSS_RULE_FIELDS.map(({ name, labelKey, tooltipKey }) => (
            <SettingsRow
              key={name}
              label={i18n(labelKey)}
              tooltip={tooltipKey ? i18n(tooltipKey) : undefined}
              stacked
            >
              <CodeField
                hiddenLabel
                size="small"
                fullWidth
                validateMode="css"
                name={name}
                value={formValues[name] ?? ""}
                error={Boolean(errors[name])}
                helperText={errors[name] || undefined}
                onChange={handleTextFieldChange}
                onBlur={handleTextFieldBlur}
                maxRows={10}
                inputProps={{ "aria-label": i18n(labelKey) }}
              />
            </SettingsRow>
          ))}
        </SettingsAdvanced>
      </Box>
    </Box>
  );
}

export default function Rules() {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const rules = useRules();

  const [showAllRules, setShowAllRules] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [actionsAnchorEl, setActionsAnchorEl] = useState(null);
  // 用纯状态承载无缝衔接会话（新建草稿转正、域名原地重命名），避免渲染期写入 ref。
  const [navSeq, setNavSeq] = useState(0);
  const [pinnedEditor, setPinnedEditor] = useState(null);
  const importInputRef = useRef(null);
  const flushEditorRef = useRef(null);
  const handledLocationKeyRef = useRef("");
  const pendingPatternsRef = useRef(new Set());

  const actionsMenuOpen = Boolean(actionsAnchorEl);

  const updateParams = useCallback(
    (updater, options = { replace: true }) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        updater(next);
        return next;
      }, options);
    },
    [setSearchParams]
  );

  // 兼容命令面板等其他页面通过 location.state.selectRulePattern 跳转定位
  useEffect(() => {
    const targetPattern = location.state?.selectRulePattern;
    if (!targetPattern || handledLocationKeyRef.current === location.key) {
      return;
    }
    handledLocationKeyRef.current = location.key;
    setPinnedEditor(null);
    setNavSeq((seq) => seq + 1);
    updateParams((next) => {
      next.delete("draft");
      next.set(
        "rule",
        targetPattern === GLOBAL_KEY ? GLOBAL_URL_VALUE : targetPattern
      );
    });
  }, [location.key, location.state?.selectRulePattern, updateParams]);

  const globalRule = useMemo(
    () => rules.list?.find((item) => item.pattern === GLOBAL_KEY) || null,
    [rules.list]
  );

  const personalRules = useMemo(
    () => (rules.list || []).filter((item) => item.pattern !== GLOBAL_KEY),
    [rules.list]
  );

  const searchQuery = searchParams.get("q") || "";
  const urlDraft = searchParams.get("draft") === "1";
  const urlRule = searchParams.get("rule") || "";

  // 当新创建或重命名的规则落入 rules.list 后清理等待标记
  useEffect(() => {
    if (pendingPatternsRef.current.size === 0) return;
    personalRules.forEach((item) => {
      pendingPatternsRef.current.delete(item.pattern);
    });
  }, [personalRules]);

  const matchedPersonalRule = useMemo(() => {
    if (
      urlDraft ||
      !urlRule ||
      urlRule === GLOBAL_URL_VALUE ||
      urlRule === GLOBAL_KEY
    ) {
      return null;
    }
    return personalRules.find((item) => item.pattern === urlRule) || null;
  }, [personalRules, urlDraft, urlRule]);

  const isWaitingForPendingRule =
    Boolean(urlRule) &&
    !urlDraft &&
    urlRule !== GLOBAL_URL_VALUE &&
    urlRule !== GLOBAL_KEY &&
    !matchedPersonalRule &&
    pendingPatternsRef.current.has(urlRule);

  // 若 URL 指向不存在的规则（且非加载中/非刚创建等待态），安全回退到全局默认规则
  useEffect(() => {
    if (rules.isLoading || urlDraft) return;
    if (!urlRule || urlRule === GLOBAL_URL_VALUE) return;
    if (urlRule === GLOBAL_KEY) {
      updateParams((next) => next.set("rule", GLOBAL_URL_VALUE));
      return;
    }
    if (!matchedPersonalRule && !pendingPatternsRef.current.has(urlRule)) {
      updateParams((next) => next.set("rule", GLOBAL_URL_VALUE));
    }
  }, [matchedPersonalRule, rules.isLoading, updateParams, urlDraft, urlRule]);

  // URL 定位到第 8 条之后的个人规则时自动展开列表，确保左栏可见选中项
  useEffect(() => {
    if (!matchedPersonalRule || showAllRules) return;
    const index = personalRules.findIndex(
      (item) => item.pattern === matchedPersonalRule.pattern
    );
    if (index >= DEFAULT_VISIBLE_RULES) {
      setShowAllRules(true);
    }
  }, [matchedPersonalRule, personalRules, showAllRules]);

  const activeMode = urlDraft
    ? "draft"
    : matchedPersonalRule || isWaitingForPendingRule
      ? "personal"
      : "global";

  const activeRule =
    activeMode === "draft"
      ? null
      : activeMode === "personal"
        ? matchedPersonalRule
        : globalRule;

  const rawSelectionKey =
    activeMode === "draft"
      ? DRAFT_SELECTION_KEY
      : activeMode === "personal"
        ? urlRule
        : GLOBAL_KEY;

  const editorKey =
    pinnedEditor && pinnedEditor.targetKey === rawSelectionKey
      ? pinnedEditor.editorKey
      : `${navSeq}:${rawSelectionKey}`;

  useEffect(() => {
    if (pinnedEditor && pinnedEditor.targetKey !== rawSelectionKey) {
      setPinnedEditor(null);
    }
  }, [pinnedEditor, rawSelectionKey]);

  const activeFilter = searchQuery.trim().toLowerCase();
  const visiblePersonalRules = useMemo(() => {
    if (!activeFilter) return personalRules;
    return personalRules.filter((rule) => {
      const lowerPattern = rule.pattern.toLowerCase();
      return (
        lowerPattern.includes(activeFilter) ||
        activeFilter.includes(lowerPattern)
      );
    });
  }, [activeFilter, personalRules]);

  const shouldTruncate =
    !activeFilter &&
    !showAllRules &&
    visiblePersonalRules.length > DEFAULT_VISIBLE_RULES;
  const displayedPersonalRules = shouldTruncate
    ? visiblePersonalRules.slice(0, DEFAULT_VISIBLE_RULES)
    : visiblePersonalRules;
  const hiddenRulesCount =
    visiblePersonalRules.length - displayedPersonalRules.length;

  const handleSearchChange = useCallback(
    (nextValue) => {
      updateParams((next) => {
        if (nextValue) {
          next.set("q", nextValue);
        } else {
          next.delete("q");
        }
      });
    },
    [updateParams]
  );

  const handleSelectGlobal = useCallback(async () => {
    if (activeMode === "global") return;
    await flushEditorRef.current?.();
    setDraftTitle("");
    setPinnedEditor(null);
    setNavSeq((seq) => seq + 1);
    updateParams((next) => {
      next.delete("draft");
      next.set("rule", GLOBAL_URL_VALUE);
    });
  }, [activeMode, updateParams]);

  const handleSelectPersonal = useCallback(
    async (pattern) => {
      if (activeMode === "personal" && urlRule === pattern) return;
      await flushEditorRef.current?.();
      setDraftTitle("");
      setPinnedEditor(null);
      setNavSeq((seq) => seq + 1);
      updateParams((next) => {
        next.delete("draft");
        next.set("rule", pattern);
      });
    },
    [activeMode, updateParams, urlRule]
  );

  const handleStartDraft = useCallback(async () => {
    if (activeMode === "draft") return;
    await flushEditorRef.current?.();
    setDraftTitle("");
    setPinnedEditor(null);
    setNavSeq((seq) => seq + 1);
    updateParams((next) => {
      next.delete("rule");
      next.set("draft", "1");
    });
  }, [activeMode, updateParams]);

  const handleCancelDraft = useCallback(() => {
    setDraftTitle("");
    setPinnedEditor(null);
    setNavSeq((seq) => seq + 1);
    updateParams((next) => {
      next.delete("draft");
      next.set("rule", GLOBAL_URL_VALUE);
    });
  }, [updateParams]);

  const handleDraftCreated = useCallback(
    (createdPattern) => {
      pendingPatternsRef.current.add(createdPattern);
      setPinnedEditor({
        targetKey: createdPattern,
        editorKey,
      });
      setDraftTitle("");
      updateParams((next) => {
        next.delete("draft");
        next.set("rule", createdPattern);
      });
    },
    [editorKey, updateParams]
  );

  const handlePatternRenameStart = useCallback(
    (previousPattern, nextPattern) => {
      pendingPatternsRef.current.add(previousPattern);
      pendingPatternsRef.current.add(nextPattern);
    },
    []
  );

  const handlePatternRenamed = useCallback(
    (previousPattern, nextPattern) => {
      pendingPatternsRef.current.delete(previousPattern);
      pendingPatternsRef.current.add(nextPattern);
      setPinnedEditor({
        targetKey: nextPattern,
        editorKey,
      });
      updateParams((next) => {
        next.delete("draft");
        next.set("rule", nextPattern);
      });
    },
    [editorKey, updateParams]
  );

  const handlePatternRenameFailed = useCallback(
    (previousPattern, nextPattern) => {
      pendingPatternsRef.current.delete(previousPattern);
      pendingPatternsRef.current.delete(nextPattern);
    },
    []
  );

  const handleDeletedRule = useCallback(
    (deletedPattern) => {
      const idx = personalRules.findIndex(
        (item) => item.pattern === deletedPattern
      );
      const fallbackRule =
        personalRules[idx + 1] || personalRules[idx - 1] || null;
      setPinnedEditor(null);
      setNavSeq((seq) => seq + 1);
      updateParams((next) => {
        next.delete("draft");
        next.set(
          "rule",
          fallbackRule ? fallbackRule.pattern : GLOBAL_URL_VALUE
        );
      });
    },
    [personalRules, updateParams]
  );

  const handleImportData = useCallback(
    async (data) => {
      try {
        const parsed = JSON.parse(data);
        if (
          !Array.isArray(parsed) ||
          parsed.some(
            (item) =>
              !item ||
              typeof item !== "object" ||
              Array.isArray(item) ||
              typeof item.pattern !== "string"
          )
        ) {
          alert.error(i18n("import_failed"));
          return;
        }
        await rules.merge(parsed);
        alert.success(i18n("import_success"));
      } catch (err) {
        kissLog("import rules", err);
        alert.error(i18n("import_failed"));
      }
    },
    [alert, i18n, rules]
  );

  const handleImportFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileName = (file.name || "").toLowerCase();
    const matchesMime = Boolean(file.type) && file.type.includes("json");
    if (!matchesMime && !fileName.endsWith(".json")) {
      alert.error(i18n("error_wrong_file_type"));
      return;
    }
    const reader = new FileReader();
    reader.onload = async (loadEvent) => {
      await handleImportData(loadEvent.target.result);
    };
    reader.onerror = () => {
      alert.error(i18n("import_failed"));
    };
    reader.readAsText(file);
  };

  const handleTriggerImport = () => {
    setActionsAnchorEl(null);
    if (importInputRef.current) {
      importInputRef.current.value = "";
      importInputRef.current.click();
    }
  };

  const handleExport = () => {
    setActionsAnchorEl(null);
    try {
      const data = JSON.stringify([...rules.list], null, 2);
      downloadBlobFile(data, `immer-rules_v2_${Date.now()}.json`);
    } catch (err) {
      kissLog("export rules", err);
      alert.error(i18n("export_failed"));
    }
  };

  const handleClearAll = async () => {
    setActionsAnchorEl(null);
    const isConfirmed = await confirm({
      message: i18n("clear_all_rules_confirm"),
      confirmText: i18n("clear_personal_rules"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });
    if (!isConfirmed) return;
    try {
      await rules.clear();
      setDraftTitle("");
      setPinnedEditor(null);
      setNavSeq((seq) => seq + 1);
      updateParams((next) => {
        next.delete("draft");
        next.delete("q");
        next.set("rule", GLOBAL_URL_VALUE);
      });
      alert.success(i18n("clear_success"));
    } catch (err) {
      kissLog("clear rules", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const isLoading = rules.isLoading || !globalRule;

  return (
    <Box data-setting-id="rules">
      <SettingsDisclosure label={i18n("usage_guide")} defaultOpen={false}>
        <ul>
          <li>{i18n("rules_warn_1")}</li>
          <li>{i18n("rules_warn_2")}</li>
          <li>{i18n("rules_warn_3")}</li>
        </ul>
      </SettingsDisclosure>

      {isLoading ? (
        <RulesWorkbenchSkeleton />
      ) : (
        <Box className="kt-master-detail">
          <Box className="kt-master-rail">
            <Box className="kt-master-rail__header">
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={activeMode === "draft"}
                onClick={() => void handleStartDraft()}
                sx={{ flex: 1 }}
              >
                {i18n("new_rule")}
              </Button>
              <Tooltip title={i18n("rules_more_actions")}>
                <IconButton
                  size="small"
                  aria-label={i18n("rules_more_actions")}
                  aria-controls={
                    actionsMenuOpen ? "rules-more-menu" : undefined
                  }
                  aria-haspopup="menu"
                  aria-expanded={actionsMenuOpen ? "true" : undefined}
                  onClick={(event) => setActionsAnchorEl(event.currentTarget)}
                >
                  <MoreHorizRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>

            {(personalRules.length > 0 || searchQuery) && (
              <Box sx={{ mb: 1 }}>
                <TextField
                  size="small"
                  hiddenLabel
                  fullWidth
                  value={searchQuery}
                  onChange={(event) => handleSearchChange(event.target.value)}
                  placeholder={i18n("search_personal_rules")}
                  inputProps={{ "aria-label": i18n("search_personal_rules") }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRoundedIcon fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: searchQuery ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          edge="end"
                          aria-label={i18n("apis_clear_search")}
                          onClick={() => handleSearchChange("")}
                        >
                          <CloseRoundedIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : undefined,
                  }}
                />
              </Box>
            )}

            <List
              disablePadding
              className="kt-master-rail__list"
              aria-label={i18n("options_site_rules")}
            >
              <ListItem disablePadding className="kt-master-row">
                <ListItemButton
                  className="kt-master-row__btn"
                  selected={activeMode === "global"}
                  aria-current={activeMode === "global" ? "true" : undefined}
                  onClick={() => void handleSelectGlobal()}
                >
                  <PublicRoundedIcon
                    fontSize="small"
                    className="kt-master-row__icon"
                  />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <span className="kt-master-row__title">
                      {i18n("rules_global_default")}
                    </span>
                  </Box>
                </ListItemButton>
              </ListItem>

              <li className="kt-master-rail__group">
                {i18n("options_site_rules")}
              </li>

              {activeMode === "draft" && (
                <ListItem disablePadding className="kt-master-row">
                  <ListItemButton
                    className="kt-master-row__btn"
                    selected
                    aria-current="true"
                  >
                    <LanguageRoundedIcon
                      fontSize="small"
                      className="kt-master-row__icon"
                    />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <span className="kt-master-row__title">
                        {draftTitle || i18n("rules_draft_title")}
                      </span>
                    </Box>
                  </ListItemButton>
                </ListItem>
              )}

              {displayedPersonalRules.length > 0 ? (
                <>
                  {displayedPersonalRules.map((rule) => {
                    const selected =
                      activeMode === "personal" &&
                      activeRule?.pattern === rule.pattern;
                    const disabled = rule.enabled === false;
                    return (
                      <ListItem
                        key={rule.pattern}
                        disablePadding
                        className="kt-master-row"
                      >
                        <ListItemButton
                          className="kt-master-row__btn"
                          selected={selected}
                          aria-current={selected ? "true" : undefined}
                          onClick={() =>
                            void handleSelectPersonal(rule.pattern)
                          }
                        >
                          <LanguageRoundedIcon
                            fontSize="small"
                            className="kt-master-row__icon"
                          />
                          <Box
                            sx={{
                              minWidth: 0,
                              flex: 1,
                              opacity: disabled ? 0.58 : 1,
                            }}
                          >
                            <span className="kt-master-row__title">
                              {rule.pattern}
                            </span>
                            {disabled && (
                              <span className="kt-master-row__secondary">
                                {i18n("rule_disabled")}
                              </span>
                            )}
                          </Box>
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                  {!activeFilter &&
                    personalRules.length > DEFAULT_VISIBLE_RULES && (
                      <li className="kt-master-rail__more-item">
                        <Button
                          size="small"
                          variant="text"
                          className="kt-master-rail__more-btn"
                          onClick={() => setShowAllRules((prev) => !prev)}
                        >
                          {showAllRules
                            ? i18n("show_less_items")
                            : i18n("show_more_items").replace(
                                "{count}",
                                String(hiddenRulesCount)
                              )}
                        </Button>
                      </li>
                    )}
                </>
              ) : activeFilter ? (
                <li className="kt-master-rail__empty">
                  <Box component="p" sx={{ m: "0 0 8px" }}>
                    {i18n("rules_no_results")}
                  </Box>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => handleSearchChange("")}
                  >
                    {i18n("apis_clear_search")}
                  </Button>
                </li>
              ) : activeMode !== "draft" ? (
                <li className="kt-master-rail__empty">
                  {i18n("rules_personal_empty_desc")}
                </li>
              ) : null}
            </List>
          </Box>

          <Box className="kt-master-detail-pane">
            {(activeMode === "draft" ||
              activeRule ||
              isWaitingForPendingRule) && (
              <RuleDetailEditor
                key={editorKey}
                mode={activeMode}
                rule={activeRule}
                rules={rules}
                globalRule={globalRule}
                onDraftCreated={handleDraftCreated}
                onPatternRenameStart={handlePatternRenameStart}
                onPatternRenamed={handlePatternRenamed}
                onPatternRenameFailed={handlePatternRenameFailed}
                onCancelDraft={handleCancelDraft}
                onDeleted={handleDeletedRule}
                onDraftTitleChange={setDraftTitle}
                flushRef={flushEditorRef}
              />
            )}
          </Box>
        </Box>
      )}

      <Menu
        id="rules-more-menu"
        anchorEl={actionsAnchorEl}
        open={actionsMenuOpen}
        onClose={() => setActionsAnchorEl(null)}
      >
        <MenuItem onClick={handleTriggerImport}>
          <ListItemIcon>
            <FileUploadIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{i18n("import_rules")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleExport}>
          <ListItemIcon>
            <FileDownloadIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{i18n("export_rules")}</ListItemText>
        </MenuItem>
        {personalRules.length > 0 && (
          <MenuItem onClick={handleClearAll} sx={{ color: "error.main" }}>
            <ListItemIcon sx={{ color: "inherit" }}>
              <ClearAllIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{i18n("clear_personal_rules")}</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <input
        ref={importInputRef}
        type="file"
        accept=".json"
        onChange={handleImportFileChange}
        hidden
      />
    </Box>
  );
}
