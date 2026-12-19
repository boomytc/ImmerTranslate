import { useState } from "react";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { apiBaiduSuggest, apiYoudaoSuggest } from "../../apis";
import { OPT_SUG_BAIDU, OPT_SUG_YOUDAO } from "../../config";
import { useAsyncNow } from "../../hooks/Fetch";
import { useI18n } from "../../hooks/I18n";
import PanelShimmer from "./PanelShimmer";

const SUG_PROVIDERS = {
  [OPT_SUG_BAIDU]: {
    apiFn: apiBaiduSuggest,
    mapItem: ({ k, v }) => ({ term: k, desc: v }),
  },
  [OPT_SUG_YOUDAO]: {
    apiFn: apiYoudaoSuggest,
    mapItem: ({ entry, explain }) => ({ term: entry, desc: explain }),
  },
};

function SugList({ items, onSelectWord }) {
  if (!items || items.length === 0) return null;

  return (
    <ul className="kt-sug-list">
      {items.map(({ term, desc }) => (
        <li className="kt-sug-list__item" key={term} style={{ padding: 0 }}>
          {onSelectWord ? (
            <button
              type="button"
              onClick={() => onSelectWord(term)}
              style={{
                width: "100%",
                padding: "6px 8px",
                border: 0,
                borderRadius: "8px",
                background: "transparent",
                color: "inherit",
                textAlign: "left",
                cursor: "pointer",
                font: "inherit",
              }}
            >
              <div className="kt-sug-list__term">{term}</div>
              {desc && <div className="kt-sug-list__desc">{desc}</div>}
            </button>
          ) : (
            <div style={{ padding: "6px 8px" }}>
              <div className="kt-sug-list__term">{term}</div>
              {desc && <div className="kt-sug-list__desc">{desc}</div>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function SugProvider({ text, provider, i18n, onSelectWord, onRetry }) {
  const { loading, error, data } = useAsyncNow(provider.apiFn, text);

  if (loading) {
    return <PanelShimmer label={i18n("popup_loading")} lines={["md", "sm"]} />;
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
        {i18n("sug_lookup_failed")}
      </Alert>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <SugList items={data.map(provider.mapItem)} onSelectWord={onSelectWord} />
  );
}

/**
 * 输入联想面板容器组件（支持点击联想词直接查词与失败就地重试）。
 */
export default function SugCont({ text, enSug, onSelectWord }) {
  const i18n = useI18n();
  const [retryCount, setRetryCount] = useState(0);
  const provider = SUG_PROVIDERS[enSug];

  return (
    <Stack spacing={1}>
      <Divider />
      {provider ? (
        <SugProvider
          key={`${enSug}:${text}:${retryCount}`}
          text={text}
          provider={provider}
          i18n={i18n}
          onSelectWord={onSelectWord}
          onRetry={() => setRetryCount((n) => n + 1)}
        />
      ) : (
        <Typography
          variant="body2"
          sx={{
            color: "var(--kt-onv)",
            fontSize: "var(--kt-text-sm, 13px)",
            lineHeight: 1.5,
          }}
        >
          {i18n("sug_not_supported")}
        </Typography>
      )}
    </Stack>
  );
}
