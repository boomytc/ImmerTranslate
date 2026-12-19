import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { apiDict } from "../../apis";
import { useI18n } from "../../hooks/I18n";
import { kissLog } from "../../libs/log";
import { selectionTranslateFailureKey } from "../../libs/pageTranslateError";
import { BrowserTtsBtn } from "./AudioBtn";
import CopyBtn from "./CopyBtn";
import PanelShimmer from "./PanelShimmer";

const pendingRequests = new Map();

/**
 * Build a deduplication key for AI dictionary requests.
 *
 * React rerenders or StrictMode can trigger duplicate requests in one panel.
 * Include the complete input, language, API settings, and context to avoid reusing unrelated results.
 */
function getRequestKey({ text, fromLang, toLang, apiSettingKey, context }) {
  return JSON.stringify({
    text,
    fromLang,
    toLang,
    apiSettingKey,
    context,
  });
}

/**
 * AI dictionary result view.
 *
 * Handles request deduplication, streaming Markdown, errors, copying, and speech.
 * Delegates dictionary generation to `apiDict` so the UI only manages display state.
 */
export default function AiDictCont({
  text,
  fromLang,
  speechLang,
  toLang,
  apiSetting,
  context = "",
}) {
  const i18n = useI18n();
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const activeKeyRef = useRef(null);
  const apiSettingKey = JSON.stringify(apiSetting || {});
  const errorText = failure
    ? i18n(selectionTranslateFailureKey(failure, apiSetting))
    : "";

  const handleStop = () => {
    const key = activeKeyRef.current;
    const pending = key ? pendingRequests.get(key) : null;
    if (pending) {
      pending.controller.abort();
      pendingRequests.delete(key);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!text?.trim() || !apiSetting?.apiSlug) {
      setMarkdown("");
      setLoading(false);
      setFailure(null);
      activeKeyRef.current = null;
      return;
    }

    let active = true;
    const requestKey = getRequestKey({
      text,
      fromLang,
      toLang,
      apiSettingKey,
      context,
    });
    activeKeyRef.current = requestKey;

    const handleStreamChunk = ({ markdown: chunkMarkdown }) => {
      if (active && chunkMarkdown) {
        setMarkdown(chunkMarkdown);
      }
    };

    (async () => {
      try {
        setLoading(true);
        setMarkdown("");
        setFailure(null);

        // Identical component instances share an in-flight request to avoid duplicate API calls.
        let pending = pendingRequests.get(requestKey);
        if (!pending) {
          const controller = new AbortController();
          pending = {
            controller,
            subscribers: new Set(),
            promise: null,
          };
          pending.promise = apiDict({
            text,
            fromLang,
            toLang,
            apiSetting,
            context,
            signal: controller.signal,
            onStreamChunk: (chunk) => {
              pending.subscribers.forEach((subscriber) => subscriber(chunk));
            },
          }).finally(() => {
            if (pendingRequests.get(requestKey) === pending) {
              pendingRequests.delete(requestKey);
            }
          });
          pendingRequests.set(requestKey, pending);
        }

        pending.subscribers.add(handleStreamChunk);
        const result = await pending.promise;

        if (active) {
          setMarkdown(result);
        }
      } catch (err) {
        if (err?.name === "AbortError") {
          return;
        }

        if (active) {
          kissLog("ai dictionary error: ", err);
          setFailure(err);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      const pending = pendingRequests.get(requestKey);
      if (!pending) return;
      pending.subscribers.delete(handleStreamChunk);
      if (pending.subscribers.size === 0) {
        pending.controller.abort();
        pendingRequests.delete(requestKey);
      }
    };
  }, [text, fromLang, toLang, apiSettingKey, context, retryCount]); // eslint-disable-line react-hooks/exhaustive-deps

  if (errorText) {
    return (
      <Alert
        severity="error"
        action={
          <Button
            color="inherit"
            size="small"
            onClick={() => setRetryCount((n) => n + 1)}
          >
            {i18n("retry_label")}
          </Button>
        }
      >
        {errorText}
      </Alert>
    );
  }

  if (loading && !markdown) {
    return (
      <Box>
        <PanelShimmer label={i18n("popup_translating")} />
        <Box sx={{ mt: 0.75, display: "flex", justifyContent: "flex-end" }}>
          <Button size="small" variant="text" onClick={handleStop}>
            {i18n("stop_generating")}
          </Button>
        </Box>
      </Box>
    );
  }

  if (!markdown) {
    return null;
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 0.5,
        fontSize: "var(--kt-text-body, 14px)",
        lineHeight: 1.6,
        "& h1, & h2, & h3, & h4, & h5, & h6": {
          fontSize: "var(--kt-text-heading, 15px)",
          fontWeight: 600,
          lineHeight: 1.4,
          mt: 1.25,
          mb: 0.75,
        },
        "& p": { my: 0.75, maxWidth: "65ch" },
        "& ul, & ol": { pl: 2.5, my: 0.75, maxWidth: "65ch" },
        "& li + li": { mt: 0.35 },
        "& blockquote": {
          m: 0,
          my: 0.75,
          pl: 1.5,
          borderLeft: "2px solid var(--kt-line)",
          color: "var(--kt-onv)",
          maxWidth: "65ch",
        },
        "& code": {
          px: 0.5,
          py: 0.1,
          borderRadius: "var(--kt-radius-sm, 6px)",
          bgcolor: "var(--kt-sf1)",
          fontFamily: "var(--kt-font-mono)",
          fontSize: "var(--kt-text-sm, 13px)",
        },
      }}
    >
      {/* 固定顶部操作栏，避免流式结束时文案消失导致 Markdown 宽度突变约 140px */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          minHeight: 28,
        }}
      >
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          {loading && (
            <span className="kt-translation-result__streaming" role="status">
              <span className="kt-ai-pulse-dot" aria-hidden="true" />
              {i18n("ai_streaming_status")}
            </span>
          )}
        </Box>
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
          {loading && (
            <Button
              size="small"
              variant="text"
              onClick={handleStop}
              sx={{ minWidth: "auto", px: 0.75, minHeight: 26, fontSize: 12 }}
            >
              {i18n("stop_generating")}
            </Button>
          )}
          <BrowserTtsBtn
            text={text}
            lang={speechLang || fromLang || "en-US"}
            title={i18n("read_aloud")}
          />
          <CopyBtn
            text={markdown}
            title={i18n("copy")}
            copiedLabel={i18n("copy_success", "Copied")}
          />
        </Box>
      </Box>
      <Typography
        component="div"
        sx={{
          minWidth: 0,
          fontSize: "var(--kt-text-body, 14px)",
          lineHeight: 1.6,
          "& > :first-of-type": { mt: 0 },
          "& > :last-child": { mb: 0 },
        }}
      >
        <ReactMarkdown>{markdown}</ReactMarkdown>
      </Typography>
    </Box>
  );
}
