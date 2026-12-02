import { useCallback, useState } from "react";
import { getApiDisplayName } from "../../hooks/Api";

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
 */
export function buildSafeApiOptions(enabledApis, selectedSlug, i18n) {
  const apiOptions = enabledApis.map((api) => ({
    value: api.apiSlug,
    label: getApiDisplayName(api),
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
