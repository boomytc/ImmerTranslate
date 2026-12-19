import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { useLocation } from "react-router-dom";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import CodeField from "./CodeField";
import Button from "@mui/material/Button";
import ButtonGroup from "@mui/material/ButtonGroup";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LoadingButton from "@mui/lab/LoadingButton";
import MenuItem from "@mui/material/MenuItem";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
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
import RestoreIcon from "@mui/icons-material/Restore";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ExpandInFlow from "../../components/ExpandInFlow";
import { useRules } from "../../hooks/Rules";
import {
  SettingsCard,
  SettingsDisclosure,
  SettingsRow,
  SettingsSegmented,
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
import ShowMoreButton from "./ShowMoreButton";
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

const API_LIST_CONTROL_SIZE = 24;
const API_LIST_CONTROL_GAP = 0.5;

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

function ApiTestSplitButton({
  api,
  canTestConnection,
  connectionLoading,
  onTestConnection,
  onTranslateResult,
}) {
  const i18n = useI18n();
  const { setting: { prompts, subtitleSetting } = {} } = useSetting();
  const [loading, setLoading] = useState(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState(null);
  const menuOpen = Boolean(menuAnchorEl);
  const isBusy = loading || connectionLoading;

  const handleApiTest = async () => {
    setMenuAnchorEl(null);
    const startMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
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
      if (!trText) {
        throw new Error("empty result");
      }
      const latencyMs = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          startMs
      );
      onTranslateResult?.({
        kind: "translate",
        ok: true,
        latencyMs,
        summary: i18n("test_success"),
        sourceText: text,
        translatedText: trText,
      });
    } catch (err) {
      const latencyMs = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          startMs
      );
      let msg = err?.message || String(err || "");
      try {
        msg = JSON.stringify(JSON.parse(msg), null, 2);
      } catch (_err) {
        // skip
      }
      onTranslateResult?.({
        kind: "translate",
        ok: false,
        latencyMs,
        summary: i18n("test_failed"),
        rawError: msg,
      });
    } finally {
      setLoading(false);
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

function ApiHookFields({ reqHook, resHook, onChange, i18n }) {
  return (
    <>
      <CodeField
        size="small"
        label={i18n("request_hook")}
        name="reqHook"
        value={reqHook}
        onChange={onChange}
        maxRows={10}
        FormHelperTextProps={{
          component: "div",
        }}
        helperText={
          <Box component="pre" sx={{ overflowX: "auto" }}>
            {i18n("request_hook_helper")}
          </Box>
        }
      />
      <CodeField
        size="small"
        label={i18n("response_hook")}
        name="resHook"
        value={resHook}
        onChange={onChange}
        maxRows={10}
        FormHelperTextProps={{
          component: "div",
        }}
        helperText={
          <Box component="pre" sx={{ overflowX: "auto" }}>
            {i18n("response_hook_helper")}
          </Box>
        }
      />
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
          {Number.isFinite(diagnostic.latencyMs) && (
            <span className="kt-api-diagnostic__latency">
              {`${diagnostic.latencyMs} ms`}
            </span>
          )}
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

function ApiFields({ apiSlug, deleteApi, copyApi, onDirtyChange }) {
  const { api, update, reset } = useApiItem(apiSlug);
  const { prompts } = usePromptList();
  const rules = useRules();
  const i18n = useI18n();
  const alert = useAlert();
  const [formData, setFormData] = useState(() => api || {});
  const [showMore, setShowMore] = useState(false);
  const [modelOptions, setModelOptions] = useState([]);
  const [modelThinkingCapabilities, setModelThinkingCapabilities] = useState(
    {}
  );
  const modelThinkingCapabilitiesRef = useRef({});
  const [modelListStatus, setModelListStatus] = useState("idle");
  const [modelListError, setModelListError] = useState("");
  const [diagnostic, setDiagnostic] = useState(null);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const requestedModelListKeyRef = useRef("");
  const modelListRequestIdRef = useRef(0);
  const lastSyncedApiRef = useRef(api);
  const pendingOpenRouterResolutionRef = useRef(false);
  const confirm = useConfirm();
  const [actionsAnchorEl, setActionsAnchorEl] = useState(null);
  const actionsMenuOpen = Boolean(actionsAnchorEl);

  useLayoutEffect(() => {
    // Capture the baseline before React processes the queued state update.
    const previousApi = lastSyncedApiRef.current;
    setFormData((currentFormData) => {
      if (
        !api ||
        currentFormData?.apiSlug !== apiSlug ||
        previousApi?.apiSlug !== apiSlug
      ) {
        return api || {};
      }

      // Rebase only edited fields so newer persisted values are not rolled back.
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
        // A synced status change also owns its dependent pin/disabled order.
        nextFormData.sortOrder = api.sortOrder;
      }
      return nextFormData;
    });
    lastSyncedApiRef.current = api;
  }, [api, apiSlug]);

  useLayoutEffect(() => {
    modelListRequestIdRef.current += 1;
    setShowMore(false);
    setModelOptions([]);
    setModelThinkingCapabilities({});
    modelThinkingCapabilitiesRef.current = {};
    setModelListStatus("idle");
    setModelListError("");
    setActionsAnchorEl(null);
    requestedModelListKeyRef.current = "";
    pendingOpenRouterResolutionRef.current = false;
  }, [apiSlug]);

  useEffect(
    () => () => {
      modelListRequestIdRef.current += 1;
    },
    []
  );

  const activeFormData = useMemo(
    () => (formData?.apiSlug === apiSlug ? formData : api || {}),
    [api, apiSlug, formData]
  );

  const isBuiltin = apiTypeOf(activeFormData) === OPT_TRANS_BUILTINAI;
  const builtinAvailable = isBuiltinAiSupported();
  const isBuiltinUnsupported = isBuiltin && !builtinAvailable;

  const isModified = useMemo(() => {
    if (!api || activeFormData?.apiSlug !== apiSlug) {
      return false;
    }

    return JSON.stringify(api) !== JSON.stringify(activeFormData);
  }, [api, apiSlug, activeFormData]);

  useEffect(() => {
    onDirtyChange?.(isModified);
  }, [isModified, onDirtyChange]);

  const handleChange = (e) => {
    let { name, value, type, checked } = e.target;

    if (type === "checkbox" || type === "switch") {
      value = checked;
    }

    const shouldNormalizeThinking = [
      "model",
      "url",
      "thinkingMode",
      "thinkingEffort",
    ].includes(name);
    let cachedOpenRouterMetadata;
    let nextOpenRouterMode = thinkingMode;
    if (api?.apiType === OPT_TRANS_OPENROUTER && shouldNormalizeThinking) {
      const nextModel = name === "model" ? value : model;
      nextOpenRouterMode = name === "thinkingMode" ? value : thinkingMode;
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
        // Reopen the request path on the next user action without retrying in a loop.
        setModelListStatus("idle");
        setModelListError("");
      }
    }

    setFormData((prevData) => {
      const baseData = prevData?.apiSlug === apiSlug ? prevData : api || {};
      const newData = {
        ...baseData,
        [name]: value,
      };

      if (name === "useStream" && value === false) {
        newData.streamRenderMode = "disabled";
      }

      if (name === "isDisabled") {
        const isBuiltinUnsupported =
          apiTypeOf(baseData) === OPT_TRANS_BUILTINAI &&
          !isBuiltinAiSupported();
        if (isBuiltinUnsupported && !value) {
          return prevData;
        }
        newData.sortOrder = value ? 999 : 0;
      }

      if (shouldNormalizeThinking && THINKING_API_REGISTRY[baseData.apiType]) {
        // Clear stale effort when the model, URL, or mode changes.
        if (["model", "url", "thinkingMode"].includes(name)) {
          newData.thinkingEffort = "_default";
        }
        Object.assign(
          newData,
          normalizeThinkingSettings({
            ...newData,
            openRouterMetadata: cachedOpenRouterMetadata,
          })
        );
      }

      return newData;
    });
  };

  const handlePromptChange = (e) => {
    e?.preventDefault();
    const { name, value } = e.target;
    const prompt = prompts.find((item) => item.slug === value);

    setFormData((prevData) => {
      const baseData = prevData?.apiSlug === apiSlug ? prevData : api || {};
      const newData = {
        ...baseData,
        [name]: value,
      };

      if (name === "batchPromptSlug" && prompt) {
        newData.systemPrompt = prompt.systemPrompt;
      }

      if (name === "nobatchPromptSlug" && prompt) {
        newData.nobatchPrompt = prompt.systemPrompt;
        newData.nobatchUserPrompt = prompt.userPrompt;
      }

      if (name === "subtitlePromptSlug" && prompt) {
        newData.subtitlePrompt = prompt.systemPrompt;
      }

      if (name === "dictPromptSlug" && prompt) {
        newData.dictPrompt = prompt.systemPrompt;
        newData.dictUserPrompt = prompt.userPrompt;
      }

      return newData;
    });
  };

  const handleTranslationPromptChange = (e) => {
    e?.preventDefault();
    const { value } = e.target;
    const prompt = translationPromptOptions.find((item) => item.slug === value);
    if (!prompt) return;

    setFormData((prevData) => {
      const baseData = prevData?.apiSlug === apiSlug ? prevData : api || {};
      const isBatch =
        prompt.isBatch !== undefined
          ? Boolean(prompt.isBatch)
          : prompt.category === PROMPT_CATEGORY_BATCH_SYSTEM;

      const newData = {
        ...baseData,
      };

      if (isBatch) {
        newData.useBatchFetch = true;
        newData.batchPromptSlug = prompt.slug;
        newData.systemPrompt = prompt.systemPrompt;
        newData.batchUserPrompt = prompt.userPrompt;
        if (prompt.protocol) {
          newData.batchProtocol = prompt.protocol;
        } else {
          delete newData.batchProtocol;
        }
      } else {
        newData.useBatchFetch = false;
        newData.nobatchPromptSlug = prompt.slug;
        newData.nobatchPrompt = prompt.systemPrompt;
        newData.nobatchUserPrompt = prompt.userPrompt;
      }

      return newData;
    });
  };

  const handleSave = async () => {
    const nextFormData = { ...activeFormData };
    if (isBuiltinUnsupported) {
      nextFormData.isDisabled = true;
      nextFormData.sortOrder = 999;
    }
    if (thinkingParam) {
      // Revalidate the final fields so test requests and saved settings stay aligned.
      Object.assign(
        nextFormData,
        normalizeThinkingSettings({
          ...nextFormData,
          openRouterMetadata:
            nextFormData.apiType === OPT_TRANS_OPENROUTER
              ? modelThinkingCapabilitiesRef.current[nextFormData.model]
              : undefined,
        })
      );
    }
    try {
      await update(nextFormData);
      setFormData(nextFormData);
      alert.success(i18n("save_success"));
    } catch (err) {
      kissLog("save api setting", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const handleDiscard = () => {
    setFormData(api || {});
  };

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
    try {
      await reset();
      // Drop the draft so the form follows the API produced by reset.
      setFormData(null);
      alert.success(i18n("restore_default_success"));
    } catch (err) {
      kissLog("reset api setting", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const handleCopy = () => {
    setActionsAnchorEl(null);
    copyApi(activeFormData);
  };

  const handleDelete = async () => {
    setActionsAnchorEl(null);
    const displayName = getApiDisplayName(activeFormData);
    const isConfirmed = await confirm({
      message: i18n("delete_api_confirm").replace("{name}", displayName),
      confirmText: i18n("delete"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      try {
        await deleteApi(apiSlug);
      } catch (err) {
        kissLog("delete api setting", err);
        alert.error(i18n("error_got_some_wrong"));
      }
    }
  };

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
  const contextForcesSerialBatch =
    useContext && API_SPE_TYPES.context.has(apiType);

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

  const showKeyField =
    (!API_SPE_TYPES.machine.has(apiType) || apiType === OPT_TRANS_QWENMT) &&
    apiType !== OPT_TRANS_BUILTINAI;
  const apiKeyUrl = getApiKeyUrl(activeFormData);
  const requiresKey =
    apiRequiresKey(activeFormData) && apiType !== OPT_TRANS_CUSTOMIZE;
  const isKeyEmpty = !key || !String(key).trim();
  const canTestConnection = showKeyField || isBuiltin;
  const connectionRequestRef = useRef(0);

  useEffect(() => {
    connectionRequestRef.current += 1;
    setDiagnostic(null);
    setConnectionLoading(false);
  }, [apiSlug, apiType, key, url]);

  const handleTestConnection = async () => {
    const requestId = ++connectionRequestRef.current;
    const startMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    setDiagnostic(null);
    setConnectionLoading(true);
    try {
      const result = await testApiConnection({
        apiType,
        apiSlug,
        modelListUrl: (url || "").trim(),
        key,
      });
      if (connectionRequestRef.current === requestId) {
        const latencyMs = Math.round(
          (typeof performance !== "undefined"
            ? performance.now()
            : Date.now()) - startMs
        );
        const described = describeConnectionResult(result, i18n);
        setDiagnostic(
          described
            ? {
                kind: "connection",
                ok: described.ok,
                latencyMs,
                summary: described.text,
                rawError: !described.ok
                  ? JSON.stringify(result, null, 2)
                  : undefined,
              }
            : null
        );
      }
    } finally {
      if (connectionRequestRef.current === requestId) {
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
  // Keep the mode selector visible for unknown models so the fallback is explicit.
  const thinkingParam = Boolean(THINKING_API_REGISTRY[apiType]);
  const hasResolvedOpenRouterThinking =
    apiType === OPT_TRANS_OPENROUTER &&
    thinkingEffort !== undefined &&
    thinkingEffort !== "_default";
  // A persisted OpenRouter effort was already normalized by the settings page.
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
  const translationPromptOptions = useMemo(
    () => getAllTranslationPromptOptions(prompts),
    [prompts]
  );
  const selectedTranslationPromptSlug = useBatchFetch
    ? selectedBatchPromptSlug
    : selectedNobatchPromptSlug;
  const effectiveTranslationPromptSlug = translationPromptOptions.some(
    (p) => p.slug === selectedTranslationPromptSlug
  )
    ? selectedTranslationPromptSlug
    : translationPromptOptions[0]?.slug || "";
  const subtitlePromptOptions = useMemo(
    () => getSubtitlePromptOptions(prompts),
    [prompts]
  );
  const dictionaryPromptOptions = useMemo(
    () => getDictionaryPromptOptions(prompts),
    [prompts]
  );

  const keyHelper = useMemo(() => {
    const parts = [];
    if (API_SPE_TYPES.mulkeys.has(apiType)) parts.push(i18n("mulkeys_help"));
    if (API_SPE_TYPES.ai.has(apiType) || apiType === OPT_TRANS_QWENMT) {
      parts.push(i18n("byok_key_help"));
    }
    return parts.join(" ");
  }, [apiType, i18n]);

  const presetModelSet = useMemo(
    () => new Set(getPresetModels(apiType)),
    [apiType]
  );

  const allModelOptions = useMemo(() => {
    const baseOptions = getPresetModels(apiType);
    return Array.from(new Set([...baseOptions, ...modelOptions]));
  }, [apiType, modelOptions]);

  const modelListHelperText = useMemo(() => {
    if (modelListStatus === "loading") {
      return i18n("model_list_loading");
    }

    if (modelListStatus === "empty") {
      return i18n("model_list_empty");
    }

    if (modelListStatus === "error") {
      return `${i18n("model_list_fetch_failed")}: ${modelListError}`;
    }

    return "";
  }, [i18n, modelListError, modelListStatus]);

  const handleLoadModelList = useCallback(
    async ({ force = false } = {}) => {
      if (apiType === OPT_TRANS_OPENROUTER && thinkingMode !== "auto") {
        // The model catalog includes OpenRouter capabilities used for normalization.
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

      // 缺地址或需密钥但未填写有效 Key 时不发请求，但把失败显示在 Model 下方；免密引擎（如 Ollama）直接放行。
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
        // Ignore stale successes after the URL, key, or request generation changes.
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
        // Ignore stale failures after the URL, key, or request generation changes.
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
    setFormData((prevData) => {
      const baseData = prevData?.apiSlug === apiSlug ? prevData : api || {};
      // Apply async results only while the form still targets the same model and mode.
      if (baseData.model !== model || baseData.thinkingMode !== thinkingMode) {
        return baseData;
      }
      return {
        ...baseData,
        thinkingEffort: resolved.thinkingEffort,
      };
    });
    pendingOpenRouterResolutionRef.current = false;
  }, [
    api,
    apiSlug,
    apiType,
    handleLoadModelList,
    model,
    modelListStatus,
    modelThinkingCapabilities,
    thinkingEffort,
    thinkingMode,
    url,
  ]);

  const effectiveKeyHelper = useMemo(() => {
    const parts = [];
    if (requiresKey && isKeyEmpty) parts.push(i18n("api_key_missing_tip"));
    if (keyHelper) parts.push(keyHelper);
    return parts.join(" ");
  }, [i18n, isKeyEmpty, keyHelper, requiresKey]);

  const headerMetaParts = [apiType, getApiCategoryLabel(apiType, i18n)];
  if (API_SPE_TYPES.sponsors.has(apiType)) {
    headerMetaParts.push(i18n("api_sponsor"));
  }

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
              <span>{headerMetaParts.join(" · ")}</span>
              {isBuiltin && builtinAvailable && (
                <span className="kt-inline-status kt-inline-status--ok">
                  · {i18n("builtin_ai_ready")}
                </span>
              )}
            </Box>
          </Box>
        </Stack>
        <Stack
          className="kt-api-detail__status-actions"
          direction="row"
          alignItems="center"
          spacing={1.5}
          useFlexGap
          flexWrap="wrap"
        >
          <FormControlLabel
            labelPlacement="start"
            control={
              <Switch
                size="small"
                name="isDisabled"
                checked={isBuiltinUnsupported ? false : !isDisabled}
                disabled={isBuiltinUnsupported}
                onChange={(event) =>
                  handleChange({
                    target: {
                      name: "isDisabled",
                      type: "switch",
                      checked: !event.target.checked,
                    },
                  })
                }
              />
            }
            label={i18n("service_enabled")}
            sx={{ m: 0, gap: 1 }}
          />
          <FormControlLabel
            labelPlacement="start"
            control={
              <Switch
                size="small"
                name="isPinned"
                checked={sortOrder === -1}
                onChange={(event) => {
                  setFormData((prev) => ({
                    ...(prev?.apiSlug === apiSlug ? prev : api || {}),
                    sortOrder: event.target.checked ? -1 : 0,
                  }));
                }}
                disabled={isBuiltinUnsupported || isDisabled}
              />
            }
            label={i18n("is_pinned")}
            sx={{ m: 0, gap: 1 }}
          />
        </Stack>
      </Stack>
      {isBuiltinUnsupported && (
        <Alert severity="warning" className="kt-api-builtin-unsupported-alert">
          {i18n("builtin_ai_unsupported_hint")}
        </Alert>
      )}
      <Box>
        <TextField
          size="small"
          fullWidth
          label={i18n("api_name")}
          name="apiName"
          value={apiName}
          onChange={handleChange}
        />
      </Box>

      {showKeyField && (
        <Box
          className="kt-api-key-block"
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <TextField
            size="small"
            label={i18n("api_url")}
            name="url"
            value={url}
            onChange={handleChange}
            multiline={apiType === OPT_TRANS_DEEPLX}
            maxRows={10}
            helperText={
              apiType === OPT_TRANS_DEEPLX
                ? i18n("mulkeys_help")
                : apiType === OPT_TRANS_CUSTOMIZE
                  ? i18n("custom_url_help")
                  : apiType === OPT_TRANS_GEMINI
                    ? i18n("gemini_url_help")
                    : apiType === OPT_TRANS_GEMINI_2
                      ? i18n("gemini_2_url_help")
                      : ""
            }
          />
          <Box className="kt-api-key-field-wrap">
            {Boolean(apiKeyUrl || (requiresKey && isKeyEmpty)) && (
              <Box className="kt-api-key-header">
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <span className="kt-api-key-header__label">
                    {i18n("api_key")}
                  </span>
                  {requiresKey && isKeyEmpty && (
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
                  )}
                </Box>
                {apiKeyUrl && (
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
                )}
              </Box>
            )}
            <SensitiveTextField
              size="small"
              fullWidth
              hiddenLabel={Boolean(apiKeyUrl || (requiresKey && isKeyEmpty))}
              label={
                apiKeyUrl || (requiresKey && isKeyEmpty)
                  ? undefined
                  : i18n("api_key")
              }
              toggleLabel={i18n("api_key")}
              name="key"
              value={key}
              onChange={handleChange}
              multiline={API_SPE_TYPES.mulkeys.has(apiType)}
              maxRows={10}
              inputProps={
                apiKeyUrl || (requiresKey && isKeyEmpty)
                  ? { "aria-label": i18n("api_key") }
                  : undefined
              }
              helperText={effectiveKeyHelper || undefined}
            />
          </Box>
        </Box>
      )}

      {apiType === OPT_TRANS_AZUREAI && (
        <TextField
          size="small"
          label={i18n("api_region")}
          name="region"
          value={region}
          onChange={handleChange}
        />
      )}

      {apiType === OPT_TRANS_YANDEX && (
        <TextField
          size="small"
          label={i18n("api_folder_id")}
          name="folderId"
          value={folderId}
          onChange={handleChange}
        />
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
            <Box>
              <ReusableAutocomplete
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
                label={i18n("api_model")}
                value={model}
                onChange={handleChange}
                onFocus={handleLoadModelList}
                loading={modelListStatus === "loading"}
                loadingText={i18n("model_list_loading")}
                noOptionsText={i18n("model_list_empty")}
                textFieldProps={{
                  helperText: modelListHelperText,
                  error: modelListStatus === "error",
                }}
              />
            </Box>
            <Box>
              <ReusableAutocomplete
                freeSolo
                size="small"
                fullWidth
                options={BUILTIN_STONES}
                name="tone"
                label={i18n("translation_style")}
                value={tone}
                onChange={handleChange}
              />
            </Box>
            {apiType !== OPT_TRANS_QWENMT &&
              apiType !== OPT_TRANS_GEMINI &&
              apiType !== OPT_TRANS_GEMINI_2 && (
                <Box>
                  <ValidationInput
                    size="small"
                    fullWidth
                    label={i18n("api_temperature")}
                    type="number"
                    name="temperature"
                    value={temperature}
                    onChange={handleChange}
                    min={0.0}
                    max={2.0}
                    isFloat={true}
                    endAdornment="0–2"
                    inputProps={{
                      step: 0.1,
                    }}
                  />
                </Box>
              )}
            {apiType !== OPT_TRANS_QWENMT && (
              <Box>
                <ValidationInput
                  size="small"
                  fullWidth
                  label={i18n("api_max_tokens")}
                  type="number"
                  name="maxTokens"
                  value={maxTokens}
                  onChange={handleChange}
                  min={0}
                  max={1000000}
                />
              </Box>
            )}
          </Box>
        </Box>
      )}

      {apiType === OPT_TRANS_CUSTOMIZE && (
        <ApiHookFields
          reqHook={reqHook}
          resHook={resHook}
          onChange={handleChange}
          i18n={i18n}
        />
      )}

      {API_SPE_TYPES.batch.has(apiType) && !API_SPE_TYPES.ai.has(apiType) && (
        <Box
          component="ul"
          className="kt-settings-advanced__rows"
          sx={{
            borderTop: "1px solid var(--kt-linev)",
            borderBottom: "1px solid var(--kt-linev)",
          }}
        >
          <SettingsRow label={i18n("use_batch_fetch")}>
            <SettingsSwitch
              checked={Boolean(useBatchFetch)}
              label={i18n("use_batch_fetch")}
              onChange={(checked) =>
                handleChange({
                  target: { name: "useBatchFetch", type: "switch", checked },
                })
              }
            />
          </SettingsRow>
        </Box>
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
                    handleChange({
                      target: { name: "useStream", type: "switch", checked },
                    })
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
                    handleChange({
                      target: { name: "streamRenderMode", value },
                    })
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
                      handleChange({
                        target: { name: "useContext", type: "switch", checked },
                      })
                    }
                  />
                </SettingsRow>
                <SettingsRow label={i18n("context_size")}>
                  <ValidationInput
                    size="small"
                    hiddenLabel
                    fullWidth
                    name="contextSize"
                    value={contextSize}
                    inputProps={{ "aria-label": i18n("context_size") }}
                    onChange={handleChange}
                    min={1}
                    max={20}
                  />
                </SettingsRow>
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
          <Box sx={apiFieldsGridSx}>
            <Box>
              <TextField
                select
                fullWidth
                size="small"
                name="translationPromptSlug"
                value={effectiveTranslationPromptSlug}
                label={i18n("translation_prompt", "翻译提示词")}
                onChange={handleTranslationPromptChange}
              >
                {translationPromptOptions.map((prompt) => (
                  <MenuItem key={prompt.slug} value={prompt.slug}>
                    {getTranslationPromptDisplayName(prompt, i18n)}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box>
              <TextField
                select
                fullWidth
                size="small"
                name="subtitlePromptSlug"
                value={selectedSubtitlePromptSlug}
                label={i18n("subtitle_prompt", "AI断句提示词")}
                onChange={handlePromptChange}
              >
                {subtitlePromptOptions.map((prompt) => (
                  <MenuItem key={prompt.slug} value={prompt.slug}>
                    {getPromptDisplayName(prompt, i18n)}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box>
              {/* AI 词典使用独立提示词，避免复用普通翻译提示词时输出格式不可控。 */}
              <TextField
                select
                fullWidth
                size="small"
                name="dictPromptSlug"
                value={selectedDictPromptSlug}
                label={i18n("ai_dict_prompt", "AI词典提示词")}
                onChange={handlePromptChange}
              >
                {dictionaryPromptOptions.map((prompt) => (
                  <MenuItem key={prompt.slug} value={prompt.slug}>
                    {getPromptDisplayName(prompt, i18n)}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          </Box>
        </Box>
      )}

      {thinkingParam && (
        <Box>
          <Box sx={apiFieldsGridSx}>
            <Box>
              <TextField
                select
                fullWidth
                size="small"
                name="thinkingMode"
                value={thinkingMode}
                label={i18n("thinking_mode")}
                onChange={handleChange}
                error={showUnknownThinkingWarning}
                helperText={
                  showUnknownThinkingWarning
                    ? i18n("thinking_unknown_model_helper")
                    : showMinimumThinkingHelper
                      ? i18n("gemini_thinking_minimum_helper")
                      : i18n("thinking_mode_helper")
                }
              >
                <MenuItem value="auto">
                  {i18n("thinking_mode_default")}
                </MenuItem>
                <MenuItem value="enabled">
                  {i18n("thinking_mode_enabled")}
                </MenuItem>
                <MenuItem value="disabled">
                  {i18n("thinking_mode_disabled")}
                </MenuItem>
              </TextField>
            </Box>
            {thinkingMode === "enabled" && thinkingEfforts && (
              <Box>
                <TextField
                  select
                  fullWidth
                  size="small"
                  name="thinkingEffort"
                  value={selectedThinkingEffort}
                  label={i18n("thinking_effort")}
                  onChange={handleChange}
                >
                  {thinkingEfforts.map((e) => (
                    <MenuItem key={e.value} value={e.value}>
                      {e.label}
                    </MenuItem>
                  ))}
                  {(apiType !== OPT_TRANS_OPENROUTER ||
                    thinkingEffort === null) && (
                    <MenuItem value="_default">
                      {i18n("thinking_effort_default")}
                    </MenuItem>
                  )}
                </TextField>
              </Box>
            )}
          </Box>
        </Box>
      )}

      {showMore && (
        <>
          {API_SPE_TYPES.batch.has(apiType) && (
            <Box>
              <Box sx={apiFieldsGridSx}>
                <Box>
                  <ValidationInput
                    size="small"
                    fullWidth
                    label={i18n("batch_interval")}
                    type="number"
                    name="batchInterval"
                    value={batchInterval}
                    onChange={handleChange}
                    min={10}
                    max={10000}
                  />
                </Box>
                <Box>
                  <ValidationInput
                    size="small"
                    fullWidth
                    label={i18n("batch_size")}
                    type="number"
                    name="batchSize"
                    value={batchSize}
                    onChange={handleChange}
                    min={1}
                    max={100}
                  />
                </Box>
                <Box>
                  <ValidationInput
                    size="small"
                    fullWidth
                    label={i18n("batch_length")}
                    type="number"
                    name="batchLength"
                    value={batchLength}
                    onChange={handleChange}
                    min={1000}
                    max={100000}
                  />
                </Box>
                <Box>
                  <ValidationInput
                    size="small"
                    fullWidth
                    label={i18n("batch_concurrency")}
                    type="number"
                    name="batchConcurrency"
                    value={contextForcesSerialBatch ? 1 : batchConcurrency}
                    onChange={handleChange}
                    min={1}
                    max={100}
                    disabled={contextForcesSerialBatch}
                    helperText={
                      contextForcesSerialBatch
                        ? i18n("batch_concurrency_context_hint")
                        : ""
                    }
                  />
                </Box>
              </Box>
            </Box>
          )}
          <Box>
            <Box sx={apiFieldsGridSx}>
              <Box>
                <ValidationInput
                  size="small"
                  fullWidth
                  label={i18n("fetch_limit")}
                  type="number"
                  name="fetchLimit"
                  value={fetchLimit}
                  onChange={handleChange}
                  min={1}
                  max={100}
                />
              </Box>
              <Box>
                <ValidationInput
                  size="small"
                  fullWidth
                  label={i18n("fetch_interval")}
                  type="number"
                  name="fetchInterval"
                  value={fetchInterval}
                  onChange={handleChange}
                  min={0}
                  max={5000}
                />
              </Box>
              <Box>
                <ValidationInput
                  size="small"
                  fullWidth
                  label={i18n("http_timeout")}
                  type="number"
                  name="httpTimeout"
                  value={httpTimeout}
                  onChange={handleChange}
                  min={1}
                  max={600}
                />
              </Box>
            </Box>
          </Box>
          <Box>
            <Box sx={apiFieldsGridSx}>
              <Box>
                <TextField
                  select
                  fullWidth
                  size="small"
                  name="transAllnow"
                  value={transAllnow}
                  label={i18n("trigger_mode")}
                  onChange={handleChange}
                >
                  <MenuItem value={false}>{i18n("mk_pagescroll")}</MenuItem>
                  <MenuItem value={true}>{i18n("mk_pageopen")}</MenuItem>
                </TextField>
              </Box>
              <Box>
                <ValidationInput
                  fullWidth
                  size="small"
                  label={i18n("pagescroll_root_margin")}
                  type="number"
                  name="rootMargin"
                  value={rootMargin}
                  onChange={handleChange}
                  min={0}
                  max={10000}
                />
              </Box>
            </Box>
          </Box>
          <Box>
            <Box sx={apiFieldsGridSx}>
              <Box>
                <TextField
                  select
                  fullWidth
                  size="small"
                  name="placeholder"
                  value={placeholder}
                  label={i18n("api_placeholder")}
                  onChange={handleChange}
                >
                  {BUILTIN_PLACEHOLDERS.map((item) => (
                    <MenuItem key={item} value={item}>
                      {item}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
              <Box>
                <TextField
                  select
                  fullWidth
                  size="small"
                  name="placetag"
                  value={placetag}
                  label={i18n("api_placetag")}
                  onChange={handleChange}
                >
                  {BUILTIN_PLACETAGS.map((item) => (
                    <MenuItem key={item} value={item}>
                      {`<${item}>`}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
              <Box>
                <TextField
                  select
                  fullWidth
                  size="small"
                  name="placetagFormat"
                  value={placetagFormat}
                  label={i18n("placetag_format", "占位符格式")}
                  onChange={handleChange}
                >
                  <MenuItem value="compact">
                    {i18n("format_compact", "简洁格式 <a1>")}
                  </MenuItem>
                  <MenuItem value="attribute">
                    {i18n("format_attribute", "属性格式 <a i=1>")}
                  </MenuItem>
                </TextField>
              </Box>
            </Box>
          </Box>

          {(API_SPE_TYPES.ai.has(apiType) || apiType === OPT_TRANS_QWENMT) && (
            <TextField
              size="small"
              label={i18n("ai_terms")}
              helperText={i18n("ai_terms_helper")}
              name="aiTerms"
              value={aiTerms}
              onChange={handleChange}
              multiline
              maxRows={10}
            />
          )}

          {apiType !== OPT_TRANS_BUILTINAI && (
            <>
              <CodeField
                size="small"
                label={i18n("custom_header")}
                name="customHeader"
                value={customHeader}
                onChange={handleChange}
                maxRows={10}
                helperText={i18n("custom_header_help")}
              />
              <CodeField
                size="small"
                label={i18n("custom_body")}
                name="customBody"
                value={customBody}
                onChange={handleChange}
                maxRows={10}
                helperText={i18n(
                  apiType === OPT_TRANS_GEMINI
                    ? "gemini_interactions_custom_body_help"
                    : "custom_body_help"
                )}
              />
            </>
          )}

          {apiType !== OPT_TRANS_CUSTOMIZE &&
            apiType !== OPT_TRANS_BUILTINAI && (
              <ApiHookFields
                reqHook={reqHook}
                resHook={resHook}
                onChange={handleChange}
                i18n={i18n}
              />
            )}
        </>
      )}

      <Stack
        className={`kt-api-detail__footer ${
          isModified ? "kt-api-detail__footer--sticky" : ""
        }`.trim()}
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
          <Button
            size="small"
            variant="contained"
            onClick={handleSave}
            disabled={!isModified}
          >
            {i18n("save")}
          </Button>
          <ApiTestSplitButton
            api={activeFormData}
            canTestConnection={canTestConnection}
            connectionLoading={connectionLoading}
            onTestConnection={handleTestConnection}
            onTranslateResult={setDiagnostic}
          />
          {isModified && (
            <Button
              size="small"
              variant="text"
              onClick={handleDiscard}
              startIcon={<RestoreIcon />}
            >
              {i18n("discard_changes")}
            </Button>
          )}
        </Stack>
        <Stack
          className="kt-api-detail__secondary-actions"
          direction="row"
          alignItems="center"
          spacing={1}
        >
          <ShowMoreButton showMore={showMore} onChange={setShowMore} />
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
            {i18n("delete")}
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
  hasCheckedApis,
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
  const secondaryText =
    apiTypeOf(api) === OPT_TRANS_CUSTOMIZE
      ? api.url || api.apiType
      : api.model || api.apiType;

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
    if (!event.altKey) return;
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
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDrop={onDrop}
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
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        onKeyDown={handleCardKeyDown}
        sx={{ gap: API_LIST_CONTROL_GAP }}
      >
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
        <Box
          className={`kt-api-list__avatar ${
            bulkMode || hasCheckedApis || checked
              ? "kt-api-list__avatar--checking"
              : ""
          }`.trim()}
          sx={{ position: "relative", width: 34, height: 34, flex: "0 0 34px" }}
        >
          <ApiProviderIcon
            className="kt-api-provider-icon kt-api-list__avatar-icon"
            apiType={api.apiType}
            size={34}
            imageSize={20}
            lightSurface
            disabled={false}
          />
          <Box
            className={`kt-api-list__check kt-api-list__check-hover ${
              bulkMode || hasCheckedApis || checked
                ? "kt-api-list__check-hover--visible"
                : ""
            }`.trim()}
            role="checkbox"
            aria-checked={checked}
            aria-label={displayName}
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onCheck(e, api.apiSlug);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onCheck(e, api.apiSlug);
              }
            }}
            sx={{
              position: "absolute",
              inset: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "50%",
              bgcolor: "var(--kt-sf0)",
              border: "1px solid var(--kt-linev)",
              color: checked ? "primary.main" : "text.secondary",
              cursor: "pointer",
            }}
          >
            {checked ? (
              <CheckBoxRoundedIcon fontSize="small" />
            ) : (
              <CheckBoxOutlineBlankRoundedIcon fontSize="small" />
            )}
          </Box>
        </Box>
        <Box
          sx={{
            minWidth: 0,
            flex: 1,
            opacity: api.isDisabled ? 0.76 : 1,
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
        <span
          className={`kt-master-row__dot ${
            api.isDisabled
              ? "kt-master-row__dot--off"
              : missingKeyWarning
                ? "kt-master-row__dot--warn"
                : "kt-master-row__dot--ok"
          }`}
          aria-hidden="true"
        />
      </ListItemButton>
    </ListItem>
  );
}

export default function Apis() {
  const i18n = useI18n();
  const location = useLocation();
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

  const [detailKey, setDetailKey] = useState(0);
  const [detailDirty, setDetailDirty] = useState(false);
  const [selectedApiSlug, setSelectedApiSlug] = useState(
    () => location.state?.selectApiSlug || ""
  );
  const [addSearch, setAddSearch] = useState("");
  useEffect(() => {
    if (location.state?.selectApiSlug) {
      setSelectedApiSlug(location.state.selectApiSlug);
    }
  }, [location.state?.selectApiSlug]);
  const [listFilter, setListFilter] = useState("all");
  const [bulkMode, setBulkMode] = useState(false);
  const [checkedApiSlugs, setCheckedApiSlugs] = useState([]);
  const [draggingApiSlug, setDraggingApiSlug] = useState("");
  const [dragOverApiSlug, setDragOverApiSlug] = useState("");
  const detailPanelRef = useRef(null);
  const prevSelectedSlugRef = useRef("");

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
  const visibleApiItems = useMemo(
    () =>
      listFilter === "enabled"
        ? apiItems.filter(({ api }) => !api.isDisabled)
        : apiItems,
    [apiItems, listFilter]
  );
  // Same usable set as FAB/Popup. The management list below stays complete,
  // including keyed rows with a blank key, so they can still be enabled.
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
        : i18n("custom_option", "Custom");

  const apiSlugList = useMemo(
    () => visibleApiItems.map(({ api }) => api.apiSlug),
    [visibleApiItems]
  );

  const checkedApiSlugSet = useMemo(
    () => new Set(checkedApiSlugs),
    [checkedApiSlugs]
  );

  const checkedApiCount = checkedApiSlugs.length;
  const hasCheckedApis = checkedApiCount > 0;
  const allApisChecked =
    visibleApiItems.length > 0 && checkedApiCount === visibleApiItems.length;

  useEffect(() => {
    if (apiItems.length === 0) {
      setSelectedApiSlug("");
      return;
    }

    const selectedApiExists = apiItems.some(
      ({ api }) => api.apiSlug === selectedApiSlug
    );

    if (!selectedApiExists) {
      setSelectedApiSlug(apiItems[0].api.apiSlug);
    }
  }, [apiItems, selectedApiSlug]);

  useEffect(() => {
    setCheckedApiSlugs((prev) => {
      if (prev.length === 0) {
        return prev;
      }

      const apiSlugSet = new Set(apiSlugList);
      const next = prev.filter((apiSlug) => apiSlugSet.has(apiSlug));

      return next.length === prev.length ? prev : next;
    });
  }, [apiSlugList]);

  const selectedApiItem = useMemo(
    () => apiItems.find(({ api }) => api.apiSlug === selectedApiSlug),
    [apiItems, selectedApiSlug]
  );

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

  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);
  const [sortAnchorEl, setSortAnchorEl] = useState(null);
  const sortMenuOpen = Boolean(sortAnchorEl);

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

  const confirmDiscardDetailChanges = useCallback(async () => {
    if (!detailDirty) return true;

    return confirm({
      message: i18n(
        "discard_api_changes_confirm",
        "This API has unsaved changes. Discard them?"
      ),
      confirmText: i18n("discard_changes"),
      cancelText: i18n("cancel"),
    });
  }, [confirm, detailDirty, i18n]);

  const handleMenuItemClick = async (apiType) => {
    if (!(await confirmDiscardDetailChanges())) {
      handleClose();
      return;
    }
    const newApiSlug = addApi(apiType);
    setDetailDirty(false);
    setListFilter("all");
    setDetailKey((key) => key + 1);
    if (newApiSlug) {
      setSelectedApiSlug(newApiSlug);
    }
    handleClose();
  };

  const handleCopyApi = useCallback(
    (sourceApi) => {
      const newApiSlug = copyApi(sourceApi);
      setDetailDirty(false);
      if (sourceApi?.isDisabled) {
        setListFilter("all");
      }
      setDetailKey((key) => key + 1);
      if (newApiSlug) {
        setSelectedApiSlug(newApiSlug);
      }
    },
    [copyApi]
  );

  const prepareListMutation = useCallback(async () => {
    if (!(await confirmDiscardDetailChanges())) return false;

    setDetailDirty(false);
    setDetailKey((key) => key + 1);
    return true;
  }, [confirmDiscardDetailChanges]);

  const handleSelectApi = useCallback(
    async (apiSlug) => {
      if (apiSlug === selectedApiSlug) return;

      if (!(await confirmDiscardDetailChanges())) return;

      setDetailDirty(false);
      setSelectedApiSlug(apiSlug);
    },
    [confirmDiscardDetailChanges, selectedApiSlug]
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
      apiSlugList.length > 0 && prev.length === apiSlugList.length
        ? []
        : apiSlugList
    );
  }, [apiSlugList]);

  const handleToggleBulkMode = useCallback(() => {
    setBulkMode((prev) => {
      if (prev) {
        setCheckedApiSlugs([]);
      }

      return !prev;
    });
  }, []);

  const handlePinCheckedApis = useCallback(async () => {
    if (!(await prepareListMutation())) return;
    try {
      await pinApis(checkedApiSlugs);
    } catch (err) {
      kissLog("pin apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, i18n, pinApis, prepareListMutation]);

  const handleEnableCheckedApis = useCallback(async () => {
    if (!(await prepareListMutation())) return;
    try {
      await enableApis(checkedApiSlugs);
    } catch (err) {
      kissLog("enable apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, enableApis, i18n, prepareListMutation]);

  const handleDisableCheckedApis = useCallback(async () => {
    if (!(await prepareListMutation())) return;
    try {
      await disableApis(checkedApiSlugs);
    } catch (err) {
      kissLog("disable apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [alert, checkedApiSlugs, disableApis, i18n, prepareListMutation]);

  const handleAlphaSortApis = useCallback(
    async (direction) => {
      if (direction === apiSortMode) {
        setSortAnchorEl(null);
        return;
      }
      setSortAnchorEl(null);
      if (!(await prepareListMutation())) return;
      try {
        await alphaSortApis(direction);
      } catch (err) {
        kissLog("sort apis", err);
        alert.error(i18n("error_got_some_wrong"));
      }
    },
    [alert, alphaSortApis, apiSortMode, i18n, prepareListMutation]
  );

  const handleDeleteCheckedApis = useCallback(async () => {
    const isConfirmed = await confirm({
      message: i18n(
        "delete_selected_apis_confirm",
        "Delete {count} selected interfaces?"
      ).replace("{count}", checkedApiCount),
      confirmText: i18n("delete"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (!isConfirmed) return;
    if (
      checkedApiSlugs.includes(selectedApiSlug) &&
      !(await prepareListMutation())
    ) {
      return;
    }

    try {
      await deleteApis(checkedApiSlugs);
      setCheckedApiSlugs([]);
    } catch (err) {
      kissLog("delete apis", err);
      alert.error(i18n("error_got_some_wrong"));
    }
  }, [
    alert,
    checkedApiCount,
    checkedApiSlugs,
    confirm,
    deleteApis,
    i18n,
    prepareListMutation,
    selectedApiSlug,
  ]);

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
    async (event, apiSlug) => {
      event.preventDefault();
      const activeSlug =
        draggingApiSlug || event.dataTransfer.getData("text/plain");

      if (activeSlug && activeSlug !== apiSlug) {
        if (!(await prepareListMutation())) {
          setDraggingApiSlug("");
          setDragOverApiSlug("");
          return;
        }
        reorderApis(activeSlug, apiSlug);
      }

      setDraggingApiSlug("");
      setDragOverApiSlug("");
    },
    [draggingApiSlug, prepareListMutation, reorderApis]
  );

  const handleDragEnd = useCallback(() => {
    setDraggingApiSlug("");
    setDragOverApiSlug("");
  }, []);

  const handleFilterChange = useCallback(
    async (nextFilter) => {
      if (nextFilter === listFilter) return;
      const nextItems =
        nextFilter === "enabled"
          ? apiItems.filter(({ api }) => !api.isDisabled)
          : apiItems;
      const selectedStillVisible = nextItems.some(
        ({ api }) => api.apiSlug === selectedApiSlug
      );
      if (!selectedStillVisible && nextItems.length > 0) {
        if (!(await confirmDiscardDetailChanges())) return;
        setDetailDirty(false);
        setSelectedApiSlug(nextItems[0].api.apiSlug);
      }
      setListFilter(nextFilter);
    },
    [apiItems, confirmDiscardDetailChanges, listFilter, selectedApiSlug]
  );

  const handleMoveApi = useCallback(
    async (apiSlug, direction) => {
      const currentIndex = visibleApiItems.findIndex(
        ({ api }) => api.apiSlug === apiSlug
      );
      const targetItem = visibleApiItems[currentIndex + direction];
      if (currentIndex < 0 || !targetItem) return;
      if (!(await prepareListMutation())) return;
      reorderApis(apiSlug, targetItem.api.apiSlug);
    },
    [prepareListMutation, reorderApis, visibleApiItems]
  );

  return (
    <Box>
      <SettingsDisclosure label={i18n("usage_guide")} defaultOpen={false}>
        <ul>
          <li>{i18n("about_api")}</li>
          <li>{i18n("about_api_2")}</li>
          <li>{i18n("about_api_3")}</li>
          <li>
            {i18n("about_api_4")}{" "}
            <Link
              href={URL_CUSTOM_API_EXAMPLE}
              target="_blank"
              rel="noopener noreferrer"
            >
              {i18n("goto_custom_api_example")}
            </Link>
          </li>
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
          {bulkMode || hasCheckedApis ? (
            <Box className="kt-bulk-bar">
              <Box className="kt-toolbar-row__group">
                <Button
                  size="small"
                  variant="text"
                  disabled={visibleApiItems.length === 0}
                  onClick={handleToggleAllApis}
                >
                  {allApisChecked ? i18n("deselect_all") : i18n("select_all")}
                </Button>
                <span className="kt-bulk-bar__count">
                  {checkedApiCount} / {visibleApiItems.length}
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
                  {i18n("delete")}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleToggleBulkMode}
                >
                  {i18n("close")}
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
                  {i18n("add")}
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
            {filteredApiTypes.map((apiOption) => (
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
                {API_SPE_TYPES.sponsors.has(apiOption.type) && (
                  <Box
                    component="span"
                    sx={{
                      color: "text.secondary",
                      fontSize: "var(--kt-text-sm)",
                    }}
                  >
                    {i18n("api_sponsor")}
                  </Box>
                )}
              </MenuItem>
            ))}
          </Menu>
        </Box>

        <Box className="kt-api-master-detail kt-master-detail">
          <Box className="kt-master-rail">
            <Box className="kt-master-rail__header">
              <SettingsSegmented
                value={listFilter}
                label={i18n("translate_service")}
                onChange={(value) => void handleFilterChange(value)}
                items={[
                  { value: "all", label: i18n("api_filter_all") },
                  { value: "enabled", label: i18n("api_filter_enabled") },
                ]}
              />
            </Box>
            {visibleApiItems.length > 0 ? (
              <List
                disablePadding
                className="kt-master-rail__list kt-api-list"
                aria-label={i18n("apis_setting")}
              >
                {visibleApiItems.map(({ api }) => (
                  <ApiListItem
                    key={api.apiSlug}
                    api={api}
                    selected={api.apiSlug === selectedApiSlug}
                    bulkMode={bulkMode}
                    hasCheckedApis={hasCheckedApis}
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
              </List>
            ) : (
              <div className="kt-master-rail__empty">
                {i18n("overview_no_service_short")}
              </div>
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
                key={detailKey}
                apiSlug={selectedApiItem.api.apiSlug}
                deleteApi={deleteApi}
                copyApi={handleCopyApi}
                onDirtyChange={setDetailDirty}
              />
            </Box>
          )}
        </Box>
      </Stack>
    </Box>
  );
}
