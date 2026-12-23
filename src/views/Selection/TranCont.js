import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiTranslate } from "../../apis";
import ApiProviderIcon from "../../components/ApiProviderIcon";
import {
  API_SPE_TYPES,
  OPT_TRANS_BUILTINAI,
  OPT_TRANS_GOOGLE,
  getApiDisplayName,
} from "../../config";
import { useI18n } from "../../hooks/I18n";
import { parseMathInText } from "../../libs/mathParse";
import { kissLog } from "../../libs/log";
import { selectionTranslateFailureKey } from "../../libs/pageTranslateError";
import { canSpeak } from "../../libs/speech";
import CopyBtn, { VISUALLY_HIDDEN_STYLE } from "./CopyBtn";
import { BrowserTtsBtn } from "./AudioBtn";
import PanelShimmer from "./PanelShimmer";

/**
 * Determine whether selection translation results can render incrementally.
 *
 * @param {Object} apiSetting Translation API settings.
 * @returns {boolean} Whether this API should display streaming chunks immediately.
 */
const canRenderStream = (apiSetting) =>
  Boolean(
    apiSetting?.useStream &&
      API_SPE_TYPES.stream.has(apiSetting.apiType) &&
      (apiSetting.streamRenderMode || "disabled") !== "disabled"
  );

/**
 * Normalize the text payload from a streaming callback.
 *
 * @param {string|string[]} text Partial or final text from a streaming callback.
 * @returns {string} Translation text ready for display.
 */
const normalizeChunkText = (text) => {
  if (Array.isArray(text)) {
    return text[0] || "";
  }

  return text || "";
};

/**
 * Convert an API response to plain text for display and copying.
 *
 * @param {string} text Text returned by the translation API.
 * @param {string} apiType Translation API type.
 * @param {string} sourceText Original text to translate.
 * @param {boolean} parseLatex Whether to render inline LaTeX as Unicode.
 * @returns {string} Translation text ready for the text UI.
 */
const normalizeTranslationText = (text, apiType, sourceText, parseLatex) => {
  const normalizedText = normalizeChunkText(text);
  // Convert inline LaTeX before unescaping newlines so commands such as
  // `\right` are not split by the escaped carriage-return replacement.
  const mathText = parseLatex
    ? parseMathInText(normalizedText)
    : normalizedText;

  if (apiType === OPT_TRANS_GOOGLE) {
    return mathText.replace(/[\t ]*(\r\n|\r|\n)[\t ]*/g, "\n");
  }

  if (API_SPE_TYPES.ai.has(apiType) && /\r\n|\r|\n/.test(sourceText)) {
    return mathText.replace(/\\r\\n|\\n|\\r/g, "\n");
  }

  return mathText;
};

/**
 * BuiltinAI does not preserve input line breaks reliably. Translate each
 * non-empty text fragment separately, then rejoin the original separators.
 *
 * @param {string} text Original text to translate.
 * @param {string} fromLang Requested source language.
 * @param {string} detectedLang Source language detected from the complete input.
 * @param {Function} translate Translation function for one text fragment.
 * @returns {Promise<{trText: string, isSame: boolean}>} Rejoined translated text.
 */
const translateBuiltinText = async (
  text,
  fromLang,
  detectedLang,
  translate
) => {
  const parts = text.split(/(\r\n|\r|\n)/);
  const translatableIndexes = parts.reduce((indexes, part, index) => {
    if (index % 2 === 0 && part.trim()) indexes.push(index);
    return indexes;
  }, []);
  if (translatableIndexes.length === 0) {
    return { trText: text, isSame: false };
  }

  const results = [];
  const translatedParts = [...parts];
  let requestFromLang =
    fromLang === "auto" && detectedLang ? detectedLang : fromLang;
  let remainingIndexes = translatableIndexes;

  // If full-input detection has no result, use auto/fallback only for the first fragment.
  // Reuse its source language to avoid concurrent remote detection for later fragments.
  if (requestFromLang === "auto") {
    const [firstIndex, ...restIndexes] = translatableIndexes;
    const firstResult = await translate(parts[firstIndex], "auto");
    results.push(firstResult);
    translatedParts[firstIndex] = firstResult.trText;
    remainingIndexes = restIndexes;
    requestFromLang = firstResult.srCode || firstResult.srLang;
    if (remainingIndexes.length > 0 && !requestFromLang) {
      throw new Error(
        "BuiltinAI could not resolve the source language for multiline translation"
      );
    }
  }

  await Promise.all(
    remainingIndexes.map(async (index) => {
      const result = await translate(parts[index], requestFromLang);
      results.push(result);
      translatedParts[index] = result.trText;
    })
  );

  return {
    trText: translatedParts.join(""),
    isSame: results.length > 0 && results.every((result) => result.isSame),
  };
};

/**
 * Request and display a selection translation from one provider.
 *
 * @param {Object} props Component props.
 * @param {string} props.text Original text to translate.
 * @param {string} props.fromLang Source language code.
 * @param {string} props.toLang Target language code.
 * @param {string} props.apiSlug Selected translation API identifier.
 * @param {Array<Object>} props.transApis Available translation API settings.
 * @param {boolean} [props.simpleStyle=false] Whether to use the simple text layout.
 * @param {number} [props.requestRevision=0] Explicit submission revision for retrying unchanged input.
 * @param {Function} [props.onActionPointerDown] Host focus policy for result actions.
 * @returns {JSX.Element|null} Result view for one translation provider.
 */
export default function TranCont({
  text,
  fromLang,
  toLang,
  apiSlug,
  transApis,
  translateVariants = true,
  parseLatex = false,
  detectedLang = "",
  sourceDetectionPending = false,
  simpleStyle = false,
  showServiceLabel = false,
  requestRevision = 0,
  onActionPointerDown,
}) {
  const i18n = useI18n();
  const [trText, setTrText] = useState("");
  const [isSameResult, setIsSameResult] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState(null);
  const [attemptRevision, setAttemptRevision] = useState(requestRevision);
  const requestPendingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    requestPendingRef.current = false;
    setLoading(false);
  };

  // Resolve the translation API settings for this instance's slug.
  const apiSetting = useMemo(
    () => transApis.find((api) => api.apiSlug === apiSlug),
    [transApis, apiSlug]
  );
  const coordinatesBuiltinSource =
    apiSetting?.apiType === OPT_TRANS_BUILTINAI && fromLang === "auto";
  const builtinDetectedLang = coordinatesBuiltinSource ? detectedLang : "";
  const waitForBuiltinDetection =
    coordinatesBuiltinSource && sourceDetectionPending;
  const errorText = failure
    ? i18n(selectionTranslateFailureKey(failure, apiSetting))
    : "";

  useEffect(() => {
    requestPendingRef.current = false;
    if (!text?.trim() || !apiSetting) {
      setTrText("");
      setIsSameResult(false);
      setLoading(false);
      setFailure(null);
      return;
    }

    if (waitForBuiltinDetection) {
      requestPendingRef.current = true;
      setTrText("");
      setIsSameResult(false);
      setLoading(true);
      setFailure(null);
      return;
    }

    let active = true;
    requestPendingRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const enableStreamRender = canRenderStream(apiSetting);

    /**
     * Synchronize streaming text from the translation queue with the output field.
     *
     * @param {Object} chunk Streaming translation chunk.
     * @param {string|string[]} chunk.text Translation text parsed from this chunk.
     */
    const handleStreamChunk = enableStreamRender
      ? ({ text: chunkText }) => {
          // Ignore late chunks from replaced or canceled requests.
          if (!active || controller.signal.aborted) {
            return;
          }

          const nextText = normalizeTranslationText(
            chunkText,
            apiSetting.apiType,
            text,
            parseLatex
          );
          if (nextText) {
            setIsSameResult(false);
            setTrText(nextText);
          }
        }
      : undefined;

    (async () => {
      try {
        setLoading(true);
        setTrText("");
        setIsSameResult(false);
        setFailure(null);

        const translate = (requestText, requestFromLang = fromLang) =>
          apiTranslate({
            text: requestText,
            fromLang: requestFromLang,
            toLang,
            apiSetting,
            textFormat: "text",
            translateVariants,
            onStreamChunk: handleStreamChunk,
            // Pass cancellation through so stale requests stop using the network and updating the UI.
            signal: controller.signal,
          });
        const { trText: nextTrText, isSame } =
          apiSetting.apiType === OPT_TRANS_BUILTINAI
            ? await translateBuiltinText(
                text,
                fromLang,
                builtinDetectedLang,
                translate
              )
            : await translate(text);

        if (active) {
          if (isSame) {
            setTrText("");
            setIsSameResult(true);
          } else {
            setIsSameResult(false);
            setTrText(
              normalizeTranslationText(
                nextTrText,
                apiSetting.apiType,
                text,
                parseLatex
              )
            );
          }
        }
      } catch (err) {
        if (err?.name === "AbortError") {
          return;
        }

        if (active) {
          // The panel shows actionable copy. The raw exception stays in the log.
          kissLog("selection translate error: ", err);
          setFailure(err);
        }
      } finally {
        if (active) {
          requestPendingRef.current = false;
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      requestPendingRef.current = false;
      // Abort on unmount or dependency changes to stop streaming data for stale selections.
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      controller.abort();
    };
  }, [
    text,
    fromLang,
    toLang,
    apiSetting,
    translateVariants,
    parseLatex,
    builtinDetectedLang,
    waitForBuiltinDetection,
    attemptRevision,
  ]);

  // Keep pending requests, including queued batches, intact on repeated submits.
  // Input changes are handled above and must not trigger a second attempt here.
  useEffect(() => {
    if (!requestPendingRef.current) setAttemptRevision(requestRevision);
  }, [requestRevision]);

  if (!apiSetting) {
    return null;
  }

  if (simpleStyle) {
    return (
      <Box aria-live="polite" aria-busy={loading}>
        {errorText ? (
          <Alert severity="error">{errorText}</Alert>
        ) : trText ? (
          <Stack spacing={0.5}>
            {loading && (
              <div className="kt-translation-result__bar">
                <span
                  className="kt-translation-result__streaming"
                  role="status"
                >
                  {i18n("ai_streaming_status")}
                </span>
                <Button
                  size="small"
                  variant="text"
                  onClick={handleStopStreaming}
                  sx={{
                    minWidth: "auto",
                    px: 0.75,
                    minHeight: 26,
                    fontSize: 12,
                  }}
                >
                  {i18n("stop_generating")}
                </Button>
              </div>
            )}
            <div className="kt-translation-result__text">{trText}</div>
          </Stack>
        ) : loading ? (
          <PanelShimmer
            variant="translation"
            compact
            showBar={false}
            label={i18n("popup_translating")}
          />
        ) : isSameResult ? (
          <p className="kt-translation-result__placeholder">
            {i18n("translation_same_as_source")}
          </p>
        ) : null}
      </Box>
    );
  }

  const displayName =
    apiSetting.apiType === OPT_TRANS_GOOGLE ||
    apiSetting.apiSlug === OPT_TRANS_GOOGLE
      ? getApiDisplayName(apiSetting)
      : apiSetting.apiName || apiSetting.apiSlug;

  const resultLabel = `${i18n("translated_text")} (${displayName})`;
  const hasCopyBtn = Boolean(trText);
  const hasTtsBtn = Boolean(trText?.trim() && canSpeak());
  const hasActions = hasCopyBtn || hasTtsBtn;
  const showHeaderBar = showServiceLabel;
  const isStreamingText = loading && Boolean(trText);
  const announcementText =
    errorText ||
    trText ||
    (isSameResult ? i18n("translation_same_as_source") : "");

  return (
    <Box
      className={`kt-translation-result${
        errorText
          ? " kt-translation-result--error"
          : !trText && !loading
            ? " kt-translation-result--empty"
            : ""
      }`}
    >
      {errorText ? (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => setAttemptRevision((n) => n + 1)}
            >
              {i18n("retry_label")}
            </Button>
          }
        >
          {showServiceLabel ? (
            <>
              <strong className="kt-translation-result__error-service">
                {displayName}
              </strong>
              <span>{errorText}</span>
            </>
          ) : (
            errorText
          )}
        </Alert>
      ) : (
        <>
          {(showHeaderBar || hasActions || isStreamingText) && (
            <div className="kt-translation-result__bar">
              <span className="kt-translation-result__meta">
                {showHeaderBar && (
                  <span className="kt-translation-result__service">
                    <ApiProviderIcon
                      apiType={apiSetting.apiType}
                      size={15}
                      imageSize={13}
                    />
                    <span className="kt-translation-result__label">
                      {displayName}
                    </span>
                  </span>
                )}
                {isStreamingText && (
                  <span
                    className="kt-translation-result__streaming"
                    role="status"
                  >
                    {i18n("ai_streaming_status")}
                  </span>
                )}
              </span>
              {(hasActions || isStreamingText) && (
                <Stack
                  className="kt-translation-result__actions"
                  onPointerDown={onActionPointerDown}
                  direction="row"
                  alignItems="center"
                >
                  {isStreamingText && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={handleStopStreaming}
                      sx={{
                        minWidth: "auto",
                        px: 0.75,
                        minHeight: 26,
                        fontSize: 12,
                      }}
                    >
                      {i18n("stop_generating")}
                    </Button>
                  )}
                  {hasCopyBtn && (
                    <CopyBtn
                      text={trText}
                      title={i18n("copy")}
                      copiedLabel={i18n("copy_success", "Copied")}
                    />
                  )}
                  {hasTtsBtn && (
                    <BrowserTtsBtn
                      text={trText}
                      lang={toLang}
                      title={i18n("read_aloud")}
                    />
                  )}
                </Stack>
              )}
            </div>
          )}
          {trText ? (
            <div
              className="kt-translation-result__text"
              aria-label={resultLabel}
              aria-busy={loading}
            >
              {trText}
            </div>
          ) : loading ? (
            <PanelShimmer
              variant="translation"
              showBar={!showHeaderBar}
              label={i18n("popup_translating")}
            />
          ) : isSameResult ? (
            <p className="kt-translation-result__placeholder">
              {i18n("translation_same_as_source")}
            </p>
          ) : null}
        </>
      )}
      {/* Announce completed results without repeating every streaming chunk. */}
      <Box
        role="status"
        aria-live="polite"
        aria-atomic="true"
        sx={VISUALLY_HIDDEN_STYLE}
      >
        {!loading && announcementText
          ? `${resultLabel}: ${announcementText}`
          : ""}
      </Box>
    </Box>
  );
}
