import { useEffect, useState } from "react";
import { Typography, Stack, Divider, Alert, Box, Button } from "@mui/material";
import { apiZdic } from "../../apis/zdic";
import { useI18n } from "../../hooks/I18n";
import { kissLog } from "../../libs/log";
import { AudioBtn } from "./AudioBtn";
import CopyBtn from "./CopyBtn";
import PanelShimmer from "./PanelShimmer";

const DEFAULT_VISIBLE_DEFS = 5;

function ZdicDefinitions({ definitions, i18n }) {
  const [expanded, setExpanded] = useState(false);
  const hasMore = definitions.length > DEFAULT_VISIBLE_DEFS;
  const visibleDefs =
    hasMore && !expanded
      ? definitions.slice(0, DEFAULT_VISIBLE_DEFS)
      : definitions;

  return (
    <>
      <ol className="kt-dict-list">
        {visibleDefs.map((def, i) => (
          <li key={i}>{def}</li>
        ))}
      </ol>
      {hasMore && (
        <button
          type="button"
          className="kt-list-toggle-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded
            ? i18n("show_less_items")
            : i18n("show_more_items").replace(
                "{count}",
                String(definitions.length - DEFAULT_VISIBLE_DEFS)
              )}
        </button>
      )}
    </>
  );
}

/**
 * 汉典释义渲染组件（共享词头带复制按钮，失败支持就地重试）。
 */
export default function Zdic({ text }) {
  const i18n = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setData(null);
    setFailed(false);
    if (!text) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);

    apiZdic(text)
      .then((res) => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          kissLog("zdic lookup", err);
          setFailed(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [text, retryCount]);

  const headword = data?.text || text;
  const copySummary = data
    ? [
        headword,
        ...(data.results || []).flatMap((res) => [
          res.pinyin || "",
          ...(res.definitions || []),
        ]),
      ]
        .filter(Boolean)
        .join("\n")
    : headword;

  const metaItems = data
    ? [
        data.bushou && { label: i18n("zdic_radical"), value: data.bushou },
        data.wubi && { label: i18n("zdic_wubi"), value: data.wubi },
        data.fanti && { label: i18n("zdic_traditional"), value: data.fanti },
        data.yiti && { label: i18n("zdic_variant"), value: data.yiti },
      ].filter(Boolean)
    : [];

  const foreignItems = data
    ? [
        data.en && { label: i18n("zdic_en"), value: data.en },
        data.de && { label: i18n("zdic_de"), value: data.de },
        data.fr && { label: i18n("zdic_fr"), value: data.fr },
      ].filter(Boolean)
    : [];

  return (
    <Stack spacing={1}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography
          variant="subtitle1"
          sx={{
            fontSize: "var(--kt-text-heading, 15px)",
            fontWeight: 600,
            lineHeight: 1.35,
          }}
        >
          {headword}
        </Typography>
        <CopyBtn
          text={copySummary}
          title={i18n("copy")}
          copiedLabel={i18n("copy_success", "Copied")}
        />
      </Stack>
      <Divider />

      {loading ? (
        <PanelShimmer variant="dict" label={i18n("popup_loading")} />
      ) : failed ? (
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
          {i18n("dict_lookup_failed")}
        </Alert>
      ) : !data ? (
        <Typography
          variant="body2"
          sx={{
            color: "var(--kt-onv)",
            fontSize: "var(--kt-text-sm, 13px)",
            lineHeight: 1.5,
          }}
        >
          {i18n("dict_no_data")}
        </Typography>
      ) : (
        <Stack spacing={1.25}>
          {metaItems.length > 0 && (
            <div className="kt-dict-meta-grid">
              {metaItems.map(({ label, value }) => (
                <span className="kt-dict-meta-item" key={label}>
                  <span className="kt-dict-meta-label">{label}</span>
                  <span className="kt-dict-meta-value">{value}</span>
                </span>
              ))}
            </div>
          )}

          {data.results && data.results.length > 0 && (
            <Stack spacing={1.25}>
              {data.results.map((res, idx) => (
                <Box key={idx}>
                  <Stack direction="row" alignItems="center" spacing={0.75}>
                    <Typography
                      component="span"
                      sx={{
                        color: "var(--kt-pri)",
                        fontSize: "var(--kt-text-body, 14px)",
                        fontWeight: 600,
                        lineHeight: 1.4,
                      }}
                    >
                      {res.pinyin}
                    </Typography>
                    {res.audioUrl && <AudioBtn src={res.audioUrl} />}
                  </Stack>
                  {res.definitions && res.definitions.length > 0 && (
                    <ZdicDefinitions
                      key={`${text}-${idx}`}
                      definitions={res.definitions}
                      i18n={i18n}
                    />
                  )}
                </Box>
              ))}
            </Stack>
          )}

          {foreignItems.length > 0 && (
            <Stack spacing={0.5}>
              {foreignItems.map(({ label, value }) => (
                <div className="kt-dict-meta-item" key={label}>
                  <span className="kt-dict-meta-label">{label}</span>
                  <span
                    className="kt-dict-meta-value"
                    style={{ wordBreak: "break-word" }}
                  >
                    {value}
                  </span>
                </div>
              ))}
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}
