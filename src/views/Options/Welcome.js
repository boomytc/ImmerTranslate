import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import EditIcon from "@mui/icons-material/Edit";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import LoadingButton from "@mui/lab/LoadingButton";
import { css } from "@emotion/css";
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
  ShortcutKeys,
} from "./SettingsCard";

const RECOMMENDED_SLUGS = [
  OPT_STYLE_NONE,
  OPT_STYLE_SOFT,
  OPT_STYLE_LEFT_BORDER,
];

const QUICK_BYOK_PROVIDERS = [
  OPT_TRANS_OPENAI,
  OPT_TRANS_DEEPSEEK,
  OPT_TRANS_GEMINI,
];

const SAMPLE_WORD = "serendipity";

/**
 * 首次安装与概览重放共用的 3 步真实交互引导页。
 */
export default function Welcome() {
  const i18n = useI18n();
  const navigate = useNavigate();
  const { setting, updateSetting } = useSetting();
  const rules = useRules();
  const { allTextStyles = [] } = useAllTextStyles();

  const [step, setStep] = useState(0);
  const [sweepKey, setSweepKey] = useState(0);
  const [lookupOpen, setLookupOpen] = useState(true);
  const [lookupMode, setLookupMode] = useState("word");
  const [providerType, setProviderType] = useState(OPT_TRANS_OPENAI);
  const [apiKey, setApiKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState(null);
  const shortcutMap = useOverviewShortcuts(setting);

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

  const handleSelectStyle = async (slug) => {
    setSweepKey((prev) => prev + 1);
    try {
      await rules.put(GLOBAL_KEY, { textStyle: slug });
    } catch (err) {
      kissLog("welcome set textStyle", err);
    }
  };

  const handleTestAndEnable = async () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) return;
    const defaultOpt =
      DEFAULT_API_LIST.find((item) => item.apiType === providerType) || {};
    const existing = (setting?.transApis || []).find(
      (item) => item.apiType === providerType
    );
    const modelListUrl = (existing?.url || defaultOpt.url || "").trim();
    const startMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    setTesting(true);
    setTestFeedback(null);
    try {
      const result = await testApiConnection({
        apiType: providerType,
        apiSlug: existing?.apiSlug || providerType,
        modelListUrl,
        key: trimmedKey,
      });
      const latencyMs = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          startMs
      );
      if (result?.ok) {
        const targetSlug = existing?.apiSlug || `${providerType}_welcome`;
        await updateSetting((prev) => {
          const list = Array.isArray(prev?.transApis)
            ? [...prev.transApis]
            : [];
          const idx = list.findIndex((item) => item.apiType === providerType);
          if (idx >= 0) {
            list[idx] = { ...list[idx], key: trimmedKey, isDisabled: false };
          } else {
            list.push({
              ...defaultOpt,
              apiSlug: targetSlug,
              apiName: providerType,
              apiType: providerType,
              key: trimmedKey,
              isDisabled: false,
              sortOrder: -1,
            });
          }
          return { ...prev, transApis: list };
        });
        await rules.put(GLOBAL_KEY, { apiSlug: targetSlug });
        setTestFeedback({
          ok: true,
          text: `${i18n(result.models?.length ? "test_connection_ok" : "test_connection_ok_empty")} · ${latencyMs} ms`,
        });
      } else {
        setTestFeedback({
          ok: false,
          text: i18n(result?.message || "test_failed"),
        });
      }
    } catch (err) {
      kissLog("welcome test api", err);
      setTestFeedback({ ok: false, text: i18n("test_failed") });
    } finally {
      setTesting(false);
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
          <div className="kt-welcome-steps" aria-label={`${step + 1} / 3`}>
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={`kt-welcome-step-dot ${
                  index === step
                    ? "kt-welcome-step-dot--active"
                    : index < step
                      ? "kt-welcome-step-dot--done"
                      : ""
                }`.trim()}
              />
            ))}
          </div>
          <Button size="small" variant="text" onClick={() => navigate("/")}>
            {i18n("welcome_skip")}
          </Button>
        </div>

        <main className="kt-welcome-card">
          {step === 0 && (
            <>
              <div>
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_1_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_1_desc")}</p>
              </div>
              <Box className="kt-preview-stage">
                <div className="kt-style-stage__canvas">
                  <p className="kt-style-stage__source">
                    {i18n("style_stage_source")}
                  </p>
                  <p className="kt-style-stage__translation">
                    <span
                      key={sweepKey}
                      className={`${previewClass || ""} ${
                        sweepKey > 0 ? "kt-glyph-sweep" : ""
                      }`.trim()}
                    >
                      {i18n("style_stage_translation")}
                    </span>
                  </p>
                </div>
              </Box>
              <div className="kt-welcome-style-grid">
                {recommendedStyles.map((item) => (
                  <button
                    key={item.styleSlug}
                    type="button"
                    className="kt-welcome-style-btn"
                    aria-pressed={item.styleSlug === currentStyleSlug}
                    onClick={() => void handleSelectStyle(item.styleSlug)}
                  >
                    <span className="kt-welcome-style-btn__name">
                      {item.styleName}
                    </span>
                    <span className="kt-welcome-style-btn__sample">
                      <span className={item.sampleClass}>
                        {i18n("style_preview_translation")}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_2_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_2_desc")}</p>
              </div>
              <Box className="kt-preview-stage">
                <div className="kt-style-stage__canvas">
                  <p className="kt-style-stage__source">
                    Finding a great paper by pure{" "}
                    <button
                      type="button"
                      className="kt-welcome-word-trigger"
                      onClick={() => setLookupOpen((prev) => !prev)}
                    >
                      {SAMPLE_WORD}
                    </button>{" "}
                    often sparks the most unexpected breakthroughs in research.
                  </p>
                </div>
              </Box>
              {lookupOpen && (
                <div className="kt-welcome-dict-card">
                  <Stack
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    gap={1}
                  >
                    <Stack direction="row" alignItems="baseline" gap={1.25}>
                      <strong style={{ fontSize: "1rem" }}>
                        {SAMPLE_WORD}
                      </strong>
                      <span
                        style={{
                          fontSize: "0.8125rem",
                          color: "var(--kt-onv)",
                        }}
                      >
                        /ˌser.ənˈdɪp.ə.ti/
                      </span>
                    </Stack>
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <SettingsSegmented
                        value={lookupMode}
                        label={i18n("welcome_step_2_title")}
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
                    </Stack>
                  </Stack>
                  {lookupMode === "word" ? (
                    <div style={{ fontSize: "0.9rem", lineHeight: 1.55 }}>
                      <span
                        style={{
                          display: "inline-block",
                          marginRight: 8,
                          padding: "1px 6px",
                          borderRadius: 6,
                          background: "var(--kt-sf2)",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        n.
                      </span>
                      {i18n("welcome_word_definition")}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.9rem", lineHeight: 1.55 }}>
                      {i18n("welcome_sentence_translation")}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="kt-welcome-title">
                  {i18n("welcome_step_3_title")}
                </h1>
                <p className="kt-welcome-desc">{i18n("welcome_step_3_desc")}</p>
              </div>
              <section className="kt-overview-strip" style={{ margin: 0 }}>
                <div className="kt-overview-strip__status">
                  <span className="kt-overview-strip__dot" aria-hidden="true" />
                  <span className="kt-overview-strip__title">
                    {i18n("welcome_free_ready")}
                  </span>
                  <span className="kt-overview-strip__meta">
                    {i18n("overview_ready_count").replace(
                      "{count}",
                      String(usableApis.length)
                    )}
                  </span>
                </div>
              </section>
              <Stack spacing={1.5}>
                <strong style={{ fontSize: "0.9rem" }}>
                  {i18n("welcome_byok_title")}
                </strong>
                <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap">
                  <TextField
                    select
                    size="small"
                    label={i18n("welcome_byok_provider")}
                    value={providerType}
                    onChange={(event) => {
                      setProviderType(event.target.value);
                      setTestFeedback(null);
                    }}
                    sx={{ minWidth: 160 }}
                  >
                    {QUICK_BYOK_PROVIDERS.map((type) => (
                      <MenuItem key={type} value={type}>
                        {type}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    size="small"
                    type="password"
                    label={i18n("api_key")}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    sx={{ flex: 1, minWidth: 200 }}
                  />
                  <LoadingButton
                    size="small"
                    variant="outlined"
                    loading={testing}
                    disabled={!apiKey.trim() || testing}
                    onClick={handleTestAndEnable}
                    sx={{ minHeight: 40, px: 2 }}
                  >
                    {i18n("welcome_byok_test_save")}
                  </LoadingButton>
                </Stack>
                {testFeedback && (
                  <Box
                    className={`kt-api-diagnostic ${
                      testFeedback.ok
                        ? "kt-api-diagnostic--ok"
                        : "kt-api-diagnostic--fail"
                    }`}
                    role="status"
                  >
                    <span className="kt-api-diagnostic__status">
                      {testFeedback.text}
                    </span>
                  </Box>
                )}
              </Stack>
              <Stack spacing={1}>
                <strong style={{ fontSize: "0.9rem" }}>
                  {i18n("options_shortcuts")}
                </strong>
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
                      <SettingsRow key={item.key} label={item.label}>
                        <ShortcutKeys keys={item.keys} />
                        <IconButton
                          size="small"
                          onClick={openExtensionsShortcutsPage}
                          aria-label={editLabel}
                          title={editLabel}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </SettingsRow>
                    );
                  })}
                </SettingsCard>
              </Stack>
            </>
          )}

          <div className="kt-welcome-footer">
            {step > 0 ? (
              <Button
                size="small"
                variant="text"
                onClick={() => setStep((prev) => Math.max(0, prev - 1))}
              >
                {i18n("welcome_back")}
              </Button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              <Button
                size="small"
                variant="contained"
                onClick={() => setStep((prev) => Math.min(2, prev + 1))}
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
          </div>
        </main>
      </div>
    </div>
  );
}
