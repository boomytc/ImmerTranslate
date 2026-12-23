import { useState, useEffect, useLayoutEffect, useMemo } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CopyBtn from "./CopyBtn";
import PanelShimmer from "./PanelShimmer";
import { useAsyncNow } from "../../hooks/Fetch";
import { dictHandlers } from "./DictHandler";
import { useI18n } from "../../hooks/I18n";

/**
 * Dictionary definition view.
 *
 * @param {Object} props
 * @param {string} props.text - Word to look up.
 * @param {Function} props.setCopyText - Callback to update the text to copy.
 * @param {Function} props.setRealWord - Callback to record the resolved headword.
 * @param {Object} props.dict - Selected dictionary handler settings.
 */
function DictBody({ text, setCopyText, setRealWord, dict, i18n, onRetry }) {
  // Start an immediate asynchronous dictionary lookup with useAsyncNow.
  const { loading, error, data } = useAsyncNow(dict.apiFn, text);

  // Update the headword and copy text when dictionary data arrives.
  useEffect(() => {
    if (loading || !data) {
      return;
    }

    const realWord = dict.reWord(data) || text;
    const copyText = [realWord, dict.toText(data).join("\n")].join("\n");
    setRealWord(realWord);
    setCopyText(copyText);
  }, [loading, data, text, dict, setCopyText, setRealWord]);

  // Build the audio and definition nodes.
  const uiAudio = useMemo(() => dict.uiAudio(data, i18n), [data, dict, i18n]);
  const uiTrans = useMemo(() => dict.uiTrans(data, i18n), [data, dict, i18n]);

  if (loading) {
    return <PanelShimmer variant="dict" label={i18n("popup_loading")} />;
  }

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            {i18n("retry_label")}
          </Button>
        }
      >
        {i18n("dict_lookup_failed")}
      </Alert>
    );
  }

  if (!data) {
    return (
      <Typography variant="body2" color="text.secondary">
        {i18n("dict_not_found")}
      </Typography>
    );
  }

  return (
    <Typography
      component="div"
      sx={{ fontSize: "var(--kt-text-body, 14px)", lineHeight: 1.6 }}
    >
      {uiAudio}
      {uiTrans}
    </Typography>
  );
}

/**
 * Dictionary container with copy and headword controls.
 *
 * @param {Object} props
 * @param {string} props.text - Word or text to look up.
 * @param {string} props.enDict - Dictionary service identifier, such as "bing" or "youdao".
 */
export default function DictCont({ text, enDict }) {
  const i18n = useI18n();
  const [copyText, setCopyText] = useState(text);
  const [realWord, setRealWord] = useState(text);
  const [retryCount, setRetryCount] = useState(0);
  // Resolve the selected dictionary handler.
  const dict = dictHandlers[enDict];

  useLayoutEffect(() => {
    setCopyText(text);
    setRealWord(text);
  }, [enDict, text]);

  return (
    <Stack spacing={1}>
      {text && (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
        >
          {/* Display the resolved headword. */}
          <Typography
            variant="subtitle1"
            sx={{
              fontSize: "var(--kt-text-heading, 15px)",
              fontWeight: 600,
              lineHeight: 1.35,
            }}
          >
            {realWord}
          </Typography>
          <Stack direction="row" justifyContent="space-between">
            {/* Copy action. */}
            <CopyBtn
              text={copyText}
              title={i18n("copy")}
              copiedLabel={i18n("copy_success", "Copied")}
            />
          </Stack>
        </Stack>
      )}

      <Divider />

      {/* Dictionary content. */}
      {dict && (
        <DictBody
          key={`${enDict}:${text}:${retryCount}`}
          text={text}
          setCopyText={setCopyText}
          setRealWord={setRealWord}
          dict={dict}
          i18n={i18n}
          onRetry={() => setRetryCount((n) => n + 1)}
        />
      )}
    </Stack>
  );
}
