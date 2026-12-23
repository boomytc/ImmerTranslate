import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Button from "@mui/material/Button";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import TextField from "@mui/material/TextField";
import LoadingButton from "@mui/lab/LoadingButton";
import { css } from "@emotion/css";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import Logo from "../../components/Logo";
import CopyBtn from "../Selection/CopyBtn";
import { OPTIONS_STYLES } from "./styles";
import { useI18n } from "../../hooks/I18n";
import { useSetting } from "../../hooks/Setting";
import { useRules } from "../../hooks/Rules";
import { useAllTextStyles } from "../../hooks/CustomStyles";
import { useOverviewShortcuts } from "../../hooks/Commands";
import {
  DEFAULT_API_LIST,
  GLOBAL_KEY,
  OPT_TRANS_DEEPSEEK,
  OPT_TRANS_GEMINI,
  OPT_TRANS_OPENAI,
} from "../../config";
import {
  OPT_STYLE_LEFT_BORDER,
  OPT_STYLE_NONE,
  OPT_STYLE_SOFT,
} from "../../config/styles";
import { testApiConnection } from "../../libs/testConnection";
import { configuredByokApis } from "../../libs/apiKey";
import { kissLog } from "../../libs/log";
import { openExtensionsShortcutsPage } from "./Setting";
import {
  SettingsCard,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  ShortcutKeys,
} from "./SettingsCard";

const TOTAL_STEPS = 3;

const RECOMMENDED_SLUGS = [
  OPT_STYLE_NONE,
  OPT_STYLE_SOFT,
  OPT_STYLE_LEFT_BORDER,
];

const QUICK_PROVIDERS = [
  OPT_TRANS_OPENAI,
  OPT_TRANS_DEEPSEEK,
  OPT_TRANS_GEMINI,
];

const SAMPLE_WORD = "serendipity";

function parseStepParam(rawValue) {
  const parsed = Number.parseInt(rawValue, 10);
  if (parsed >= 1 && parsed <= TOTAL_STEPS) return parsed;
  return 1;
}

/**
 * 首次安装与概览重放共用的 3 步真实交互引导页。
 */
export default function Welcome() {
  const i18n = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { setting, updateSetting } = useSetting();
  const rules = useRules();
  const { allTextStyles = [] } = useAllTextStyles();

  const step = parseStepParam(searchParams.get("step"));
  const [lookupOpen, setLookupOpen] = useState(true);
  const [lookupMode, setLookupMode] = useState("word");
  const [providerType, setProviderType] = useState(OPT_TRANS_OPENAI);
  const [apiKey, setApiKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState(null);
  const shortcutMap = useOverviewShortcuts(setting);
  const testRequestRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      testRequestRef.current += 1;
    };
  }, []);

  const goToStep = (nextStep) => {
    testRequestRef.current += 1;
    setTesting(false);
    const clamped = Math.min(TOTAL_STEPS, Math.max(1, nextStep));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("step", String(clamped));
    setSearchParams(nextParams);
  };

  const globalRule = useMemo(
    () => (rules.list || []).find((item) => item.pattern === GLOBAL_KEY),
    [rules.list]
  );
  const currentStyleSlug = globalRule?.textStyle || OPT_STYLE_NONE;
  const recommendedStyles = useMemo(
    () =>
      RECOMMENDED_SLUGS.map((slug) =>
        allTextStyles.find((item) => item.styleSlug === slug)
      )
        .filter(Boolean)
        .map((item) => ({
          ...item,
          sampleClass: item.styleCode
            ? css`
                ${item.styleCode}
              `
            : "",
        })),
    [allTextStyles]
  );
  const selectedStyleItem = recommendedStyles.find(
    (item) => item.styleSlug === currentStyleSlug
  );
  const previewClass = selectedStyleItem?.sampleClass || undefined;

  const usableApis = useMemo(
    () => configuredByokApis(setting?.transApis || []),
    [setting?.transApis]
  );

  const providerOptions = useMemo(
    () =>
      QUICK_PROVIDERS.map((type) => ({
        value: type,
        label: type,
        icon: <ApiProviderIcon apiType={type} size={18} imageSize={14} />,
      })),
    []
  );

  const handleSelectStyle = async (slug) => {
    try {
      await rules.put(GLOBAL_KEY, { textStyle: slug });
    } catch (err) {
      kissLog("welcome set textStyle", err);
    }
  };

  const handleTestAndEnable = async () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) return;
    const requestId = ++testRequestRef.current;
    const defaultOpt =
      DEFAULT_API_LIST.find((item) => item.apiType === providerType) || {};
    const existing = (setting?.transApis || []).find(
      (item) => item.apiType === providerType
    );
    const modelListUrl = (existing?.url || defaultOpt.url || "").trim();
    setTesting(true);
    setTestFeedback(null);
    try {
      const result = await testApiConnection({
        apiType: providerType,
        apiSlug: existing?.apiSlug || providerType,
        modelListUrl,
        key: trimmedKey,
      });
      if (!mountedRef.current || testRequestRef.current !== requestId) {
        return;
      }
      if (result?.ok) {
        const fallbackSlug = existing?.apiSlug || `${providerType}_welcome`;
        let resolvedSlug = fallbackSlug;
        await updateSetting((prev) => {
          const list = Array.isArray(prev?.transApis)
            ? [...prev.transApis]
            : [];
          const idx = list.findIndex((item) => item.apiType === providerType);
          if (idx >= 0) {
            resolvedSlug = list[idx].apiSlug;
            const nextSortOrder =
              list[idx].isDisabled || (list[idx].sortOrder ?? 0) >= 999
                ? 0
                : (list[idx].sortOrder ?? 0);
            list[idx] = {
              ...list[idx],
              key: trimmedKey,
              isDisabled: false,
              sortOrder: nextSortOrder,
            };
          } else {
            resolvedSlug = fallbackSlug;
            list.push({
              ...defaultOpt,
              apiSlug: resolvedSlug,
              apiName: providerType,
              apiType: providerType,
              key: trimmedKey,
              isDisabled: false,
              sortOrder: -1,
            });
          }
          return { ...prev, transApis: list };
        });
        if (!mountedRef.current || testRequestRef.current !== requestId) {
          return;
        }
        await rules.put(GLOBAL_KEY, { apiSlug: resolvedSlug });
        if (!mountedRef.current || testRequestRef.current !== requestId) {
          return;
        }
        setTestFeedback({
          ok: true,
          text: i18n(
            result.models?.length
              ? "test_connection_ok"
              : "test_connection_ok_empty"
          ),
        });
      } else {
        setTestFeedback({
          ok: false,
          text: i18n(result?.message || "test_failed"),
        });
      }
    } catch (err) {
      kissLog("welcome test api", err);
      if (mountedRef.current && testRequestRef.current === requestId) {
        setTestFeedback({ ok: false, text: i18n("test_failed") });
      }
    } finally {
      if (mountedRef.current && testRequestRef.current === requestId) {
        setTesting(false);
      }
    }
  };

  return (
    <div className="kt-welcome-shell">
      <style>{OPTIONS_STYLES}</style>
      <div className="kt-welcome-inner">
        <div className="kt-welcome-topbar">
          <div className="kt-welcome-brand">
            <Logo size={26} />
            <span>{i18n("app_name")}</span>
          </div>
          <nav
            className="kt-welcome-steps"
            aria-label={`${step} / ${TOTAL_STEPS}`}
          >
            {[1, 2, 3].map((stepNum) => (
              <button
                key={stepNum}
                type="button"
                aria-label={`${stepNum} / ${TOTAL_STEPS}`}
                aria-current={stepNum === step ? "step" : undefined}
                className={`kt-welcome-step-dot ${
                  stepNum === step
                    ? "kt-welcome-step-dot--active"
                    : stepNum < step
                      ? "kt-welcome-step-dot--done"
                      : ""
                }`.trim()}
                onClick={() => goToStep(stepNum)}
              />
            ))}
          </nav>
          <Button size="small" variant="text" onClick={() => navigate("/")}>
            {i18n("welcome_skip")}
          </Button>
        </div>

        <main className="kt-welcome-main">
          {step === 1 && (
            <>
              <header className="kt-welcome-header">
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_1_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_1_desc")}</p>
              </header>

              <div className="kt-welcome-surface">
                <p className="kt-style-stage__source">
                  {i18n("style_stage_source")}
                </p>
                <p className="kt-style-stage__translation">
                  <span className={previewClass}>
                    {i18n("style_stage_translation")}
                  </span>
                </p>
              </div>

              <div className="kt-welcome-style-grid">
                {recommendedStyles.map((item) => {
                  const selected = item.styleSlug === currentStyleSlug;
                  return (
                    <button
                      key={item.styleSlug}
                      type="button"
                      className="kt-welcome-style-btn"
                      aria-pressed={selected}
                      onClick={() => void handleSelectStyle(item.styleSlug)}
                    >
                      <span className="kt-welcome-style-btn__head">
                        <span className="kt-welcome-style-btn__name">
                          {item.styleName}
                        </span>
                        <CheckRoundedIcon
                          className="kt-welcome-style-btn__check"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="kt-welcome-style-btn__sample">
                        <span className={item.sampleClass}>
                          {i18n("style_preview_translation")}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <header className="kt-welcome-header">
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_2_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_2_desc")}</p>
              </header>

              <div className="kt-welcome-surface">
                <p className="kt-style-stage__source">
                  Finding a great paper by pure{" "}
                  <button
                    type="button"
                    className="kt-welcome-word-trigger"
                    aria-expanded={lookupOpen}
                    onClick={() => setLookupOpen((prev) => !prev)}
                  >
                    {SAMPLE_WORD}
                  </button>{" "}
                  often sparks the most unexpected breakthroughs in research.
                </p>
              </div>

              {lookupOpen && (
                <section
                  className="kt-welcome-lookup"
                  aria-label={i18n("options_selection_panel")}
                >
                  <div className="kt-welcome-lookup__head">
                    <div className="kt-welcome-lookup__word-wrap">
                      <strong className="kt-welcome-lookup__word">
                        {SAMPLE_WORD}
                      </strong>
                      <span className="kt-welcome-lookup__phonetic">
                        /ˌser.ənˈdɪp.ə.ti/
                      </span>
                    </div>
                    <div className="kt-welcome-lookup__actions">
                      <SettingsSegmented
                        className="kt-welcome-lookup__mode"
                        value={lookupMode}
                        label={i18n("options_selection_panel")}
                        onChange={setLookupMode}
                        items={[
                          { value: "word", label: i18n("dictionary") },
                          { value: "sentence", label: i18n("translate") },
                        ]}
                      />
                      <CopyBtn
                        text={SAMPLE_WORD}
                        title={i18n("copy")}
                        copiedLabel={i18n("copy_success")}
                      />
                    </div>
                  </div>
                  {lookupMode === "word" ? (
                    <p className="kt-welcome-lookup__body">
                      <em className="kt-welcome-pos">n.</em>
                      {i18n("welcome_word_definition")}
                    </p>
                  ) : (
                    <p className="kt-welcome-lookup__body">
                      {i18n("welcome_sentence_translation")}
                    </p>
                  )}
                </section>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <header className="kt-welcome-header">
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_3_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_3_desc")}</p>
              </header>

              {usableApis.length === 0 && (
                <section
                  className="kt-overview-strip kt-overview-strip--warn"
                  style={{ margin: 0 }}
                  role="status"
                >
                  <div className="kt-overview-strip__status">
                    <span className="kt-overview-strip__title">
                      {i18n("overview_setup_needed")}
                    </span>
                    <span className="kt-overview-strip__meta">
                      {i18n("fab_no_keyed_provider")}
                    </span>
                  </div>
                </section>
              )}

              <section className="kt-welcome-panel">
                <h2 className="kt-welcome-section__title">
                  {i18n("welcome_byok_title")}
                </h2>
                <div className="kt-welcome-api-form">
                  <SettingsSelect
                    className="kt-welcome-api-select"
                    value={providerType}
                    label={i18n("welcome_byok_provider")}
                    options={providerOptions}
                    searchable={false}
                    onChange={(nextType) => {
                      testRequestRef.current += 1;
                      setTesting(false);
                      setProviderType(nextType);
                      setTestFeedback(null);
                    }}
                  />
                  <TextField
                    size="small"
                    hiddenLabel
                    type="password"
                    placeholder={i18n("api_key")}
                    inputProps={{ "aria-label": i18n("api_key") }}
                    value={apiKey}
                    onChange={(event) => {
                      testRequestRef.current += 1;
                      setTesting(false);
                      setApiKey(event.target.value);
                      if (testFeedback) setTestFeedback(null);
                    }}
                    className="kt-welcome-api-input"
                  />
                  <LoadingButton
                    size="small"
                    variant="outlined"
                    loading={testing}
                    disabled={!apiKey.trim() || testing}
                    onClick={handleTestAndEnable}
                    className="kt-welcome-api-submit"
                  >
                    {i18n("welcome_byok_test_save")}
                  </LoadingButton>
                </div>
                {testFeedback && (
                  <div
                    className={`kt-welcome-diagnostic ${
                      testFeedback.ok
                        ? "kt-welcome-diagnostic--ok"
                        : "kt-welcome-diagnostic--fail"
                    }`}
                    role="status"
                  >
                    {testFeedback.text}
                  </div>
                )}
              </section>

              <section className="kt-welcome-section">
                <h2 className="kt-welcome-section__title">
                  {i18n("options_shortcuts")}
                </h2>
                <SettingsCard>
                  {[
                    {
                      key: "page",
                      label: i18n("toggle_translate_shortcut"),
                      keys: shortcutMap.page,
                    },
                    {
                      key: "selection",
                      label: i18n("trigger_tranbox_shortcut"),
                      keys: shortcutMap.selection,
                    },
                  ].map((item) => {
                    const editLabel = `${i18n("edit")} ${item.label}`;
                    return (
                      <SettingsRow
                        key={item.key}
                        label={item.label}
                        onClick={openExtensionsShortcutsPage}
                        actionLabel={editLabel}
                      >
                        <ShortcutKeys keys={item.keys} />
                        <ChevronRightRoundedIcon
                          className="kt-settings-row__chevron"
                          aria-hidden="true"
                        />
                      </SettingsRow>
                    );
                  })}
                </SettingsCard>
              </section>
            </>
          )}

          <footer className="kt-welcome-footer">
            {step > 1 ? (
              <Button
                size="small"
                variant="text"
                onClick={() => goToStep(step - 1)}
              >
                {i18n("welcome_back")}
              </Button>
            ) : (
              <span />
            )}
            {step < TOTAL_STEPS ? (
              <Button
                size="small"
                variant="contained"
                onClick={() => goToStep(step + 1)}
              >
                {i18n("welcome_next")}
              </Button>
            ) : (
              <Button
                size="small"
                variant="contained"
                onClick={() => navigate("/")}
              >
                {i18n("welcome_finish")}
              </Button>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}
