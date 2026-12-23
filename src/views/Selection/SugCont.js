import { useState } from "react";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { apiBaiduSuggest, apiYoudaoSuggest } from "../../apis";
import { OPT_SUG_BAIDU, OPT_SUG_YOUDAO } from "../../config";
import { useAsyncNow } from "../../hooks/Fetch";
import { useI18n } from "../../hooks/I18n";
import PanelShimmer from "./PanelShimmer";

const DEFAULT_VISIBLE_SUGGESTIONS = 6;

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

function SugList({ items, onSelectWord, i18n }) {
  const [expanded, setExpanded] = useState(false);

  if (!items || items.length === 0) return null;

  const hasMore = items.length > DEFAULT_VISIBLE_SUGGESTIONS;
  const visibleItems =
    hasMore && !expanded ? items.slice(0, DEFAULT_VISIBLE_SUGGESTIONS) : items;

  return (
    <div>
      <ul className="kt-sug-list">
        {visibleItems.map(({ term, desc }) => (
          <li className="kt-sug-list__item" key={term}>
            {onSelectWord ? (
              <button
                type="button"
                className="kt-sug-list__btn"
                onClick={() => onSelectWord(term)}
              >
                <div className="kt-sug-list__copy">
                  <div className="kt-sug-list__term">{term}</div>
                  {desc && <div className="kt-sug-list__desc">{desc}</div>}
                </div>
                <ChevronRightRoundedIcon
                  className="kt-sug-list__arrow"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className="kt-sug-list__static">
                <div className="kt-sug-list__term">{term}</div>
                {desc && <div className="kt-sug-list__desc">{desc}</div>}
              </div>
            )}
          </li>
        ))}
      </ul>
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
                String(items.length - DEFAULT_VISIBLE_SUGGESTIONS)
              )}
        </button>
      )}
    </div>
  );
}

function SugProvider({ text, provider, i18n, onSelectWord, onRetry }) {
  const { loading, error, data } = useAsyncNow(provider.apiFn, text);

  if (loading) {
    return <PanelShimmer variant="list" label={i18n("popup_loading")} />;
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
    <SugList
      items={data.map(provider.mapItem)}
      onSelectWord={onSelectWord}
      i18n={i18n}
    />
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
