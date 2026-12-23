import { useCallback, useState } from "react";
import { getApiDisplayName } from "../../hooks/Api";
import ApiProviderIcon from "../../components/ApiProviderIcon";

/**
 * 失焦提交型草稿输入 Hook：编辑时仅更新本地草稿，失焦且值有变化时才持久化。
 * @param {string} storedValue 已持久化值
 * @param {(nextValue: string) => void} onCommit 值变化时的提交回调
 */
export function useBlurDraft(storedValue, onCommit) {
  const [draft, setDraft] = useState(null);
  const value = draft ?? storedValue;
  const commit = (nextValue) => {
    setDraft(null);
    if (nextValue !== storedValue) {
      onCommit(nextValue);
    }
  };
  const reset = useCallback(() => setDraft(null), []);
  return { draft, value, setDraft, commit, reset };
}

/**
 * 构造不会触发 MUI out-of-range 告警的安全 API 下拉选项列表。
 * 当前已选 slug 若不在已启用列表中，仍作为不可用兜底项保留在首位。
 * 每个有效选项同时携带 apiType 与 icon，向后兼容普通列表及支持图标槽位的 M3Select。
 */
export function buildSafeApiOptions(
  enabledApis,
  selectedSlug,
  i18n,
  { withIcon = true, iconSize = 18, imageSize = 14, lightSurface = false } = {}
) {
  const apiOptions = enabledApis.map((api) => ({
    value: api.apiSlug,
    label: getApiDisplayName(api),
    apiType: api.apiType,
    ...(withIcon
      ? {
          icon: (
            <ApiProviderIcon
              apiType={api.apiType}
              size={iconSize}
              imageSize={imageSize}
              lightSurface={lightSurface}
            />
          ),
        }
      : {}),
  }));
  const hasApiOption = apiOptions.some((item) => item.value === selectedSlug);
  const options =
    !hasApiOption && selectedSlug
      ? [
          {
            value: selectedSlug,
            label: `${selectedSlug} (${i18n("unavailable_option")})`,
          },
          ...apiOptions,
        ]
      : apiOptions;
  return {
    options,
    safeValue: hasApiOption || selectedSlug ? selectedSlug : "",
  };
}
