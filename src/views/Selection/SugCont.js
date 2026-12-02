import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import { apiBaiduSuggest, apiYoudaoSuggest } from "../../apis";
import Stack from "@mui/material/Stack";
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

function SugList({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <ul className="kt-sug-list">
      {items.map(({ term, desc }) => (
        <li className="kt-sug-list__item" key={term}>
          <div className="kt-sug-list__term">{term}</div>
          {desc && <div className="kt-sug-list__desc">{desc}</div>}
        </li>
      ))}
    </ul>
  );
}

/**
 * 统一的输入联想词提供方视图组件
 */
function SugProvider({ text, provider, i18n }) {
  const { loading, error, data } = useAsyncNow(provider.apiFn, text);

  if (loading) {
    return <PanelShimmer label={i18n("popup_loading")} lines={["md", "sm"]} />;
  }

  if (error) {
    return <Alert severity="error">{i18n("sug_lookup_failed")}</Alert>;
  }

  if (!data) {
    return null;
  }

  return <SugList items={data.map(provider.mapItem)} />;
}

/**
 * 输入联想面板容器组件
 *
 * @param {Object} props
 * @param {string} props.text - 当前输入的搜索文本
 * @param {string} props.enSug - 选择的建议联想服务类型 (OPT_SUG_BAIDU 或 OPT_SUG_YOUDAO)
 */
export default function SugCont({ text, enSug }) {
  const i18n = useI18n();
  const provider = SUG_PROVIDERS[enSug];

  return (
    <Stack spacing={1}>
      <Divider />
      {provider ? (
        <SugProvider
          key={`${enSug}:${text}`}
          text={text}
          provider={provider}
          i18n={i18n}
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
