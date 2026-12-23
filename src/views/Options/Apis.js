import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import CodeField from "./CodeField";
import Button from "@mui/material/Button";
import ButtonGroup from "@mui/material/ButtonGroup";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LoadingButton from "@mui/lab/LoadingButton";
import MenuItem from "@mui/material/MenuItem";
import { useI18n } from "../../hooks/I18n";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import SwapVertIcon from "@mui/icons-material/SwapVert";
import PushPinIcon from "@mui/icons-material/PushPin";
import DeleteIcon from "@mui/icons-material/Delete";
import BlockIcon from "@mui/icons-material/Block";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import Alert from "@mui/material/Alert";
import Menu from "@mui/material/Menu";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import Tooltip from "@mui/material/Tooltip";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import CheckBoxRoundedIcon from "@mui/icons-material/CheckBoxRounded";
import CheckBoxOutlineBlankRoundedIcon from "@mui/icons-material/CheckBoxOutlineBlankRounded";
import Link from "@mui/material/Link";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandInFlow from "../../components/ExpandInFlow";
import { useRules } from "../../hooks/Rules";
import {
  FieldHelpTooltip,
  SettingsAdvanced,
  SettingsCard,
  SettingsDisclosure,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from "./SettingsCard";
import { useSetting } from "../../hooks/Setting";
import { useAlert } from "../../hooks/Alert";
import {
  API_SORT_MODES,
  getApiDisplayName,
  getApiSortMode,
  useApiList,
  useApiItem,
} from "../../hooks/Api";
import { useConfirm } from "../../hooks/Confirm";
import { resolveApiPromptSettings } from "../../config/prompt";
import { apiTranslate } from "../../apis";
import { fetchModelCatalog } from "../../libs/modelList";
import { testApiConnection } from "../../libs/testConnection";
import { kissLog } from "../../libs/log";
import { getPresetModels } from "../../config/presetModels";
import Box from "@mui/material/Box";
import ReusableAutocomplete from "./ReusableAutocomplete";
import {
  OPT_TRANS_DEEPLX,
  OPT_TRANS_DEEPLFREE,
  OPT_TRANS_MICROSOFT,
  OPT_TRANS_CUSTOMIZE,
  OPT_TRANS_BUILTINAI,
  OPT_TRANS_QWENMT,
  OPT_TRANS_YANDEX,
  OPT_TRANS_YANDEXFREE,
  OPT_TRANS_OPENROUTER,
  OPT_TRANS_GEMINI,
  OPT_TRANS_GEMINI_2,
  DEFAULT_FETCH_LIMIT,
  DEFAULT_FETCH_INTERVAL,
  DEFAULT_HTTP_TIMEOUT,
  DEFAULT_BATCH_INTERVAL,
  DEFAULT_BATCH_SIZE,
  DEFAULT_BATCH_LENGTH,
  DEFAULT_BATCH_CONCURRENCY,
  DEFAULT_CONTEXT_SIZE,
  OPT_ALL_TRANS_TYPES,
  API_SPE_TYPES,
  BUILTIN_STONES,
  BUILTIN_PLACEHOLDERS,
  BUILTIN_PLACETAGS,
  OPT_TRANS_AZUREAI,
  THINKING_API_REGISTRY,
  getOpenRouterThinkingCapability,
  getThinkingCapability,
  isThinkingMinimumFallback,
  normalizeThinkingSettings,
  DEFAULT_NOBATCH_PROMPT_SLUG,
  DEFAULT_BATCH_PROMPT_SLUG,
  DEFAULT_SUBTITLE_PROMPT_SLUG,
  DEFAULT_DICTIONARY_PROMPT_SLUG,
  PROMPT_CATEGORY_BATCH_SYSTEM,
  getAllTranslationPromptOptions,
  getTranslationPromptDisplayName,
  getDictionaryPromptOptions,
  getPromptDisplayName,
  getSubtitlePromptOptions,
  getApiKeyUrl,
  URL_CUSTOM_API_EXAMPLE,
} from "../../config";
import ValidationInput from "../../hooks/ValidationInput";
import { usePromptList } from "../../hooks/Prompt";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import {
  configuredByokApis,
  apiRequiresKey,
  apiTypeOf,
  isMissingRequiredApiKey,
  isBuiltinAiSupported,
} from "../../libs/apiKey";

const AUTO_SAVE_DEBOUNCE_MS = 400;
const DEFAULT_VISIBLE_API_COUNT = 8;
const API_LIST_CONTROL_SIZE = 24;
const API_LIST_CONTROL_GAP = 0.5;

const JSON_FIELDS = new Set(["customHeader", "customBody"]);

const NUMERIC_FIELD_RULES = {
  temperature: { min: 0, max: 2, isFloat: true },
  maxTokens: { min: 0, max: 1000000, isFloat: false },
  contextSize: { min: 1, max: 20, isFloat: false },
  batchInterval: { min: 10, max: 10000, isFloat: false },
  batchSize: { min: 1, max: 100, isFloat: false },
  batchLength: { min: 1000, max: 100000, isFloat: false },
  batchConcurrency: { min: 1, max: 100, isFloat: false },
  fetchLimit: { min: 1, max: 100, isFloat: false },
  fetchInterval: { min: 0, max: 5000, isFloat: false },
  httpTimeout: { min: 1, max: 600, isFloat: false },
  rootMargin: { min: 0, max: 10000, isFloat: false },
};

const STONE_I18N_KEYS = {
  formal: "stone_formal",
  casual: "stone_casual",
  neutral: "stone_neutral",
  technical: "stone_technical",
  marketing: "stone_marketing",
  literary: "stone_literary",
  academic: "stone_academic",
  legal: "stone_legal",
  literal: "stone_literal",
  idiomatic: "stone_idiomatic",
  transcreation: "stone_transcreation",
  "machine-like": "stone_machine",
  machine: "stone_machine",
  concise: "stone_concise",
};

const apiListControlSx = {
  width: API_LIST_CONTROL_SIZE,
  height: API_LIST_CONTROL_SIZE,
  flex: `0 0 ${API_LIST_CONTROL_SIZE}px`,
};

const apiFieldsGridSx = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 2,
  width: "100%",
  "& > *": {
    minWidth: 0,
  },
  "@container api-detail (min-width: 480px)": {
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  },
};

const headerToggleLabelSx = {
  display: "inline-flex",
  alignItems: "center",
  gap: 0.75,
  fontSize: "var(--kt-settings-font-size)",
  fontWeight: 500,
  color: "var(--kt-on)",
  userSelect: "none",
};

function getStoneLabel(value, i18n) {
  if (!value) return "";
  const key = STONE_I18N_KEYS[String(value).toLowerCase()];
  return key ? i18n(key) : value;
}

function getApiCategoryLabel(apiType, i18n) {
  if (apiType === OPT_TRANS_CUSTOMIZE) {
    return i18n("service_category_custom");
  }
  if (API_SPE_TYPES.ai.has(apiType)) {
    return i18n("service_category_ai");
  }
  if (API_SPE_TYPES.machine.has(apiType)) {
    if (
      apiType === OPT_TRANS_DEEPLFREE ||
      apiType === OPT_TRANS_YANDEXFREE ||
      apiType === OPT_TRANS_MICROSOFT
    ) {
      return i18n("service_category_free_machine");
    }
    return i18n("service_category_machine");
  }
  return i18n("service_category_machine");
}

function validateJsonField(text, i18n) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";
  try {
    const candidate = trimmed.startsWith("{") ? trimmed : `{${trimmed}}`;
    const parsed = JSON.parse(candidate);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return i18n("code_invalid_json");
    }
    return "";
  } catch {
    return i18n("code_invalid_json");
  }
}

function validateNumericField(name, value, i18n) {
  const rule = NUMERIC_FIELD_RULES[name];
  if (!rule) return "";
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return i18n("validation_number_invalid");
  }
  if (!rule.isFloat && !Number.isInteger(value)) {
    return i18n("validation_integer_only");
  }
  if (value < rule.min || value > rule.max) {
    return i18n("validation_range")
      .replace("{min}", rule.min)
      .replace("{max}", rule.max);
  }
  return "";
}

function isPrimaryListedApi(api) {
  return (
    !api.isDisabled ||
    Boolean(String(api.key || "").trim()) ||
    !API_SPE_TYPES.builtin.has(api.apiSlug)
  );
}

function describeConnectionResult(result, i18n) {
  if (!result) return null;
  if (result.availability) {
    if (
      result.availability === "readily" ||
      result.availability === "available"
    ) {
      return {
        ok: true,
        text: i18n("builtin_ai_status_readily"),
      };
    }
    if (
      result.availability === "after-download" ||
      result.availability === "downloadable" ||
      result.availability === "downloading"
    ) {
      return {
        ok: true,
        text: i18n("builtin_ai_status_after_download"),
      };
    }
    return {
      ok: false,
      text: i18n("builtin_ai_status_unavailable"),
    };
  }
  if (result.ok) {
    return {
      ok: true,
      text: result.models.length
        ? i18n("test_connection_ok")
        : i18n("test_connection_ok_empty"),
    };
  }
  const text = i18n(result.message);
  if (
    result.kind === "http" &&
    result.message !== "test_connection_invalid_key" &&
    result.status
  ) {
    return { ok: false, text: `${text} (HTTP ${result.status})` };
  }
  return { ok: false, text };
}

function FieldLabel({ label, tooltip, htmlFor, status, extra }) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1,
        mb: 0.75,
        minHeight: 22,
        flexWrap: "wrap",
      }}
    >
      <Box
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.5,
          minWidth: 0,
          flexWrap: "wrap",
        }}
      >
        <Box
          component={htmlFor ? "label" : "span"}
          htmlFor={htmlFor}
          sx={{
            color: "var(--kt-on)",
            fontSize: "var(--kt-text-sm, 0.8125rem)",
            fontWeight: 600,
            lineHeight: 1.4,
          }}
        >
          {label}
        </Box>
        {tooltip && (
          <FieldHelpTooltip
            title={tooltip}
            label={typeof label === "string" ? label : undefined}
          />
        )}
        {status}
      </Box>
      {extra}
    </Box>
  );
}

function ApiTestSplitButton({
  api,
  canTestConnection,
  connectionLoading,
  requestSeqRef,
  mountedRef,
  onBeforeTest,
  onTestConnection,
  onTranslateResult,
}) {
  const i18n = useI18n();
  const { setting: { prompts, subtitleSetting } = {} } = useSetting();
  const [loading, setLoading] = useState(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState(null);
  const menuOpen = Boolean(menuAnchorEl);
  const isBusy = loading || connectionLoading;

  useEffect(() => {
    setLoading(false);
  }, [api?.apiSlug, api?.apiType, api?.key, api?.url, connectionLoading]);

  const handleApiTest = async () => {
    setMenuAnchorEl(null);
    const requestId = requestSeqRef ? ++requestSeqRef.current : 0;
    onBeforeTest?.();
    onTranslateResult?.(null);
    const text = "The quick brown fox jumps over the lazy dog.";
    try {
      setLoading(true);
      const apiSetting = resolveApiPromptSettings(
        { ...api },
        prompts,
        subtitleSetting
      );

      // 样句是英文，连通测试固定译成简体中文。
      const fromLang = "en";
      const toLang = "zh-CN";

      const { trText } = await apiTranslate({
        text,
        fromLang,
        toLang,
        apiSetting,
        useCache: false,
        usePool: false,
      });
      if (
        (mountedRef && !mountedRef.current) ||
        (requestSeqRef && requestSeqRef.current !== requestId)
      ) {
        return;
      }
      if (!trText) {
        throw new Error("empty result");
      }
      onTranslateResult?.({
        kind: "translate",
        ok: true,
        summary: i18n("test_success"),
        sourceText: text,
        translatedText: trText,
      });
    } catch (err) {
      if (
        (mountedRef && !mountedRef.current) ||
        (requestSeqRef && requestSeqRef.current !== requestId)
      ) {
        return;
      }
      let msg = err?.message || String(err || "");
      try {
        msg = JSON.stringify(JSON.parse(msg), null, 2);
      } catch (_err) {
        // skip
      }
      onTranslateResult?.({
        kind: "translate",
        ok: false,
        summary: i18n("test_failed"),
        rawError: msg,
      });
    } finally {
      if (
        (!mountedRef || mountedRef.current) &&
        (!requestSeqRef || requestSeqRef.current === requestId)
      ) {
        setLoading(false);
      }
    }
  };

  if (!canTestConnection) {
    return (
      <LoadingButton
        size="small"
        variant="outlined"
        onClick={handleApiTest}
        loading={loading}
      >
        {i18n("test_translate")}
      </LoadingButton>
    );
  }

  return (
    <>
      <ButtonGroup size="small" variant="outlined">
        <LoadingButton
          size="small"
          variant="outlined"
          onClick={handleApiTest}
          loading={isBusy}
        >
          {i18n("test_translate")}
        </LoadingButton>
        <Button
          size="small"
          variant="outlined"
          disabled={isBusy}
          aria-label={i18n("test_connection")}
          aria-controls={menuOpen ? "api-test-split-menu" : undefined}
          aria-haspopup="menu"
          aria-expanded={menuOpen ? "true" : undefined}
          onClick={(event) => setMenuAnchorEl(event.currentTarget)}
          sx={{ minWidth: 32, px: 0.75 }}
        >
          <KeyboardArrowDownIcon fontSize="small" />
        </Button>
      </ButtonGroup>
      <Menu
        id="api-test-split-menu"
        anchorEl={menuAnchorEl}
        open={menuOpen}
        onClose={() => setMenuAnchorEl(null)}
      >
        <MenuItem onClick={handleApiTest}>{i18n("test_translate")}</MenuItem>
        <MenuItem
          onClick={() => {
            setMenuAnchorEl(null);
            onBeforeTest?.();
            onTestConnection();
          }}
        >
          {i18n("test_connection")}
        </MenuItem>
      </Menu>
    </>
  );
}

/**
 * 敏感文本输入框。
 * 默认掩码展示，显隐按钮与实际明文展示态保持一致，兼容单行与多行密钥输入。
 */
function SensitiveTextField({
  value = "",
  onChange,
  onFocus,
  onBlur,
  multiline = false,
  inputProps,
  InputProps,
  toggleLabel,
  ...props
}) {
  const i18n = useI18n();
  const [visible, setVisible] = useState(false);
  const displayValue =
    !multiline || visible
      ? value
      : String(value)
          .split("\n")
          .map((line) => (line ? "•".repeat(Math.min(line.length, 24)) : ""))
          .join("\n");
  const fieldName = toggleLabel || i18n("api_key");
  const toggleActionLabel = `${i18n(visible ? "hide" : "show")} ${fieldName}`;

  const handleFocus = (e) => {
    onFocus?.(e);
    if (multiline) {
      setVisible(true);
    }
  };

  const handleBlur = (e) => {
    onBlur?.(e);
    if (multiline) {
      setVisible(false);
    }
  };

  return (
    <TextField
      {...props}
      multiline={multiline}
      type={multiline ? undefined : visible ? "text" : "password"}
      value={displayValue}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={!multiline || visible ? onChange : undefined}
      inputProps={{
        ...inputProps,
        readOnly: multiline ? !visible : inputProps?.readOnly,
      }}
      InputProps={{
        ...InputProps,
        endAdornment: (
          <InputAdornment position="end">
            <IconButton
              size="small"
              edge="end"
              title={toggleActionLabel}
              aria-label={toggleActionLabel}
              aria-pressed={visible}
              onClick={() => setVisible((prev) => !prev)}
              onMouseDown={(e) => e.preventDefault()}
            >
              {visible ? <VisibilityOffIcon /> : <VisibilityIcon />}
            </IconButton>
          </InputAdornment>
        ),
      }}
    />
  );
}

function ApiHookFields({ apiSlug, reqHook, resHook, onChange, onBlur, i18n }) {
  return (
    <>
      <Box>
        <FieldLabel
          label={i18n("request_hook")}
          tooltip={i18n("request_hook_helper")}
          htmlFor={`api-req-hook-${apiSlug}`}
        />
        <CodeField
          id={`api-req-hook-${apiSlug}`}
          size="small"
          fullWidth
          hiddenLabel
          name="reqHook"
          value={reqHook}
          onChange={onChange}
          onBlur={onBlur}
          maxRows={10}
          placeholder="(text, from, to, url, key) => [url, { method: 'POST', ... }]"
          inputProps={{ "aria-label": i18n("request_hook") }}
        />
      </Box>
      <Box>
        <FieldLabel
          label={i18n("response_hook")}
          tooltip={i18n("response_hook_helper")}
          htmlFor={`api-res-hook-${apiSlug}`}
        />
        <CodeField
          id={`api-res-hook-${apiSlug}`}
          size="small"
          fullWidth
          hiddenLabel
          name="resHook"
          value={resHook}
          onChange={onChange}
          onBlur={onBlur}
          maxRows={10}
          placeholder="(res, text, from, to) => [translatedText, isSame]"
          inputProps={{ "aria-label": i18n("response_hook") }}
        />
      </Box>
    </>
  );
}

function ApiDiagnosticCard({ diagnostic, apiName, onSetDefault, onDismiss }) {
  const i18n = useI18n();
  const alert = useAlert();
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    setShowRaw(false);
  }, [diagnostic]);

  if (!diagnostic) return null;

  const handleCopyError = async () => {
    try {
      await navigator.clipboard.writeText(
        diagnostic.rawError || diagnostic.summary || ""
      );
      alert.success(i18n("copy_success"));
    } catch {
      alert.error(i18n("copy_failed"));
    }
  };

  return (
    <Box
      className={`kt-api-diagnostic ${
        diagnostic.ok ? "kt-api-diagnostic--ok" : "kt-api-diagnostic--fail"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="kt-api-diagnostic__head">
        <div className="kt-api-diagnostic__status">
          <span>{diagnostic.summary}</span>
        </div>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          {diagnostic.ok && onSetDefault && (
            <Button
              size="small"
              variant="text"
              onClick={onSetDefault}
              title={`${i18n("set_as_default_service")}: ${apiName}`}
            >
              {i18n("set_as_default_service")}
            </Button>
          )}
          {!diagnostic.ok && diagnostic.rawError && (
            <>
              <Button
                size="small"
                variant="text"
                onClick={() => setShowRaw((prev) => !prev)}
              >
                {i18n("raw_error_details")}
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<ContentCopyRoundedIcon fontSize="small" />}
                onClick={handleCopyError}
              >
                {i18n("copy_error")}
              </Button>
            </>
          )}
          <IconButton
            size="small"
            aria-label={i18n("close_label")}
            onClick={onDismiss}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </div>
      {diagnostic.ok && diagnostic.translatedText && (
        <div className="kt-api-diagnostic__sample">
          <span className="kt-api-diagnostic__src">
            {diagnostic.sourceText}
          </span>
          <span className="kt-api-diagnostic__tr">
            {diagnostic.translatedText}
          </span>
        </div>
      )}
      {!diagnostic.ok && diagnostic.rawError && (
        <ExpandInFlow open={showRaw}>
          <pre className="kt-api-diagnostic__raw">{diagnostic.rawError}</pre>
        </ExpandInFlow>
      )}
    </Box>
  );
}

function ApiFields({
  apiSlug,
  deleteApi,
  copyApi,
  autoFocus = false,
  onAutoFocusConsumed,
}) {
  const { api, update, reset } = useApiItem(apiSlug);
  const { prompts } = usePromptList();
  const rules = useRules();
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();

  const [formData, setFormData] = useState(() => api || {});
  const [fieldErrors, setFieldErrors] = useState({});
  const [modelOptions, setModelOptions] = useState([]);
  const [modelThinkingCapabilities, setModelThinkingCapabilities] = useState(
    {}
  );
  const modelThinkingCapabilitiesRef = useRef({});
  const [modelListStatus, setModelListStatus] = useState("idle");
  const [modelListError, setModelListError] = useState("");
  const [diagnostic, setDiagnostic] = useState(null);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const [actionsAnchorEl, setActionsAnchorEl] = useState(null);
  const actionsMenuOpen = Boolean(actionsAnchorEl);

  const requestedModelListKeyRef = useRef("");
  const modelListRequestIdRef = useRef(0);
  const lastSyncedApiRef = useRef(api);
  const pendingOpenRouterResolutionRef = useRef(false);
  const debounceTimerRef = useRef(null);
  const errorTimersRef = useRef({});
  const pendingPatchRef = useRef({});
  const updateRef = useRef(update);
  updateRef.current = update;
  const alertRef = useRef(alert);
  alertRef.current = alert;
  const i18nRef = useRef(i18n);
  i18nRef.current = i18n;

  const urlInputRef = useRef(null);
  const keyInputRef = useRef(null);
  const apiNameInputRef = useRef(null);

  const persistPatch = useCallback((patch) => {
    if (!patch || Object.keys(patch).length === 0) return;
    Promise.resolve(updateRef.current(patch)).catch((err) => {
      kissLog("save api setting", err);
      alertRef.current.error(i18nRef.current("error_got_some_wrong"));
      setFormData((prev) =>
        lastSyncedApiRef.current
          ? { ...lastSyncedApiRef.current, ...pendingPatchRef.current }
          : prev
      );
    });
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    Object.values(errorTimersRef.current).forEach((timerId) => {
      if (timerId) window.clearTimeout(timerId);
    });
    errorTimersRef.current = {};
  }, []);

  const cancelPendingCommit = useCallback(() => {
    clearPendingTimers();
    pendingPatchRef.current = {};
  }, [clearPendingTimers]);

  const flushPendingCommit = useCallback(() => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const patch = pendingPatchRef.current;
    if (!patch || Object.keys(patch).length === 0) return;
    pendingPatchRef.current = {};
    persistPatch(patch);
  }, [persistPatch]);

  const schedulePendingCommit = useCallback(
    (patch) => {
      if (!patch || Object.keys(patch).length === 0) return;
      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...patch,
      };
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        flushPendingCommit();
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [flushPendingCommit]
  );

  const commitInstantPatch = useCallback(
    (patch) => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const mergedPatch = {
        ...pendingPatchRef.current,
        ...patch,
      };
      pendingPatchRef.current = {};
      persistPatch(mergedPatch);
    },
    [persistPatch]
  );

  useLayoutEffect(() => {
    const previousApi = lastSyncedApiRef.current;
    setFormData((currentFormData) => {
      if (
        !api ||
        currentFormData?.apiSlug !== apiSlug ||
        previousApi?.apiSlug !== apiSlug
      ) {
        return api || {};
      }

      // 保留正在编辑中或未落盘的草稿字段，避免远端同步或回声覆盖输入。
      const draftChanges = Object.fromEntries(
        Object.entries(currentFormData).filter(
          ([key, value]) =>
            JSON.stringify(value) !== JSON.stringify(previousApi[key])
        )
      );
      const nextFormData = { ...api, ...draftChanges };
      if (
        Boolean(nextFormData.isDisabled) !== Boolean(currentFormData.isDisabled)
      ) {
        nextFormData.sortOrder = api.sortOrder;
      }
      return nextFormData;
    });
    lastSyncedApiRef.current = api;
  }, [api, apiSlug]);

  useEffect(
    () => () => {
      modelListRequestIdRef.current += 1;
      Object.values(errorTimersRef.current).forEach((timerId) => {
        if (timerId) window.clearTimeout(timerId);
      });
      errorTimersRef.current = {};
      flushPendingCommit();
    },
    [flushPendingCommit]
  );

  const activeFormData = useMemo(
    () => (formData?.apiSlug === apiSlug ? formData : api || {}),
    [api, apiSlug, formData]
  );

  const {
    url = "",
    key = "",
    model = "",
    apiType,
    customHeader = "",
    customBody = "",
    fetchLimit = DEFAULT_FETCH_LIMIT,
    fetchInterval = DEFAULT_FETCH_INTERVAL,
    httpTimeout = DEFAULT_HTTP_TIMEOUT,
    reqHook = "",
    resHook = "",
    temperature = 0,
    maxTokens = 20480,
    apiName = "",
    isDisabled = false,
    useBatchFetch = false,
    useStream = false,
    streamRenderMode = "disabled",
    transAllnow = false,
    rootMargin = 500,
    batchInterval = DEFAULT_BATCH_INTERVAL,
    batchSize = DEFAULT_BATCH_SIZE,
    batchLength = DEFAULT_BATCH_LENGTH,
    batchConcurrency = DEFAULT_BATCH_CONCURRENCY,
    useContext = false,
    contextSize = DEFAULT_CONTEXT_SIZE,
    tone = "neutral",
    placeholder = BUILTIN_PLACEHOLDERS[0],
    placetag = BUILTIN_PLACETAGS[0],
    placetagFormat = "compact",
    region = "",
    folderId = "",
    sortOrder = 0,
    aiTerms = "",
    thinkingMode = "disabled",
    thinkingEffort = "_default",
    batchPromptSlug = "",
    nobatchPromptSlug = "",
    subtitlePromptSlug = "",
    dictPromptSlug = "",
  } = activeFormData;

  const isBuiltin = apiTypeOf(activeFormData) === OPT_TRANS_BUILTINAI;
  const builtinAvailable = isBuiltinAiSupported();
  const isBuiltinUnsupported = isBuiltin && !builtinAvailable;
  const contextForcesSerialBatch =
    useContext && API_SPE_TYPES.context.has(apiType);
  const showKeyField =
    (!API_SPE_TYPES.machine.has(apiType) || apiType === OPT_TRANS_QWENMT) &&
    apiType !== OPT_TRANS_BUILTINAI;
  const apiKeyUrl = getApiKeyUrl(activeFormData);
  const requiresKey =
    apiRequiresKey(activeFormData) && apiType !== OPT_TRANS_CUSTOMIZE;
  const isKeyEmpty = !key || !String(key).trim();
  const canTestConnection = showKeyField || isBuiltin;
  const connectionRequestRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      connectionRequestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!autoFocus) return;
    const target =
      apiType === OPT_TRANS_CUSTOMIZE
        ? urlInputRef.current || apiNameInputRef.current
        : showKeyField && !url
          ? urlInputRef.current ||
            keyInputRef.current ||
            apiNameInputRef.current
          : showKeyField && requiresKey
            ? keyInputRef.current ||
              urlInputRef.current ||
              apiNameInputRef.current
            : apiNameInputRef.current;
    target?.focus?.();
    onAutoFocusConsumed?.();
  }, [apiType, autoFocus, onAutoFocusConsumed, requiresKey, showKeyField, url]);

  useEffect(() => {
    modelListRequestIdRef.current += 1;
    setModelOptions([]);
    setModelListStatus("idle");
    setModelListError("");
    setModelThinkingCapabilities({});
    modelThinkingCapabilitiesRef.current = {};
    requestedModelListKeyRef.current = "";
    pendingOpenRouterResolutionRef.current = false;
  }, [url, key]);

  useEffect(() => {
    connectionRequestRef.current += 1;
    setDiagnostic(null);
    setConnectionLoading(false);
  }, [apiSlug, apiType, key, url]);

  const computeFieldUpdate = useCallback(
    (name, value, baseData) => {
      const shouldNormalizeThinking = [
        "model",
        "url",
        "thinkingMode",
        "thinkingEffort",
      ].includes(name);

      let cachedOpenRouterMetadata;
      if (
        baseData.apiType === OPT_TRANS_OPENROUTER &&
        shouldNormalizeThinking
      ) {
        const nextModel = name === "model" ? value : baseData.model;
        const nextOpenRouterMode =
          name === "thinkingMode" ? value : baseData.thinkingMode;
        cachedOpenRouterMetadata =
          modelThinkingCapabilitiesRef.current[nextModel];
        const cachedOpenRouterCapability = getOpenRouterThinkingCapability(
          nextModel,
          cachedOpenRouterMetadata
        );
        pendingOpenRouterResolutionRef.current =
          nextOpenRouterMode !== "auto" && !cachedOpenRouterCapability;
        if (
          pendingOpenRouterResolutionRef.current &&
          modelListStatus === "error"
        ) {
          setModelListStatus("idle");
          setModelListError("");
        }
      }

      const patch = { [name]: value };

      if (name === "useStream" && value === false) {
        patch.streamRenderMode = "disabled";
      }

      if (name === "isDisabled") {
        const builtinBlocked =
          apiTypeOf(baseData) === OPT_TRANS_BUILTINAI &&
          !isBuiltinAiSupported();
        if (builtinBlocked && !value) {
          return null;
        }
        patch.sortOrder = value ? 999 : 0;
      }

      if (shouldNormalizeThinking && THINKING_API_REGISTRY[baseData.apiType]) {
        const candidate = {
          ...baseData,
          ...patch,
        };
        if (["model", "url", "thinkingMode"].includes(name)) {
          candidate.thinkingEffort = "_default";
        }
        const normalized = normalizeThinkingSettings({
          ...candidate,
          openRouterMetadata: cachedOpenRouterMetadata,
        });
        patch.thinkingMode = normalized.thinkingMode;
        patch.thinkingEffort = normalized.thinkingEffort;
      }

      return patch;
    },
    [modelListStatus]
  );

  const handleInstantFieldChange = useCallback(
    (name, value) => {
      const baseData = activeFormData;
      const patch = computeFieldUpdate(name, value, baseData);
      if (!patch) return;
      setFormData((prev) => ({
        ...(prev?.apiSlug === apiSlug ? prev : api || {}),
        ...patch,
      }));
      commitInstantPatch(patch);
    },
    [activeFormData, api, apiSlug, commitInstantPatch, computeFieldUpdate]
  );

  const handleDebouncedFieldChange = useCallback(
    (e) => {
      const { name, value } = e.target;
      const baseData = activeFormData;
      const patch = computeFieldUpdate(name, value, baseData);
      if (!patch) return;

      setFormData((prev) => ({
        ...(prev?.apiSlug === apiSlug ? prev : api || {}),
        ...patch,
      }));

      if (JSON_FIELDS.has(name)) {
        if (errorTimersRef.current[name]) {
          window.clearTimeout(errorTimersRef.current[name]);
          delete errorTimersRef.current[name];
        }
        const jsonErr = validateJsonField(value, i18n);
        if (jsonErr) {
          delete pendingPatchRef.current[name];
          errorTimersRef.current[name] = window.setTimeout(() => {
            delete errorTimersRef.current[name];
            setFieldErrors((prev) =>
              prev[name] === jsonErr ? prev : { ...prev, [name]: jsonErr }
            );
          }, AUTO_SAVE_DEBOUNCE_MS);
          return;
        }
        setFieldErrors((prev) => {
          if (!prev[name]) return prev;
          const next = { ...prev };
          delete next[name];
          return next;
        });
      }

      if (NUMERIC_FIELD_RULES[name]) {
        const numErr = validateNumericField(name, value, i18n);
        if (numErr) {
          delete pendingPatchRef.current[name];
          setFieldErrors((prev) =>
            prev[name] === numErr ? prev : { ...prev, [name]: numErr }
          );
          return;
        }
        setFieldErrors((prev) => {
          if (!prev[name]) return prev;
          const next = { ...prev };
          delete next[name];
          return next;
        });
      }

      schedulePendingCommit(patch);
    },
    [
      activeFormData,
      api,
      apiSlug,
      computeFieldUpdate,
      i18n,
      schedulePendingCommit,
    ]
  );

  const handleFieldBlur = useCallback(
    (e) => {
      const name = e?.target?.name;
      if (name && JSON_FIELDS.has(name)) {
        if (errorTimersRef.current[name]) {
          window.clearTimeout(errorTimersRef.current[name]);
          delete errorTimersRef.current[name];
        }
        const jsonErr = validateJsonField(e.target.value, i18n);
        if (jsonErr) {
          delete pendingPatchRef.current[name];
          setFieldErrors((prev) =>
            prev[name] === jsonErr ? prev : { ...prev, [name]: jsonErr }
          );
          return;
        }
        setFieldErrors((prev) => {
          if (!prev[name]) return prev;
          const next = { ...prev };
          delete next[name];
          return next;
        });
      }
      // 微任务刷新，兼容 ValidationInput 在 onBlur 后同步发出的钳位值。
      Promise.resolve().then(() => {
        flushPendingCommit();
      });
    },
    [flushPendingCommit, i18n]
  );

  const translationPromptOptions = useMemo(
    () => getAllTranslationPromptOptions(prompts),
    [prompts]
  );
  const subtitlePromptOptions = useMemo(
    () => getSubtitlePromptOptions(prompts),
    [prompts]
  );
  const dictionaryPromptOptions = useMemo(
    () => getDictionaryPromptOptions(prompts),
    [prompts]
  );

  const handlePromptChange = useCallback(
    (name, value) => {
      const prompt = prompts.find((item) => item.slug === value);
      const patch = { [name]: value };

      if (name === "subtitlePromptSlug" && prompt) {
        patch.subtitlePrompt = prompt.systemPrompt;
      }

      if (name === "dictPromptSlug" && prompt) {
        patch.dictPrompt = prompt.systemPrompt;
        patch.dictUserPrompt = prompt.userPrompt;
      }

      setFormData((prev) => ({
        ...(prev?.apiSlug === apiSlug ? prev : api || {}),
        ...patch,
      }));
      commitInstantPatch(patch);
    },
    [api, apiSlug, commitInstantPatch, prompts]
  );

  const handleTranslationPromptChange = useCallback(
    (value) => {
      const prompt = translationPromptOptions.find(
        (item) => item.slug === value
      );
      if (!prompt) return;

      const isBatch =
        prompt.isBatch !== undefined
          ? Boolean(prompt.isBatch)
          : prompt.category === PROMPT_CATEGORY_BATCH_SYSTEM;

      const patch = isBatch
        ? {
            useBatchFetch: true,
            batchPromptSlug: prompt.slug,
            systemPrompt: prompt.systemPrompt,
            batchUserPrompt: prompt.userPrompt,
            batchProtocol: prompt.protocol || undefined,
          }
        : {
            useBatchFetch: false,
            nobatchPromptSlug: prompt.slug,
            nobatchPrompt: prompt.systemPrompt,
            nobatchUserPrompt: prompt.userPrompt,
          };

      setFormData((prev) => {
        const next = {
          ...(prev?.apiSlug === apiSlug ? prev : api || {}),
          ...patch,
        };
        if (isBatch && !prompt.protocol) {
          delete next.batchProtocol;
        }
        return next;
      });
      commitInstantPatch(patch);
    },
    [api, apiSlug, commitInstantPatch, translationPromptOptions]
  );

  const handleReset = async () => {
    setActionsAnchorEl(null);
    const displayName = getApiDisplayName(activeFormData);
    const isConfirmed = await confirm({
      message: i18n("restore_api_confirm").replace("{name}", displayName),
      confirmText: i18n("restore_default"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });
    if (!isConfirmed) return;
    cancelPendingCommit();
    setFieldErrors({});
    setFormData(null);
    try {
      await reset();
      alert.success(i18n("restore_default_success"));
    } catch (err) {
      kissLog("reset api setting", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const handleCopy = () => {
    setActionsAnchorEl(null);
    flushPendingCommit();
    copyApi(activeFormData);
  };

  const handleDelete = async () => {
    setActionsAnchorEl(null);
    const displayName = getApiDisplayName(activeFormData);
    const isConfirmed = await confirm({
      message: i18n("delete_api_confirm").replace("{name}", displayName),
      confirmText: i18n("delete_service"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      cancelPendingCommit();
      try {
        await deleteApi(apiSlug);
      } catch (err) {
        kissLog("delete api setting", err);
        alert.error(i18n("error_got_some_wrong"));
      }
    }
  };

  const handleTestConnection = async () => {
    const requestId = ++connectionRequestRef.current;
    setDiagnostic(null);
    setConnectionLoading(true);
    try {
      const result = await testApiConnection({
        apiType,
        apiSlug,
        modelListUrl: (url || "").trim(),
        key,
      });
      if (mountedRef.current && connectionRequestRef.current === requestId) {
        const described = describeConnectionResult(result, i18n);
        setDiagnostic(
          described
            ? {
                kind: "connection",
                ok: described.ok,
                summary: described.text,
                rawError: !described.ok
                  ? JSON.stringify(result, null, 2)
                  : undefined,
              }
            : null
        );
      }
    } finally {
      if (mountedRef.current && connectionRequestRef.current === requestId) {
        setConnectionLoading(false);
      }
    }
  };

  const handleSetAsDefault = async () => {
    try {
      await rules.put("*", { apiSlug });
      alert.success(
        i18n("set_as_default_success").replace(
          "{name}",
          getApiDisplayName(activeFormData)
        )
      );
    } catch (err) {
      kissLog("set default api", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const thinkingCapability =
    apiType === OPT_TRANS_OPENROUTER
      ? getOpenRouterThinkingCapability(model, modelThinkingCapabilities[model])
      : getThinkingCapability({ apiType, url, model });
  const thinkingParam = Boolean(THINKING_API_REGISTRY[apiType]);
  const hasResolvedOpenRouterThinking =
    apiType === OPT_TRANS_OPENROUTER &&
    thinkingEffort !== undefined &&
    thinkingEffort !== "_default";
  const isUnknownThinkingModel =
    thinkingParam && !thinkingCapability && !hasResolvedOpenRouterThinking;
  const thinkingEfforts = thinkingCapability?.efforts;
  const selectedThinkingEffort = thinkingEfforts?.some(
    (effort) => effort.value === thinkingEffort
  )
    ? thinkingEffort
    : "_default";
  const hasRuntimeOptions =
    API_SPE_TYPES.stream.has(apiType) || API_SPE_TYPES.context.has(apiType);
  const showUnknownThinkingWarning =
    isUnknownThinkingModel && thinkingMode !== "auto";
  const showMinimumThinkingHelper = isThinkingMinimumFallback({
    capability: thinkingCapability,
    thinkingMode,
  });

  const selectedBatchPromptSlug = Object.prototype.hasOwnProperty.call(
    activeFormData,
    "batchPromptSlug"
  )
    ? batchPromptSlug
    : DEFAULT_BATCH_PROMPT_SLUG;
  const selectedNobatchPromptSlug = Object.prototype.hasOwnProperty.call(
    activeFormData,
    "nobatchPromptSlug"
  )
    ? nobatchPromptSlug
    : DEFAULT_NOBATCH_PROMPT_SLUG;
  const selectedSubtitlePromptSlug = Object.prototype.hasOwnProperty.call(
    activeFormData,
    "subtitlePromptSlug"
  )
    ? subtitlePromptSlug
    : DEFAULT_SUBTITLE_PROMPT_SLUG;
  const selectedDictPromptSlug = Object.prototype.hasOwnProperty.call(
    activeFormData,
    "dictPromptSlug"
  )
    ? dictPromptSlug
    : DEFAULT_DICTIONARY_PROMPT_SLUG;
  const selectedTranslationPromptSlug = useBatchFetch
    ? selectedBatchPromptSlug
    : selectedNobatchPromptSlug;
  const effectiveTranslationPromptSlug = translationPromptOptions.some(
    (p) => p.slug === selectedTranslationPromptSlug
  )
    ? selectedTranslationPromptSlug
    : translationPromptOptions[0]?.slug || "";

  const urlTooltip = useMemo(() => {
    if (apiType === OPT_TRANS_DEEPLX) return i18n("mulkeys_help");
    if (apiType === OPT_TRANS_CUSTOMIZE) return i18n("custom_url_help");
    if (apiType === OPT_TRANS_GEMINI) return i18n("gemini_url_help");
    if (apiType === OPT_TRANS_GEMINI_2) return i18n("gemini_2_url_help");
    return "";
  }, [apiType, i18n]);

  const keyTooltip = useMemo(() => {
    const parts = [];
    if (API_SPE_TYPES.mulkeys.has(apiType)) parts.push(i18n("mulkeys_help"));
    if (API_SPE_TYPES.ai.has(apiType) || apiType === OPT_TRANS_QWENMT) {
      parts.push(i18n("byok_key_help"));
    }
    return parts.join(" ");
  }, [apiType, i18n]);

  const toneOptions = useMemo(() => {
    const options = BUILTIN_STONES.map((item) => ({
      value: item,
      label: getStoneLabel(item, i18n),
    }));
    if (tone && !BUILTIN_STONES.includes(tone)) {
      return [{ value: tone, label: tone }, ...options];
    }
    return options;
  }, [i18n, tone]);

  const translationPromptSelectOptions = useMemo(
    () =>
      translationPromptOptions.map((prompt) => ({
        value: prompt.slug,
        label: getTranslationPromptDisplayName(prompt, i18n),
      })),
    [i18n, translationPromptOptions]
  );

  const subtitlePromptSelectOptions = useMemo(
    () =>
      subtitlePromptOptions.map((prompt) => ({
        value: prompt.slug,
        label: getPromptDisplayName(prompt, i18n),
      })),
    [i18n, subtitlePromptOptions]
  );

  const dictionaryPromptSelectOptions = useMemo(
    () =>
      dictionaryPromptOptions.map((prompt) => ({
        value: prompt.slug,
        label: getPromptDisplayName(prompt, i18n),
      })),
    [dictionaryPromptOptions, i18n]
  );

  const thinkingModeOptions = useMemo(
    () => [
      { value: "auto", label: i18n("thinking_mode_default") },
      { value: "enabled", label: i18n("thinking_mode_enabled") },
      { value: "disabled", label: i18n("thinking_mode_disabled") },
    ],
    [i18n]
  );

  const thinkingEffortOptions = useMemo(() => {
    const list = (thinkingEfforts || []).map((item) => ({
      value: item.value,
      label: item.label,
    }));
    if (apiType !== OPT_TRANS_OPENROUTER || thinkingEffort === null) {
      list.push({ value: "_default", label: i18n("thinking_effort_default") });
    }
    return list;
  }, [apiType, i18n, thinkingEffort, thinkingEfforts]);

  const triggerModeOptions = useMemo(
    () => [
      { value: false, label: i18n("mk_pagescroll") },
      { value: true, label: i18n("mk_pageopen") },
    ],
    [i18n]
  );

  const placeholderOptions = useMemo(
    () => BUILTIN_PLACEHOLDERS.map((item) => ({ value: item, label: item })),
    []
  );

  const placetagOptions = useMemo(
    () =>
      BUILTIN_PLACETAGS.map((item) => ({ value: item, label: `<${item}>` })),
    []
  );

  const placetagFormatOptions = useMemo(
    () => [
      { value: "compact", label: i18n("format_compact") },
      { value: "attribute", label: i18n("format_attribute") },
    ],
    [i18n]
  );

  const presetModelSet = useMemo(
    () => new Set(getPresetModels(apiType)),
    [apiType]
  );

  const allModelOptions = useMemo(() => {
    const baseOptions = getPresetModels(apiType);
    return Array.from(new Set([...baseOptions, ...modelOptions]));
  }, [apiType, modelOptions]);

  const modelListErrorText = useMemo(() => {
    if (modelListStatus === "error") {
      return `${i18n("model_list_fetch_failed")}: ${modelListError}`;
    }
    return "";
  }, [i18n, modelListError, modelListStatus]);

  const handleLoadModelList = useCallback(
    async ({ force = false } = {}) => {
      if (apiType === OPT_TRANS_OPENROUTER && thinkingMode !== "auto") {
        pendingOpenRouterResolutionRef.current = true;
      }
      const listUrl = (url || "").trim();
      const requestKey = `${apiSlug}|${listUrl}|${key}`;
      if (
        !force &&
        (modelListStatus === "loading" ||
          requestedModelListKeyRef.current === requestKey)
      ) {
        return;
      }

      const missingKey = isMissingRequiredApiKey({ apiType, key });
      if (!listUrl || missingKey) {
        modelListRequestIdRef.current += 1;
        requestedModelListKeyRef.current = "";
        setModelOptions([]);
        setModelThinkingCapabilities({});
        modelThinkingCapabilitiesRef.current = {};
        setModelListStatus("error");
        setModelListError(
          i18n(!listUrl ? "model_list_missing_url" : "model_list_missing_key")
        );
        return;
      }

      const requestId = ++modelListRequestIdRef.current;
      requestedModelListKeyRef.current = requestKey;
      setModelListStatus("loading");
      setModelListError("");

      try {
        const catalog = await fetchModelCatalog({
          apiType,
          modelListUrl: listUrl,
          key,
          httpTimeout,
        });
        if (
          modelListRequestIdRef.current !== requestId ||
          requestedModelListKeyRef.current !== requestKey
        ) {
          return;
        }
        const nextModelOptions = catalog.models;
        setModelOptions(nextModelOptions);
        modelThinkingCapabilitiesRef.current = catalog.thinkingCapabilities;
        setModelThinkingCapabilities(catalog.thinkingCapabilities);
        setModelListStatus(nextModelOptions.length > 0 ? "success" : "empty");
      } catch (err) {
        if (
          modelListRequestIdRef.current !== requestId ||
          requestedModelListKeyRef.current !== requestKey
        ) {
          return;
        }
        requestedModelListKeyRef.current = "";
        pendingOpenRouterResolutionRef.current = false;
        setModelListStatus("error");
        setModelListError(err?.message || String(err));
      }
    },
    [
      apiSlug,
      apiType,
      httpTimeout,
      key,
      modelListStatus,
      i18n,
      thinkingMode,
      url,
    ]
  );

  useEffect(() => {
    if (
      apiType !== OPT_TRANS_OPENROUTER ||
      !pendingOpenRouterResolutionRef.current ||
      thinkingMode === "auto"
    ) {
      return;
    }

    const capability = getOpenRouterThinkingCapability(
      model,
      modelThinkingCapabilities[model]
    );
    if (!capability) {
      if (modelListStatus === "idle") void handleLoadModelList();
      if (["success", "empty", "error"].includes(modelListStatus)) {
        pendingOpenRouterResolutionRef.current = false;
      }
      return;
    }

    const resolved = normalizeThinkingSettings({
      apiType,
      url,
      model,
      thinkingMode,
      thinkingEffort,
      openRouterMetadata: modelThinkingCapabilities[model],
    });
    pendingOpenRouterResolutionRef.current = false;
    if (resolved.thinkingEffort !== thinkingEffort) {
      setFormData((prevData) => {
        const baseData = prevData?.apiSlug === apiSlug ? prevData : api || {};
        if (
          baseData.model !== model ||
          baseData.thinkingMode !== thinkingMode
        ) {
          return baseData;
        }
        return {
          ...baseData,
          thinkingEffort: resolved.thinkingEffort,
        };
      });
      persistPatch({ thinkingEffort: resolved.thinkingEffort });
    }
  }, [
    api,
    apiSlug,
    apiType,
    handleLoadModelList,
    model,
    modelListStatus,
    modelThinkingCapabilities,
    persistPatch,
    thinkingEffort,
    thinkingMode,
    url,
  ]);

  const thinkingDescription = showUnknownThinkingWarning ? (
    <span className="kt-inline-status kt-inline-status--err">
      {i18n("thinking_unknown_model_helper")}
    </span>
  ) : showMinimumThinkingHelper ? (
    <span className="kt-inline-status kt-inline-status--warn">
      {i18n("gemini_thinking_minimum_helper")}
    </span>
  ) : undefined;

  return (
    <Stack spacing={3}>
      <Stack
        className="kt-api-detail__header"
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        useFlexGap
        flexWrap="wrap"
      >
        <Stack
          direction="row"
          alignItems="center"
          spacing={1.5}
          sx={{ minWidth: 0 }}
        >
          <ApiProviderIcon
            className="kt-api-provider-icon"
            apiType={apiType}
            size={34}
            imageSize={20}
            lightSurface
            disabled={isBuiltinUnsupported}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              component="h2"
              variant="subtitle1"
              sx={{ lineHeight: 1.3 }}
            >
              {getApiDisplayName(activeFormData)}
            </Typography>
            <Box className="kt-api-detail__meta">
              <span>{getApiCategoryLabel(apiType, i18n)}</span>
            </Box>
          </Box>
        </Stack>
        <Stack
          className="kt-api-detail__status-actions"
          direction="row"
          alignItems="center"
          spacing={2}
          useFlexGap
          flexWrap="wrap"
        >
          <Box
            component="label"
            sx={{
              ...headerToggleLabelSx,
              cursor: isBuiltinUnsupported ? "default" : "pointer",
            }}
          >
            <span>{i18n("service_enabled")}</span>
            <SettingsSwitch
              checked={isBuiltinUnsupported ? false : !isDisabled}
              disabled={isBuiltinUnsupported}
              label={i18n("service_enabled")}
              onChange={(checked) =>
                handleInstantFieldChange("isDisabled", !checked)
              }
            />
          </Box>
          {!isDisabled && !isBuiltinUnsupported && (
            <Box
              component="label"
              sx={{
                ...headerToggleLabelSx,
                cursor: "pointer",
              }}
            >
              <span>{i18n("is_pinned")}</span>
              <SettingsSwitch
                checked={sortOrder === -1}
                label={i18n("is_pinned")}
                onChange={(checked) =>
                  handleInstantFieldChange("sortOrder", checked ? -1 : 0)
                }
              />
            </Box>
          )}
        </Stack>
      </Stack>

      {isBuiltinUnsupported && (
        <Alert severity="warning" className="kt-api-builtin-unsupported-alert">
          {i18n("builtin_ai_unsupported_hint")}
        </Alert>
      )}

      {showKeyField && (
        <Box
          className="kt-api-key-block"
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <Box>
            <FieldLabel
              label={i18n("api_url")}
              tooltip={urlTooltip}
              htmlFor={`api-url-${apiSlug}`}
              extra={
                apiType === OPT_TRANS_CUSTOMIZE ? (
                  <Link
                    href={URL_CUSTOM_API_EXAMPLE}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ fontSize: "var(--kt-text-sm, 0.8125rem)" }}
                  >
                    {i18n("goto_custom_api_example")}
                  </Link>
                ) : null
              }
            />
            <TextField
              id={`api-url-${apiSlug}`}
              inputRef={urlInputRef}
              size="small"
              fullWidth
              hiddenLabel
              name="url"
              value={url}
              onChange={handleDebouncedFieldChange}
              onBlur={handleFieldBlur}
              multiline={apiType === OPT_TRANS_DEEPLX}
              maxRows={10}
              inputProps={{ "aria-label": i18n("api_url") }}
            />
          </Box>
          <Box className="kt-api-key-field-wrap">
            <FieldLabel
              label={i18n("api_key")}
              tooltip={keyTooltip}
              htmlFor={`api-key-${apiSlug}`}
              status={
                requiresKey && isKeyEmpty ? (
                  <span
                    className={`kt-inline-status ${
                      isDisabled
                        ? "kt-inline-status--warn"
                        : "kt-inline-status--err"
                    }`}
                  >
                    {i18n(
                      isDisabled
                        ? "api_key_needed_when_enabled"
                        : "key_required"
                    )}
                  </span>
                ) : null
              }
              extra={
                apiKeyUrl ? (
                  <Button
                    component="a"
                    href={apiKeyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="small"
                    variant="text"
                    endIcon={<OpenInNewIcon fontSize="small" />}
                  >
                    {i18n("get_api_key")}
                  </Button>
                ) : null
              }
            />
            <SensitiveTextField
              id={`api-key-${apiSlug}`}
              inputRef={keyInputRef}
              size="small"
              fullWidth
              hiddenLabel
              toggleLabel={i18n("api_key")}
              name="key"
              value={key}
              onChange={handleDebouncedFieldChange}
              onBlur={handleFieldBlur}
              multiline={API_SPE_TYPES.mulkeys.has(apiType)}
              maxRows={10}
              inputProps={{ "aria-label": i18n("api_key") }}
            />
          </Box>
        </Box>
      )}

      {apiType === OPT_TRANS_AZUREAI && (
        <Box>
          <FieldLabel
            label={i18n("api_region")}
            htmlFor={`api-region-${apiSlug}`}
          />
          <TextField
            id={`api-region-${apiSlug}`}
            size="small"
            fullWidth
            hiddenLabel
            name="region"
            value={region}
            onChange={handleDebouncedFieldChange}
            onBlur={handleFieldBlur}
            inputProps={{ "aria-label": i18n("api_region") }}
          />
        </Box>
      )}

      {apiType === OPT_TRANS_YANDEX && (
        <Box>
          <FieldLabel
            label={i18n("api_folder_id")}
            htmlFor={`api-folder-id-${apiSlug}`}
          />
          <TextField
            id={`api-folder-id-${apiSlug}`}
            size="small"
            fullWidth
            hiddenLabel
            name="folderId"
            value={folderId}
            onChange={handleDebouncedFieldChange}
            onBlur={handleFieldBlur}
            inputProps={{ "aria-label": i18n("api_folder_id") }}
          />
        </Box>
      )}

      {(API_SPE_TYPES.ai.has(apiType) || apiType === OPT_TRANS_QWENMT) && (
        <Box className="kt-field-subgroup">
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              mb: 1.5,
            }}
          >
            <h3 className="kt-field-subgroup__title" style={{ margin: 0 }}>
              {i18n("api_group_model")}
            </h3>
            {apiType !== OPT_TRANS_QWENMT && (
              <Button
                type="button"
                size="small"
                variant="text"
                disabled={modelListStatus === "loading"}
                onClick={() => {
                  void handleLoadModelList({ force: true });
                }}
              >
                {i18n("fetch_model_list")}
              </Button>
            )}
          </Box>
          <Box sx={apiFieldsGridSx}>
            <Box onBlur={handleFieldBlur}>
              <FieldLabel
                label={i18n("api_model")}
                htmlFor={`api-model-${apiSlug}`}
              />
              <ReusableAutocomplete
                id={`api-model-${apiSlug}`}
                freeSolo
                size="small"
                fullWidth
                options={allModelOptions}
                groupBy={(option) =>
                  presetModelSet.has(option)
                    ? i18n("model_group_preset")
                    : i18n("model_group_fetched")
                }
                name="model"
                value={model}
                onChange={handleDebouncedFieldChange}
                onFocus={handleLoadModelList}
                loading={modelListStatus === "loading"}
                loadingText={i18n("model_list_loading")}
                noOptionsText={i18n("model_list_empty")}
                textFieldProps={{
                  hiddenLabel: true,
                  error: modelListStatus === "error",
                  helperText: modelListErrorText || undefined,
                  inputProps: { "aria-label": i18n("api_model") },
                }}
              />
            </Box>
            <Box>
              <FieldLabel label={i18n("translation_style")} />
              <SettingsSelect
                value={tone}
                label={i18n("translation_style")}
                searchable={false}
                options={toneOptions}
                onChange={(nextTone) =>
                  handleInstantFieldChange("tone", nextTone)
                }
              />
            </Box>
            {apiType !== OPT_TRANS_QWENMT &&
              apiType !== OPT_TRANS_GEMINI &&
              apiType !== OPT_TRANS_GEMINI_2 && (
                <Box>
                  <FieldLabel
                    label={i18n("api_temperature")}
                    htmlFor={`api-temperature-${apiSlug}`}
                  />
                  <ValidationInput
                    id={`api-temperature-${apiSlug}`}
                    size="small"
                    fullWidth
                    hiddenLabel
                    type="number"
                    name="temperature"
                    value={temperature}
                    onChange={handleDebouncedFieldChange}
                    onBlur={handleFieldBlur}
                    min={0.0}
                    max={2.0}
                    isFloat={true}
                    endAdornment="0–2"
                    error={Boolean(fieldErrors.temperature)}
                    helperText={fieldErrors.temperature || undefined}
                    inputProps={{
                      step: 0.1,
                      "aria-label": i18n("api_temperature"),
                    }}
                  />
                </Box>
              )}
            {apiType !== OPT_TRANS_QWENMT && (
              <Box>
                <FieldLabel
                  label={i18n("api_max_tokens")}
                  htmlFor={`api-max-tokens-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-max-tokens-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  type="number"
                  name="maxTokens"
                  value={maxTokens}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={0}
                  max={1000000}
                  error={Boolean(fieldErrors.maxTokens)}
                  helperText={fieldErrors.maxTokens || undefined}
                  inputProps={{ "aria-label": i18n("api_max_tokens") }}
                />
              </Box>
            )}
          </Box>
        </Box>
      )}

      {apiType === OPT_TRANS_CUSTOMIZE && (
        <ApiHookFields
          apiSlug={apiSlug}
          reqHook={reqHook}
          resHook={resHook}
          onChange={handleDebouncedFieldChange}
          onBlur={handleFieldBlur}
          i18n={i18n}
        />
      )}

      <Box>
        <FieldLabel label={i18n("api_name")} htmlFor={`api-name-${apiSlug}`} />
        <TextField
          id={`api-name-${apiSlug}`}
          inputRef={apiNameInputRef}
          size="small"
          fullWidth
          hiddenLabel
          name="apiName"
          value={apiName}
          onChange={handleDebouncedFieldChange}
          onBlur={handleFieldBlur}
          inputProps={{ "aria-label": i18n("api_name") }}
        />
      </Box>

      {API_SPE_TYPES.batch.has(apiType) && !API_SPE_TYPES.ai.has(apiType) && (
        <SettingsCard>
          <SettingsRow label={i18n("use_batch_fetch")}>
            <SettingsSwitch
              checked={Boolean(useBatchFetch)}
              label={i18n("use_batch_fetch")}
              onChange={(checked) =>
                handleInstantFieldChange("useBatchFetch", checked)
              }
            />
          </SettingsRow>
        </SettingsCard>
      )}

      {hasRuntimeOptions && (
        <Box className="kt-api-runtime-options kt-field-subgroup">
          <h3 className="kt-field-subgroup__title">
            {i18n("api_group_runtime")}
          </h3>
          <SettingsCard>
            {API_SPE_TYPES.stream.has(apiType) && (
              <SettingsRow label={i18n("use_stream")}>
                <SettingsSwitch
                  checked={Boolean(useStream)}
                  label={i18n("use_stream")}
                  onChange={(checked) =>
                    handleInstantFieldChange("useStream", checked)
                  }
                />
              </SettingsRow>
            )}

            {API_SPE_TYPES.stream.has(apiType) && useStream && (
              <SettingsRow label={i18n("stream_render_mode")}>
                <SettingsSegmented
                  value={streamRenderMode}
                  label={i18n("stream_render_mode")}
                  onChange={(value) =>
                    handleInstantFieldChange("streamRenderMode", value)
                  }
                  items={[
                    { value: "disabled", label: i18n("disable") },
                    {
                      value: "realtime",
                      label: i18n("stream_render_realtime"),
                    },
                    { value: "segment", label: i18n("stream_render_segment") },
                  ]}
                />
              </SettingsRow>
            )}

            {API_SPE_TYPES.context.has(apiType) && (
              <>
                <SettingsRow label={i18n("use_context")}>
                  <SettingsSwitch
                    checked={Boolean(useContext)}
                    label={i18n("use_context")}
                    onChange={(checked) =>
                      handleInstantFieldChange("useContext", checked)
                    }
                  />
                </SettingsRow>
                {Boolean(useContext) && (
                  <SettingsRow label={i18n("context_size")}>
                    <ValidationInput
                      size="small"
                      hiddenLabel
                      fullWidth
                      name="contextSize"
                      value={contextSize}
                      inputProps={{ "aria-label": i18n("context_size") }}
                      onChange={handleDebouncedFieldChange}
                      onBlur={handleFieldBlur}
                      min={1}
                      max={20}
                      error={Boolean(fieldErrors.contextSize)}
                      helperText={fieldErrors.contextSize || undefined}
                    />
                  </SettingsRow>
                )}
              </>
            )}
          </SettingsCard>
        </Box>
      )}

      {API_SPE_TYPES.ai.has(apiType) && (
        <Box className="kt-field-subgroup">
          <h3 className="kt-field-subgroup__title">
            {i18n("api_group_prompts")}
          </h3>
          <SettingsCard>
            <SettingsRow label={i18n("translation_prompt")}>
              <SettingsSelect
                value={effectiveTranslationPromptSlug}
                label={i18n("translation_prompt")}
                options={translationPromptSelectOptions}
                onChange={handleTranslationPromptChange}
              />
            </SettingsRow>
            <SettingsRow label={i18n("subtitle_prompt")}>
              <SettingsSelect
                value={selectedSubtitlePromptSlug}
                label={i18n("subtitle_prompt")}
                options={subtitlePromptSelectOptions}
                onChange={(val) =>
                  handlePromptChange("subtitlePromptSlug", val)
                }
              />
            </SettingsRow>
            <SettingsRow label={i18n("ai_dict_prompt")}>
              <SettingsSelect
                value={selectedDictPromptSlug}
                label={i18n("ai_dict_prompt")}
                options={dictionaryPromptSelectOptions}
                onChange={(val) => handlePromptChange("dictPromptSlug", val)}
              />
            </SettingsRow>
          </SettingsCard>
        </Box>
      )}

      {thinkingParam && (
        <SettingsCard>
          <SettingsRow
            label={i18n("thinking_mode")}
            tooltip={i18n("thinking_mode_helper")}
            description={thinkingDescription}
          >
            <SettingsSelect
              value={thinkingMode}
              label={i18n("thinking_mode")}
              searchable={false}
              options={thinkingModeOptions}
              onChange={(val) => handleInstantFieldChange("thinkingMode", val)}
            />
          </SettingsRow>
          {thinkingMode === "enabled" && thinkingEfforts && (
            <SettingsRow label={i18n("thinking_effort")}>
              <SettingsSelect
                value={selectedThinkingEffort}
                label={i18n("thinking_effort")}
                searchable={false}
                options={thinkingEffortOptions}
                onChange={(val) =>
                  handleInstantFieldChange("thinkingEffort", val)
                }
              />
            </SettingsRow>
          )}
        </SettingsCard>
      )}

      <SettingsAdvanced label={i18n("settings_detailed_controls")}>
        <Stack spacing={2.5}>
          {API_SPE_TYPES.batch.has(apiType) && (
            <Box sx={apiFieldsGridSx}>
              <Box>
                <FieldLabel
                  label={i18n("batch_interval")}
                  htmlFor={`api-batch-interval-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-batch-interval-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  type="number"
                  name="batchInterval"
                  value={batchInterval}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={10}
                  max={10000}
                  error={Boolean(fieldErrors.batchInterval)}
                  helperText={fieldErrors.batchInterval || undefined}
                  inputProps={{ "aria-label": i18n("batch_interval") }}
                />
              </Box>
              <Box>
                <FieldLabel
                  label={i18n("batch_size")}
                  htmlFor={`api-batch-size-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-batch-size-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  type="number"
                  name="batchSize"
                  value={batchSize}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={1}
                  max={100}
                  error={Boolean(fieldErrors.batchSize)}
                  helperText={fieldErrors.batchSize || undefined}
                  inputProps={{ "aria-label": i18n("batch_size") }}
                />
              </Box>
              <Box>
                <FieldLabel
                  label={i18n("batch_length")}
                  htmlFor={`api-batch-length-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-batch-length-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  type="number"
                  name="batchLength"
                  value={batchLength}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={1000}
                  max={100000}
                  error={Boolean(fieldErrors.batchLength)}
                  helperText={fieldErrors.batchLength || undefined}
                  inputProps={{ "aria-label": i18n("batch_length") }}
                />
              </Box>
              <Box>
                <FieldLabel
                  label={i18n("batch_concurrency")}
                  tooltip={
                    contextForcesSerialBatch
                      ? i18n("batch_concurrency_context_hint")
                      : undefined
                  }
                  htmlFor={`api-batch-concurrency-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-batch-concurrency-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  type="number"
                  name="batchConcurrency"
                  value={contextForcesSerialBatch ? 1 : batchConcurrency}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={1}
                  max={100}
                  disabled={contextForcesSerialBatch}
                  error={Boolean(fieldErrors.batchConcurrency)}
                  helperText={fieldErrors.batchConcurrency || undefined}
                  inputProps={{ "aria-label": i18n("batch_concurrency") }}
                />
              </Box>
            </Box>
          )}

          <Box sx={apiFieldsGridSx}>
            <Box>
              <FieldLabel
                label={i18n("fetch_limit")}
                htmlFor={`api-fetch-limit-${apiSlug}`}
              />
              <ValidationInput
                id={`api-fetch-limit-${apiSlug}`}
                size="small"
                fullWidth
                hiddenLabel
                type="number"
                name="fetchLimit"
                value={fetchLimit}
                onChange={handleDebouncedFieldChange}
                onBlur={handleFieldBlur}
                min={1}
                max={100}
                error={Boolean(fieldErrors.fetchLimit)}
                helperText={fieldErrors.fetchLimit || undefined}
                inputProps={{ "aria-label": i18n("fetch_limit") }}
              />
            </Box>
            <Box>
              <FieldLabel
                label={i18n("fetch_interval")}
                htmlFor={`api-fetch-interval-${apiSlug}`}
              />
              <ValidationInput
                id={`api-fetch-interval-${apiSlug}`}
                size="small"
                fullWidth
                hiddenLabel
                type="number"
                name="fetchInterval"
                value={fetchInterval}
                onChange={handleDebouncedFieldChange}
                onBlur={handleFieldBlur}
                min={0}
                max={5000}
                error={Boolean(fieldErrors.fetchInterval)}
                helperText={fieldErrors.fetchInterval || undefined}
                inputProps={{ "aria-label": i18n("fetch_interval") }}
              />
            </Box>
            <Box>
              <FieldLabel
                label={i18n("http_timeout")}
                htmlFor={`api-http-timeout-${apiSlug}`}
              />
              <ValidationInput
                id={`api-http-timeout-${apiSlug}`}
                size="small"
                fullWidth
                hiddenLabel
                type="number"
                name="httpTimeout"
                value={httpTimeout}
                onChange={handleDebouncedFieldChange}
                onBlur={handleFieldBlur}
                min={1}
                max={600}
                error={Boolean(fieldErrors.httpTimeout)}
                helperText={fieldErrors.httpTimeout || undefined}
                inputProps={{ "aria-label": i18n("http_timeout") }}
              />
            </Box>
          </Box>

          <Box sx={apiFieldsGridSx}>
            <Box>
              <FieldLabel label={i18n("trigger_mode")} />
              <SettingsSelect
                value={Boolean(transAllnow)}
                label={i18n("trigger_mode")}
                searchable={false}
                options={triggerModeOptions}
                onChange={(val) =>
                  handleInstantFieldChange("transAllnow", Boolean(val))
                }
              />
            </Box>
            {!transAllnow && (
              <Box>
                <FieldLabel
                  label={i18n("pagescroll_root_margin")}
                  htmlFor={`api-root-margin-${apiSlug}`}
                />
                <ValidationInput
                  id={`api-root-margin-${apiSlug}`}
                  fullWidth
                  size="small"
                  hiddenLabel
                  type="number"
                  name="rootMargin"
                  value={rootMargin}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  min={0}
                  max={10000}
                  error={Boolean(fieldErrors.rootMargin)}
                  helperText={fieldErrors.rootMargin || undefined}
                  inputProps={{
                    "aria-label": i18n("pagescroll_root_margin"),
                  }}
                />
              </Box>
            )}
          </Box>

          <Box sx={apiFieldsGridSx}>
            <Box>
              <FieldLabel label={i18n("api_placeholder")} />
              <SettingsSelect
                value={placeholder}
                label={i18n("api_placeholder")}
                searchable={false}
                options={placeholderOptions}
                onChange={(val) => handleInstantFieldChange("placeholder", val)}
              />
            </Box>
            <Box>
              <FieldLabel label={i18n("api_placetag")} />
              <SettingsSelect
                value={placetag}
                label={i18n("api_placetag")}
                searchable={false}
                options={placetagOptions}
                onChange={(val) => handleInstantFieldChange("placetag", val)}
              />
            </Box>
            <Box>
              <FieldLabel label={i18n("placetag_format")} />
              <SettingsSelect
                value={placetagFormat}
                label={i18n("placetag_format")}
                searchable={false}
                options={placetagFormatOptions}
                onChange={(val) =>
                  handleInstantFieldChange("placetagFormat", val)
                }
              />
            </Box>
          </Box>

          {(API_SPE_TYPES.ai.has(apiType) || apiType === OPT_TRANS_QWENMT) && (
            <Box>
              <FieldLabel
                label={i18n("ai_terms")}
                tooltip={i18n("ai_terms_helper")}
                htmlFor={`api-ai-terms-${apiSlug}`}
              />
              <TextField
                id={`api-ai-terms-${apiSlug}`}
                size="small"
                fullWidth
                hiddenLabel
                name="aiTerms"
                value={aiTerms}
                onChange={handleDebouncedFieldChange}
                onBlur={handleFieldBlur}
                multiline
                maxRows={10}
                inputProps={{ "aria-label": i18n("ai_terms") }}
              />
            </Box>
          )}

          {apiType !== OPT_TRANS_BUILTINAI && (
            <>
              <Box>
                <FieldLabel
                  label={i18n("custom_header")}
                  tooltip={i18n("custom_header_help")}
                  htmlFor={`api-custom-header-${apiSlug}`}
                />
                <CodeField
                  id={`api-custom-header-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  name="customHeader"
                  value={customHeader}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  maxRows={10}
                  placeholder='{"User-Agent": "Mozilla/5.0"}'
                  error={Boolean(fieldErrors.customHeader)}
                  helperText={fieldErrors.customHeader || undefined}
                  inputProps={{ "aria-label": i18n("custom_header") }}
                />
              </Box>
              <Box>
                <FieldLabel
                  label={i18n("custom_body")}
                  tooltip={i18n(
                    apiType === OPT_TRANS_GEMINI
                      ? "gemini_interactions_custom_body_help"
                      : "custom_body_help"
                  )}
                  htmlFor={`api-custom-body-${apiSlug}`}
                />
                <CodeField
                  id={`api-custom-body-${apiSlug}`}
                  size="small"
                  fullWidth
                  hiddenLabel
                  name="customBody"
                  value={customBody}
                  onChange={handleDebouncedFieldChange}
                  onBlur={handleFieldBlur}
                  maxRows={10}
                  placeholder='{"top_p": 0.7}'
                  error={Boolean(fieldErrors.customBody)}
                  helperText={fieldErrors.customBody || undefined}
                  inputProps={{ "aria-label": i18n("custom_body") }}
                />
              </Box>
            </>
          )}

          {apiType !== OPT_TRANS_CUSTOMIZE &&
            apiType !== OPT_TRANS_BUILTINAI && (
              <ApiHookFields
                apiSlug={apiSlug}
                reqHook={reqHook}
                resHook={resHook}
                onChange={handleDebouncedFieldChange}
                onBlur={handleFieldBlur}
                i18n={i18n}
              />
            )}
        </Stack>
      </SettingsAdvanced>

      <Stack
        className="kt-api-detail__footer"
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        useFlexGap
        flexWrap="wrap"
      >
        <Stack
          className="kt-api-detail__primary-actions"
          direction="row"
          alignItems="center"
          spacing={1}
        >
          <ApiTestSplitButton
            api={activeFormData}
            canTestConnection={canTestConnection}
            connectionLoading={connectionLoading}
            requestSeqRef={connectionRequestRef}
            mountedRef={mountedRef}
            onBeforeTest={flushPendingCommit}
            onTestConnection={handleTestConnection}
            onTranslateResult={setDiagnostic}
          />
        </Stack>
        <Stack
          className="kt-api-detail__secondary-actions"
          direction="row"
          alignItems="center"
          spacing={1}
        >
          <Button
            id={`api-detail-actions-button-${apiSlug}`}
            size="small"
            variant="text"
            aria-controls={
              actionsMenuOpen ? `api-detail-actions-menu-${apiSlug}` : undefined
            }
            aria-haspopup="menu"
            aria-expanded={actionsMenuOpen ? "true" : undefined}
            endIcon={<KeyboardArrowDownIcon />}
            onClick={(event) => setActionsAnchorEl(event.currentTarget)}
          >
            {i18n("api_actions")}
          </Button>
        </Stack>
        <Menu
          id={`api-detail-actions-menu-${apiSlug}`}
          anchorEl={actionsAnchorEl}
          open={actionsMenuOpen}
          onClose={() => setActionsAnchorEl(null)}
          MenuListProps={{
            "aria-labelledby": `api-detail-actions-button-${apiSlug}`,
          }}
        >
          <MenuItem onClick={handleReset}>{i18n("restore_default")}</MenuItem>
          <MenuItem onClick={handleCopy}>{i18n("copy_api")}</MenuItem>
          <MenuItem onClick={handleDelete} sx={{ color: "error.main" }}>
            {i18n("delete_service")}
          </MenuItem>
        </Menu>
      </Stack>

      <ApiDiagnosticCard
        diagnostic={diagnostic}
        apiName={getApiDisplayName(activeFormData)}
        onSetDefault={!isDisabled ? handleSetAsDefault : undefined}
        onDismiss={() => setDiagnostic(null)}
      />
    </Stack>
  );
}

function ApiListItem({
  api,
  selected,
  bulkMode,
  checked,
  dragging,
  dragOver,
  onSelect,
  onCheck,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMove,
}) {
  const i18n = useI18n();
  const handleContentClick = (event) => {
    if (bulkMode) {
      onCheck(event, api.apiSlug);
      return;
    }

    onSelect();
  };

  const displayName = getApiDisplayName(api);
  const cardSelected = bulkMode ? checked : selected;
  const cardRef = useRef(null);
  const missingKeyWarning =
    !api.isDisabled &&
    isMissingRequiredApiKey(api) &&
    apiTypeOf(api) !== OPT_TRANS_CUSTOMIZE;
  const categoryLabel = getApiCategoryLabel(api.apiType, i18n);
  const secondaryText =
    apiTypeOf(api) === OPT_TRANS_CUSTOMIZE
      ? api.url || categoryLabel
      : api.model || categoryLabel;

  useEffect(() => {
    if (selected && !bulkMode) {
      const reducedMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
      )?.matches;
      cardRef.current?.scrollIntoView?.({
        block: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }
  }, [selected, bulkMode]);

  const handleCardKeyDown = (event) => {
    if (bulkMode || !event.altKey) return;
    const direction =
      event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    onMove(direction);
  };

  return (
    <ListItem
      disablePadding
      className="kt-api-list__item kt-master-row"
      onDragOver={bulkMode ? undefined : onDragOver}
      onDragEnter={bulkMode ? undefined : onDragOver}
      onDrop={bulkMode ? undefined : onDrop}
      sx={{
        display: "block",
        opacity: dragging ? 0.45 : 1,
      }}
    >
      <ListItemButton
        ref={cardRef}
        className={`kt-api-list__card kt-master-row__btn ${
          dragOver ? "kt-master-row__btn--dragover" : ""
        }`.trim()}
        selected={cardSelected}
        onClick={handleContentClick}
        aria-current={!bulkMode && selected ? "true" : undefined}
        role={bulkMode ? "checkbox" : undefined}
        aria-checked={bulkMode ? checked : undefined}
        aria-label={displayName}
        aria-keyshortcuts={bulkMode ? undefined : "Alt+ArrowUp Alt+ArrowDown"}
        onKeyDown={handleCardKeyDown}
        sx={{ gap: API_LIST_CONTROL_GAP }}
      >
        {bulkMode ? (
          <Box
            aria-hidden="true"
            sx={{
              ...apiListControlSx,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: checked ? "primary.main" : "text.secondary",
            }}
          >
            {checked ? (
              <CheckBoxRoundedIcon fontSize="small" />
            ) : (
              <CheckBoxOutlineBlankRoundedIcon fontSize="small" />
            )}
          </Box>
        ) : (
          <Tooltip title={i18n("drag_to_reorder")}>
            <Box
              draggable
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onClick={(e) => e.stopPropagation()}
              sx={{
                ...apiListControlSx,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: cardSelected ? "inherit" : "text.secondary",
                cursor: "grab",
                "&:active": {
                  cursor: "grabbing",
                },
              }}
            >
              <DragIndicatorIcon fontSize="small" />
            </Box>
          </Tooltip>
        )}
        <Box sx={{ width: 34, height: 34, flex: "0 0 34px" }}>
          <ApiProviderIcon
            className="kt-api-provider-icon"
            apiType={api.apiType}
            size={34}
            imageSize={20}
            lightSurface
            disabled={false}
          />
        </Box>
        <Box
          sx={{
            minWidth: 0,
            flex: 1,
            opacity: api.isDisabled ? 0.72 : 1,
          }}
        >
          <span className="kt-master-row__title">{displayName}</span>
          <span
            className={`kt-master-row__secondary ${
              missingKeyWarning ? "kt-master-row__secondary--warn" : ""
            }`.trim()}
            title={missingKeyWarning ? i18n("key_required") : secondaryText}
          >
            {missingKeyWarning ? i18n("key_required") : secondaryText}
          </span>
        </Box>
        {missingKeyWarning && (
          <span
            className="kt-master-row__dot kt-master-row__dot--warn"
            aria-hidden="true"
          />
        )}
      </ListItemButton>
    </ListItem>
  );
}

export default function Apis() {
  const i18n = useI18n();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    transApis,
    addApi,
    deleteApi,
    deleteApis,
    pinApis,
    disableApis,
    enableApis,
    copyApi,
    alphaSortApis,
    reorderApis,
  } = useApiList();
  const confirm = useConfirm();
  const alert = useAlert();

  const listFilter =
    searchParams.get("filter") === "enabled" ? "enabled" : "all";
  const urlServiceSlug = searchParams.get("service") || "";
  const listSearch = searchParams.get("q") || "";

  const [addSearch, setAddSearch] = useState("");
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [autoFocusApiSlug, setAutoFocusApiSlug] = useState("");
  const [bulkMode, setBulkMode] = useState(false);
  const [checkedApiSlugs, setCheckedApiSlugs] = useState([]);
  const [draggingApiSlug, setDraggingApiSlug] = useState("");
  const [dragOverApiSlug, setDragOverApiSlug] = useState("");
  const detailPanelRef = useRef(null);
  const prevSelectedSlugRef = useRef("");
  const handledLocationKeyRef = useRef("");
  const transApisRef = useRef(transApis);
  transApisRef.current = transApis;

  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);
  const [sortAnchorEl, setSortAnchorEl] = useState(null);
  const sortMenuOpen = Boolean(sortAnchorEl);

  const setListSearch = useCallback(
    (nextValue) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextValue) {
            next.set("q", nextValue);
          } else {
            next.delete("q");
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    const stateSlug = location.state?.selectApiSlug;
    if (!stateSlug || handledLocationKeyRef.current === location.key) return;
    handledLocationKeyRef.current = location.key;
    const targetApi = transApisRef.current.find(
      (api) => api.apiSlug === stateSlug
    );
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("q");
        if (targetApi?.isDisabled) {
          next.set("filter", "all");
        }
        next.set("service", stateSlug);
        return next;
      },
      { replace: true }
    );
  }, [location.key, location.state?.selectApiSlug, setSearchParams]);

  const apiTypes = useMemo(
    () =>
      OPT_ALL_TRANS_TYPES.map((type) => ({
        type,
        label: getApiDisplayName({ apiType: type, apiSlug: type }),
        category: getApiCategoryLabel(type, i18n),
      })),
    [i18n]
  );

  const filteredApiTypes = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    if (!q) return apiTypes;
    return apiTypes.filter((item) =>
      `${item.label} ${item.type} ${item.category}`.toLowerCase().includes(q)
    );
  }, [addSearch, apiTypes]);

  const apiItems = useMemo(
    () => transApis.map((api) => ({ api })),
    [transApis]
  );

  const statusFilteredItems = useMemo(
    () =>
      listFilter === "enabled"
        ? apiItems.filter(({ api }) => !api.isDisabled)
        : apiItems,
    [apiItems, listFilter]
  );

  const normalizedListSearch = listSearch.trim().toLowerCase();

  const visibleApiItems = useMemo(() => {
    if (!normalizedListSearch) return statusFilteredItems;
    return statusFilteredItems.filter(({ api }) => {
      const haystack = [
        getApiDisplayName(api),
        api.apiName,
        api.apiSlug,
        api.apiType,
        api.model,
        api.url,
        getApiCategoryLabel(api.apiType, i18n),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedListSearch);
    });
  }, [i18n, normalizedListSearch, statusFilteredItems]);

  const { displayedApiItems, collapsedPresetItems, collapsedPresetSlugSet } =
    useMemo(() => {
      if (listFilter !== "all" || normalizedListSearch) {
        return {
          displayedApiItems: visibleApiItems,
          collapsedPresetItems: [],
          collapsedPresetSlugSet: new Set(),
        };
      }

      const primary = [];
      const rest = [];
      visibleApiItems.forEach((item) => {
        if (isPrimaryListedApi(item.api)) {
          primary.push(item);
        } else {
          rest.push(item);
        }
      });

      const padCount = Math.max(0, DEFAULT_VISIBLE_API_COUNT - primary.length);
      const summaryItems = [...primary, ...rest.slice(0, padCount)];
      const foldedItems = rest.slice(padCount);

      return {
        displayedApiItems: showAllPresets ? visibleApiItems : summaryItems,
        collapsedPresetItems: foldedItems,
        collapsedPresetSlugSet: new Set(
          foldedItems.map(({ api }) => api.apiSlug)
        ),
      };
    }, [listFilter, normalizedListSearch, showAllPresets, visibleApiItems]);

  const selectedApiItem = useMemo(() => {
    if (visibleApiItems.length === 0) return null;
    return (
      visibleApiItems.find(({ api }) => api.apiSlug === urlServiceSlug) ||
      visibleApiItems[0]
    );
  }, [urlServiceSlug, visibleApiItems]);

  const selectedApiSlug = selectedApiItem?.api.apiSlug || "";

  useEffect(() => {
    if (normalizedListSearch || !selectedApiSlug) return;
    if (urlServiceSlug === selectedApiSlug) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("service", selectedApiSlug);
        return next;
      },
      { replace: true }
    );
  }, [normalizedListSearch, selectedApiSlug, setSearchParams, urlServiceSlug]);

  useEffect(() => {
    if (
      !showAllPresets &&
      selectedApiSlug &&
      collapsedPresetSlugSet.has(selectedApiSlug)
    ) {
      setShowAllPresets(true);
    }
  }, [collapsedPresetSlugSet, selectedApiSlug, showAllPresets]);

  // 与浮球/弹窗共用可用集合，上方空状态据此提示。
  const usableApis = useMemo(() => configuredByokApis(transApis), [transApis]);

  const apiSortMode = useMemo(() => getApiSortMode(transApis), [transApis]);
  const canAlphabeticallySort = useMemo(
    () =>
      transApis.filter((api) => api.sortOrder !== -1 && !api.isDisabled)
        .length > 1,
    [transApis]
  );
  const apiSortModeLabel =
    apiSortMode === API_SORT_MODES.ASC
      ? "A–Z"
      : apiSortMode === API_SORT_MODES.DESC
        ? "Z–A"
        : i18n("custom_option");

  const displayedSlugList = useMemo(
    () => displayedApiItems.map(({ api }) => api.apiSlug),
    [displayedApiItems]
  );

  const checkedApiSlugSet = useMemo(
    () => new Set(checkedApiSlugs),
    [checkedApiSlugs]
  );

  const checkedApiCount = checkedApiSlugs.length;
  const hasCheckedApis = checkedApiCount > 0;
  const allApisChecked =
    displayedApiItems.length > 0 &&
    checkedApiCount === displayedApiItems.length;

  useEffect(() => {
    setCheckedApiSlugs((prev) => {
      if (prev.length === 0) return prev;
      const slugSet = new Set(displayedSlugList);
      const next = prev.filter((slug) => slugSet.has(slug));
      return next.length === prev.length ? prev : next;
    });
  }, [displayedSlugList]);

  useLayoutEffect(() => {
    if (
      prevSelectedSlugRef.current &&
      selectedApiSlug &&
      prevSelectedSlugRef.current !== selectedApiSlug
    ) {
      detailPanelRef.current?.scrollIntoView?.({ block: "nearest" });
    }
    prevSelectedSlugRef.current = selectedApiSlug;
  }, [selectedApiSlug]);

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
    setAddSearch("");
  };

  const handleSortMenuClose = () => {
    setSortAnchorEl(null);
  };

  const handleMenuItemClick = (apiType) => {
    const newApiSlug = addApi(apiType);
    handleClose();
    if (!newApiSlug) return;
    setAutoFocusApiSlug(newApiSlug);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("q");
        next.set("filter", "all");
        next.set("service", newApiSlug);
        return next;
      },
      { replace: true }
    );
  };

  const handleCopyApi = useCallback(
    (sourceApi) => {
      const newApiSlug = copyApi(sourceApi);
      if (!newApiSlug) return;
      setAutoFocusApiSlug(newApiSlug);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("q");
          if (sourceApi?.isDisabled) {
            next.set("filter", "all");
          }
          next.set("service", newApiSlug);
          return next;
        },
        { replace: true }
      );
    },
    [copyApi, setSearchParams]
  );

  const handleSelectApi = useCallback(
    (apiSlug) => {
      if (!apiSlug || apiSlug === selectedApiSlug) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("service", apiSlug);
          return next;
        },
        { replace: true }
      );
    },
    [selectedApiSlug, setSearchParams]
  );

  const handleFilterChange = useCallback(
    (nextFilter) => {
      if (nextFilter === listFilter) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("filter", nextFilter);
          return next;
        },
        { replace: true }
      );
    },
    [listFilter, setSearchParams]
  );

  const handleCheckApi = useCallback((event, apiSlug) => {
    event.stopPropagation();
    setCheckedApiSlugs((prev) =>
      prev.includes(apiSlug)
        ? prev.filter((item) => item !== apiSlug)
        : [...prev, apiSlug]
    );
  }, []);

  const handleToggleAllApis = useCallback(() => {
    setCheckedApiSlugs((prev) =>
      displayedSlugList.length > 0 && prev.length === displayedSlugList.length
        ? []
        : displayedSlugList
    );
  }, [displayedSlugList]);

  const handleToggleBulkMode = useCallback(() => {
    setBulkMode((prev) => {
      if (prev) {
        setCheckedApiSlugs([]);
      }
      return !prev;
    });
  }, []);

  const handlePinCheckedApis = useCallback(async () => {
    try {
      await pinApis(checkedApiSlugs);
    } catch (err) {
      kissLog("pin apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, i18n, pinApis]);

  const handleEnableCheckedApis = useCallback(async () => {
    try {
      await enableApis(checkedApiSlugs);
    } catch (err) {
      kissLog("enable apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, enableApis, i18n]);

  const handleDisableCheckedApis = useCallback(async () => {
    try {
      await disableApis(checkedApiSlugs);
    } catch (err) {
      kissLog("disable apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, disableApis, i18n]);

  const handleAlphaSortApis = useCallback(
    async (direction) => {
      setSortAnchorEl(null);
      if (direction === apiSortMode) return;
      try {
        await alphaSortApis(direction);
      } catch (err) {
        kissLog("sort apis", err);
        alert.error(i18n("error_got_some_wrong"));
      }
    },
    [alert, alphaSortApis, apiSortMode, i18n]
  );

  const handleDeleteCheckedApis = useCallback(async () => {
    const isConfirmed = await confirm({
      message: i18n("delete_selected_apis_confirm").replace(
        "{count}",
        checkedApiCount
      ),
      confirmText: i18n("delete_selected_services"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (!isConfirmed) return;

    try {
      await deleteApis(checkedApiSlugs);
      setCheckedApiSlugs([]);
    } catch (err) {
      kissLog("delete apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiCount, checkedApiSlugs, confirm, deleteApis, i18n]);

  const handleDragStart = useCallback((event, apiSlug) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", apiSlug);
    setDraggingApiSlug(apiSlug);
  }, []);

  const handleDragOver = useCallback(
    (event, apiSlug) => {
      if (!draggingApiSlug || draggingApiSlug === apiSlug) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      setDragOverApiSlug(apiSlug);
    },
    [draggingApiSlug]
  );

  const handleDrop = useCallback(
    (event, apiSlug) => {
      event.preventDefault();
      const activeSlug =
        draggingApiSlug || event.dataTransfer.getData("text/plain");

      if (activeSlug && activeSlug !== apiSlug) {
        reorderApis(activeSlug, apiSlug);
      }

      setDraggingApiSlug("");
      setDragOverApiSlug("");
    },
    [draggingApiSlug, reorderApis]
  );

  const handleDragEnd = useCallback(() => {
    setDraggingApiSlug("");
    setDragOverApiSlug("");
  }, []);

  const handleMoveApi = useCallback(
    (apiSlug, direction) => {
      const currentIndex = displayedApiItems.findIndex(
        ({ api }) => api.apiSlug === apiSlug
      );
      const targetItem = displayedApiItems[currentIndex + direction];
      if (currentIndex < 0 || !targetItem) return;
      reorderApis(apiSlug, targetItem.api.apiSlug);
    },
    [displayedApiItems, reorderApis]
  );

  const handleAutoFocusConsumed = useCallback(() => {
    setAutoFocusApiSlug("");
  }, []);

  return (
    <Box>
      <SettingsDisclosure label={i18n("usage_guide")} defaultOpen={false}>
        <ul>
          <li>{i18n("about_api")}</li>
          <li>{i18n("about_api_2")}</li>
          <li>{i18n("about_api_3")}</li>
        </ul>
      </SettingsDisclosure>

      <Stack spacing={2.5}>
        {usableApis.length === 0 && (
          <Alert
            className="kt-api-usable-empty"
            severity="warning"
            role="status"
          >
            {i18n("fab_no_keyed_provider")}
          </Alert>
        )}

        <Box>
          {bulkMode ? (
            <Box className="kt-bulk-bar">
              <Box className="kt-toolbar-row__group">
                <Button
                  size="small"
                  variant="text"
                  disabled={displayedApiItems.length === 0}
                  onClick={handleToggleAllApis}
                >
                  {allApisChecked ? i18n("deselect_all") : i18n("select_all")}
                </Button>
                <span className="kt-bulk-bar__count">
                  {checkedApiCount} / {displayedApiItems.length}
                </span>
              </Box>
              <Box className="kt-toolbar-row__group">
                <Button
                  size="small"
                  variant="text"
                  disabled={!hasCheckedApis}
                  onClick={handlePinCheckedApis}
                  startIcon={<PushPinIcon />}
                >
                  {i18n("pin_to_top")}
                </Button>
                <Button
                  size="small"
                  variant="text"
                  disabled={!hasCheckedApis}
                  onClick={handleEnableCheckedApis}
                  startIcon={<CheckCircleOutlineIcon />}
                >
                  {i18n("enable")}
                </Button>
                <Button
                  size="small"
                  variant="text"
                  disabled={!hasCheckedApis}
                  onClick={handleDisableCheckedApis}
                  startIcon={<BlockIcon />}
                >
                  {i18n("disable")}
                </Button>
                <Button
                  size="small"
                  variant="text"
                  color="error"
                  disabled={!hasCheckedApis}
                  onClick={handleDeleteCheckedApis}
                  startIcon={<DeleteIcon />}
                >
                  {i18n("delete_selected_services")}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleToggleBulkMode}
                >
                  {i18n("exit_bulk_mode")}
                </Button>
              </Box>
            </Box>
          ) : (
            <Box className="kt-toolbar-row">
              <Box className="kt-toolbar-row__group">
                <Button
                  size="small"
                  id="add-api-button"
                  variant="contained"
                  onClick={handleClick}
                  aria-controls={open ? "add-api-menu" : undefined}
                  aria-haspopup="true"
                  aria-expanded={open ? "true" : undefined}
                  endIcon={<KeyboardArrowDownIcon />}
                  startIcon={<AddIcon />}
                >
                  {i18n("add_service")}
                </Button>
              </Box>
              <Box className="kt-toolbar-row__group">
                <Button
                  id="api-sort-button"
                  size="small"
                  variant="text"
                  disabled={!canAlphabeticallySort}
                  onClick={(event) => setSortAnchorEl(event.currentTarget)}
                  aria-controls={sortMenuOpen ? "api-sort-menu" : undefined}
                  aria-haspopup="menu"
                  aria-expanded={sortMenuOpen ? "true" : undefined}
                  aria-label={`${i18n("sort_alphabetically")}: ${apiSortModeLabel}`}
                  startIcon={<SwapVertIcon />}
                  endIcon={<KeyboardArrowDownIcon />}
                >
                  {`${i18n("sort_alphabetically")}: ${apiSortModeLabel}`}
                </Button>
                <Button
                  size="small"
                  variant="text"
                  aria-pressed={bulkMode}
                  onClick={handleToggleBulkMode}
                >
                  {i18n("bulk_actions")}
                </Button>
              </Box>
            </Box>
          )}
          <Menu
            id="api-sort-menu"
            anchorEl={sortAnchorEl}
            open={sortMenuOpen}
            onClose={handleSortMenuClose}
            MenuListProps={{
              "aria-labelledby": "api-sort-button",
            }}
          >
            <MenuItem
              role="menuitemradio"
              aria-checked={apiSortMode === API_SORT_MODES.ASC}
              selected={apiSortMode === API_SORT_MODES.ASC}
              onClick={() => handleAlphaSortApis(API_SORT_MODES.ASC)}
            >
              A–Z
            </MenuItem>
            <MenuItem
              role="menuitemradio"
              aria-checked={apiSortMode === API_SORT_MODES.DESC}
              selected={apiSortMode === API_SORT_MODES.DESC}
              onClick={() => handleAlphaSortApis(API_SORT_MODES.DESC)}
            >
              Z–A
            </MenuItem>
          </Menu>
          <Menu
            id="add-api-menu"
            anchorEl={anchorEl}
            open={open}
            onClose={handleClose}
            MenuListProps={{
              "aria-labelledby": "add-api-button",
              sx: { pt: 0 },
            }}
            PaperProps={{
              sx: { maxHeight: 420, width: 320 },
            }}
          >
            <Box
              className="kt-cmdk-input-row"
              sx={{
                position: "sticky",
                top: 0,
                zIndex: 1,
                bgcolor: "var(--kt-sf0)",
                py: 1,
                px: 1.5,
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  handleClose();
                  return;
                }
                e.stopPropagation();
              }}
            >
              <SearchRoundedIcon aria-hidden="true" />
              <input
                type="search"
                autoFocus
                className="kt-cmdk-input"
                placeholder={i18n("search_services_placeholder")}
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                aria-label={i18n("search_services_placeholder")}
                style={{ fontSize: "0.875rem" }}
              />
            </Box>
            {filteredApiTypes.length === 0 ? (
              <Box
                role="status"
                sx={{
                  px: 2,
                  py: 2,
                  textAlign: "center",
                  fontSize: "var(--kt-text-sm, 0.8125rem)",
                  color: "var(--kt-onv)",
                }}
              >
                {i18n("no_options_found")}
              </Box>
            ) : (
              filteredApiTypes.map((apiOption) => (
                <MenuItem
                  key={apiOption.type}
                  onClick={() => handleMenuItemClick(apiOption.type)}
                  sx={{ gap: 1 }}
                >
                  <ApiProviderIcon
                    className="kt-api-provider-icon"
                    apiType={apiOption.type}
                    size={34}
                    imageSize={20}
                    lightSurface
                  />
                  <Box component="span" sx={{ flex: 1 }}>
                    {apiOption.label}
                  </Box>
                </MenuItem>
              ))
            )}
          </Menu>
        </Box>

        <Box className="kt-api-master-detail kt-master-detail">
          <Box className="kt-master-rail">
            <Box
              className="kt-master-rail__header"
              sx={{
                flexDirection: "column",
                alignItems: "stretch",
                gap: 1,
              }}
            >
              <SettingsSegmented
                value={listFilter}
                label={i18n("translate_service")}
                onChange={handleFilterChange}
                items={[
                  { value: "all", label: i18n("api_filter_all") },
                  { value: "enabled", label: i18n("api_filter_enabled") },
                ]}
              />
              <TextField
                size="small"
                fullWidth
                hiddenLabel
                type="search"
                value={listSearch}
                onChange={(event) => setListSearch(event.target.value)}
                placeholder={i18n("search_services_placeholder")}
                inputProps={{
                  "aria-label": i18n("search_services_placeholder"),
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRoundedIcon fontSize="small" aria-hidden="true" />
                    </InputAdornment>
                  ),
                  endAdornment: listSearch ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        edge="end"
                        aria-label={i18n("apis_clear_search")}
                        onClick={() => setListSearch("")}
                      >
                        <CloseRoundedIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />
            </Box>
            {displayedApiItems.length > 0 ? (
              <List
                disablePadding
                className="kt-master-rail__list kt-api-list"
                aria-label={i18n("apis_setting")}
              >
                {displayedApiItems.map(({ api }) => (
                  <ApiListItem
                    key={api.apiSlug}
                    api={api}
                    selected={api.apiSlug === selectedApiSlug}
                    bulkMode={bulkMode}
                    checked={checkedApiSlugSet.has(api.apiSlug)}
                    dragging={api.apiSlug === draggingApiSlug}
                    dragOver={api.apiSlug === dragOverApiSlug}
                    onSelect={() => handleSelectApi(api.apiSlug)}
                    onCheck={handleCheckApi}
                    onDragStart={(event) => handleDragStart(event, api.apiSlug)}
                    onDragOver={(event) => handleDragOver(event, api.apiSlug)}
                    onDrop={(event) => handleDrop(event, api.apiSlug)}
                    onDragEnd={handleDragEnd}
                    onMove={(direction) =>
                      handleMoveApi(api.apiSlug, direction)
                    }
                  />
                ))}
                {collapsedPresetItems.length > 0 && (
                  <ListItem
                    disablePadding
                    className="kt-master-rail__more-item"
                  >
                    <Button
                      fullWidth
                      size="small"
                      variant="text"
                      className="kt-master-rail__more-btn"
                      startIcon={
                        showAllPresets ? (
                          <ExpandLessRoundedIcon fontSize="small" />
                        ) : (
                          <ExpandMoreRoundedIcon fontSize="small" />
                        )
                      }
                      onClick={() => setShowAllPresets((prev) => !prev)}
                    >
                      {showAllPresets
                        ? i18n("show_less_items")
                        : i18n("apis_more_presets").replace(
                            "{count}",
                            collapsedPresetItems.length
                          )}
                    </Button>
                  </ListItem>
                )}
              </List>
            ) : (
              <Box className="kt-master-rail__empty">
                <Stack spacing={1} alignItems="center">
                  <span>
                    {normalizedListSearch
                      ? i18n("apis_search_empty")
                      : listFilter === "enabled" && apiItems.length > 0
                        ? i18n("apis_filter_empty")
                        : i18n("overview_no_service_short")}
                  </span>
                  {normalizedListSearch ? (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setListSearch("")}
                    >
                      {i18n("apis_clear_search")}
                    </Button>
                  ) : listFilter === "enabled" && apiItems.length > 0 ? (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => handleFilterChange("all")}
                    >
                      {i18n("apis_view_all")}
                    </Button>
                  ) : null}
                </Stack>
              </Box>
            )}
          </Box>
          {selectedApiItem && (
            <Box
              className="kt-master-detail-pane kt-api-detail"
              ref={detailPanelRef}
              sx={{
                containerName: "api-detail",
                containerType: "inline-size",
              }}
            >
              <ApiFields
                key={selectedApiItem.api.apiSlug}
                apiSlug={selectedApiItem.api.apiSlug}
                deleteApi={deleteApi}
                copyApi={handleCopyApi}
                autoFocus={selectedApiItem.api.apiSlug === autoFocusApiSlug}
                onAutoFocusConsumed={handleAutoFocusConsumed}
              />
            </Box>
          )}
        </Box>
      </Stack>
    </Box>
  );
}
