import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_API_LIST,
  API_SPE_TYPES,
  OPT_TRANS_QWENMT,
  getApiDisplayName,
  normalizeApiThinkingSettings,
} from "../config";
import { isMissingRequiredApiKey } from "../libs/apiKey";
import { fetchModelCatalog } from "../libs/modelList";
import { cloneStorageValue } from "../libs/storageEquality";
import { useSetting } from "./Setting";

// 内部辅助 Hook，获取翻译 API 的排序状态和更新配置的方法
function useApiState() {
  const { setting, updateSetting } = useSetting();
  // 统一排序，所有使用transApis的地方都是按照 sortOrder 从小到大排序好的
  const transApis = useMemo(
    () =>
      [...normalizeApiThinkingSettings(setting?.transApis || [])].sort(
        (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
      ),
    [setting?.transApis]
  );

  return { transApis, updateSetting };
}

// 统一收拢 API 列表顺序，避免批量修改后留下重复或交叉的 sortOrder。
function normalizeApiOrder(apis = []) {
  const pinnedApis = apis
    .filter((api) => api.sortOrder === -1 && !api.isDisabled)
    .map((api) => ({ ...api, sortOrder: -1 }));
  const normalApis = apis
    .filter((api) => api.sortOrder !== -1 && !api.isDisabled)
    .map((api, index) => ({ ...api, sortOrder: index }));
  const disabledApis = apis
    .filter((api) => api.isDisabled)
    .map((api, index) => ({ ...api, sortOrder: 999 + index }));

  return [...pinnedApis, ...normalApis, ...disabledApis];
}

function getDisplayOrderedApis(apis = []) {
  return [...apis].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export const API_SORT_MODES = Object.freeze({
  CUSTOM: "custom",
  ASC: "asc",
  DESC: "desc",
});

const API_NAME_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export { getApiDisplayName };

export function compareApisByDisplayName(
  firstApi,
  secondApi,
  direction = API_SORT_MODES.ASC
) {
  const multiplier = direction === API_SORT_MODES.DESC ? -1 : 1;
  const displayNameComparison = API_NAME_COLLATOR.compare(
    getApiDisplayName(firstApi),
    getApiDisplayName(secondApi)
  );

  if (displayNameComparison !== 0) {
    return displayNameComparison * multiplier;
  }

  return (
    API_NAME_COLLATOR.compare(
      firstApi?.apiSlug || "",
      secondApi?.apiSlug || ""
    ) * multiplier
  );
}

function getAlphabeticallySortableApis(apis = []) {
  return getDisplayOrderedApis(apis).filter(
    (api) => api.sortOrder !== -1 && !api.isDisabled
  );
}

function hasSameApiOrder(firstApis, secondApis) {
  return (
    firstApis.length === secondApis.length &&
    firstApis.every((api, index) => api === secondApis[index])
  );
}

export function getApiSortMode(apis = []) {
  const sortableApis = getAlphabeticallySortableApis(apis);
  const ascendingApis = [...sortableApis].sort((firstApi, secondApi) =>
    compareApisByDisplayName(firstApi, secondApi, API_SORT_MODES.ASC)
  );

  if (hasSameApiOrder(sortableApis, ascendingApis)) {
    return API_SORT_MODES.ASC;
  }

  const descendingApis = [...sortableApis].sort((firstApi, secondApi) =>
    compareApisByDisplayName(firstApi, secondApi, API_SORT_MODES.DESC)
  );

  return hasSameApiOrder(sortableApis, descendingApis)
    ? API_SORT_MODES.DESC
    : API_SORT_MODES.CUSTOM;
}

export function sortApisAlphabetically(
  apis = [],
  direction = API_SORT_MODES.ASC
) {
  const displayOrderedApis = getDisplayOrderedApis(apis);
  const pinnedApis = displayOrderedApis.filter(
    (api) => api.sortOrder === -1 && !api.isDisabled
  );
  const normalApis = displayOrderedApis.filter(
    (api) => api.sortOrder !== -1 && !api.isDisabled
  );
  const disabledApis = displayOrderedApis.filter((api) => api.isDisabled);
  const sortedNormalApis = [...normalApis].sort((firstApi, secondApi) =>
    compareApisByDisplayName(firstApi, secondApi, direction)
  );

  return normalizeApiOrder([
    ...pinnedApis,
    ...sortedNormalApis,
    ...disabledApis,
  ]);
}

/**
 * 翻译 API 列表管理的自定义 Hook，支持列表筛选、新增、复制、删除和字母排序
 */
function getUuid() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  if (
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto?.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function useApiList() {
  const { transApis, updateSetting } = useApiState();

  // 获取用户添加的自定义 API 列表，按照拼音/字母表排序
  // 过滤掉内置 API (如 google, bing, deeplBuiltin 等)
  const userApis = useMemo(
    () => transApis.filter((api) => !API_SPE_TYPES.builtin.has(api.apiSlug)),
    [transApis]
  );

  // 获取内置 API 列表
  const builtinApis = useMemo(
    () => transApis.filter((api) => API_SPE_TYPES.builtin.has(api.apiSlug)),
    [transApis]
  );

  // 获取所有启用的 API 列表
  const enabledApis = useMemo(
    () => transApis.filter((api) => !api.isDisabled),
    [transApis]
  );

  // 获取所有启用的 AI 类型的 API 列表
  const aiEnabledApis = useMemo(
    () => enabledApis.filter((api) => API_SPE_TYPES.ai.has(api.apiType)),
    [enabledApis]
  );

  // 添加一个新的自定义 API
  const addApi = useCallback(
    (apiType) => {
      // 找到内置的该 API 类型的默认配置模版
      const defaultApiOpt =
        DEFAULT_API_LIST.find((da) => da.apiType === apiType) || {};
      const uuid = getUuid();
      // 使用类型名拼合 UUID 保证 apiSlug 唯一，代表具体 API 实例
      const apiSlug = `${apiType}_${getUuid()}`;
      const apiName = `${apiType}_${uuid.slice(0, 8)}`;
      const newApi = cloneStorageValue({
        ...defaultApiOpt,
        apiSlug,
        apiName,
        apiType,
        isDisabled: false,
        sortOrder: 0,
      });
      updateSetting((prev) => ({
        ...prev,
        transApis: [...(prev?.transApis || []), newApi],
      }));
      return apiSlug;
    },
    [updateSetting]
  );

  // 复制一份现有的 API 配置，并赋予新的 UUID 作为 Slug
  const copyApi = useCallback(
    (sourceApi) => {
      const uuid = getUuid();
      const apiSlug = `${sourceApi.apiType}_${uuid}`;
      const apiName = `${sourceApi.apiName} - copy`;
      const newApi = cloneStorageValue({
        ...sourceApi,
        apiSlug,
        apiName,
      });
      updateSetting((prev) => ({
        ...prev,
        transApis: [...(prev?.transApis || []), newApi],
      }));
      return apiSlug;
    },
    [updateSetting]
  );

  // 批量删除翻译 API。
  const deleteApis = useCallback(
    (apiSlugs) => {
      if (!Array.isArray(apiSlugs) || apiSlugs.length === 0) {
        return Promise.resolve();
      }

      const targetSlugs = cloneStorageValue(apiSlugs);
      return updateSetting((prev) => {
        const apiSlugSet = new Set(targetSlugs);

        return {
          ...prev,
          transApis: (prev?.transApis || []).filter(
            (api) => !apiSlugSet.has(api.apiSlug)
          ),
        };
      });
    },
    [updateSetting]
  );

  // 删除一个翻译 API 配置项
  const deleteApi = useCallback(
    (apiSlug) => {
      return deleteApis([apiSlug]);
    },
    [deleteApis]
  );

  // 批量置顶已启用的 API；禁用项保持禁用状态，不隐式启用。
  const pinApis = useCallback(
    (apiSlugs) => {
      if (!Array.isArray(apiSlugs) || apiSlugs.length === 0) {
        return Promise.resolve();
      }

      const targetSlugs = cloneStorageValue(apiSlugs);
      return updateSetting((prev) => {
        const apiSlugSet = new Set(targetSlugs);
        const nextApis = getDisplayOrderedApis(prev?.transApis || []).map(
          (api) =>
            apiSlugSet.has(api.apiSlug) && !api.isDisabled
              ? { ...api, sortOrder: -1 }
              : api
        );

        return {
          ...prev,
          transApis: normalizeApiOrder(nextApis),
        };
      });
    },
    [updateSetting]
  );

  // 批量禁用 API，并统一放到列表底部。
  const disableApis = useCallback(
    (apiSlugs) => {
      if (!Array.isArray(apiSlugs) || apiSlugs.length === 0) {
        return Promise.resolve();
      }

      const targetSlugs = cloneStorageValue(apiSlugs);
      return updateSetting((prev) => {
        const apiSlugSet = new Set(targetSlugs);
        const nextApis = getDisplayOrderedApis(prev?.transApis || []).map(
          (api) =>
            apiSlugSet.has(api.apiSlug)
              ? { ...api, isDisabled: true, sortOrder: 999 }
              : api
        );

        return {
          ...prev,
          transApis: normalizeApiOrder(nextApis),
        };
      });
    },
    [updateSetting]
  );

  // 批量启用 API；已启用项保持原状态，刚启用的项回到常规排序区。
  const enableApis = useCallback(
    (apiSlugs) => {
      if (!Array.isArray(apiSlugs) || apiSlugs.length === 0) {
        return Promise.resolve();
      }

      const targetSlugs = cloneStorageValue(apiSlugs);
      return updateSetting((prev) => {
        const apiSlugSet = new Set(targetSlugs);
        const nextApis = getDisplayOrderedApis(prev?.transApis || []).map(
          (api) => {
            if (!apiSlugSet.has(api.apiSlug) || !api.isDisabled) {
              return api;
            }

            return { ...api, isDisabled: false, sortOrder: 0 };
          }
        );

        return {
          ...prev,
          transApis: normalizeApiOrder(nextApis),
        };
      });
    },
    [updateSetting]
  );

  // Sort enabled, non-pinned APIs alphabetically by their visible names.
  const alphaSortApis = useCallback(
    (direction = API_SORT_MODES.ASC) => {
      return updateSetting((prev) => {
        return {
          ...prev,
          transApis: sortApisAlphabetically(prev?.transApis || [], direction),
        };
      });
    },
    [updateSetting]
  );

  const reorderApis = useCallback(
    (activeSlug, overSlug) => {
      if (!activeSlug || !overSlug || activeSlug === overSlug) {
        return Promise.resolve();
      }

      return updateSetting((prev) => {
        const apis = [...(prev?.transApis || [])].sort(
          (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
        );
        const fromIndex = apis.findIndex((api) => api.apiSlug === activeSlug);
        const toIndex = apis.findIndex((api) => api.apiSlug === overSlug);

        if (fromIndex < 0 || toIndex < 0) {
          return prev;
        }

        const nextApis = [...apis];
        const [movedApi] = nextApis.splice(fromIndex, 1);
        nextApis.splice(toIndex, 0, movedApi);

        return {
          ...prev,
          transApis: normalizeApiOrder(nextApis),
        };
      });
    },
    [updateSetting]
  );

  return {
    transApis,
    userApis,
    builtinApis,
    enabledApis,
    aiEnabledApis,
    addApi,
    copyApi,
    deleteApi,
    deleteApis,
    pinApis,
    disableApis,
    enableApis,
    alphaSortApis,
    reorderApis,
  };
}

/**
 * 针对单个具体 API 配置项管理的自定义 Hook
 * @param {string} apiSlug 目标 API 的唯一标识符
 */
export function useApiItem(apiSlug) {
  const { transApis, updateSetting } = useApiState();

  // 获取当前的 API 详情
  const api = useMemo(
    () => transApis.find((a) => a.apiSlug === apiSlug),
    [transApis, apiSlug]
  );

  // 更新当前 API 项的某些属性数据，并防止 Slug 被意外更改
  const update = useCallback(
    (updateData) => {
      const patch = cloneStorageValue(updateData);
      return updateSetting((prev) => ({
        ...prev,
        transApis: (prev?.transApis || []).map((item) =>
          item.apiSlug === apiSlug ? { ...item, ...patch, apiSlug } : item
        ),
      }));
    },
    [apiSlug, updateSetting]
  );

  // Reset provider options while preserving identity, credentials, and list state.
  const reset = useCallback(() => {
    return updateSetting((prev) => ({
      ...prev,
      transApis: (prev?.transApis || []).map((item) => {
        if (item.apiSlug === apiSlug) {
          const defaultApiOpt = cloneStorageValue(
            DEFAULT_API_LIST.find((da) => da.apiType === item.apiType) || {}
          );
          return {
            ...defaultApiOpt,
            apiSlug: item.apiSlug,
            apiName: item.apiName,
            apiType: item.apiType,
            key: item.key,
            isDisabled: Boolean(item.isDisabled),
            sortOrder: item.sortOrder ?? 0,
          };
        }
        return item;
      }),
    }));
  }, [apiSlug, updateSetting]);

  return { api, update, reset };
}

/**
 * 判断翻译服务是否支持模型切换（AI 引擎或 Qwen-MT）。
 * @param {object|null} api
 * @returns {boolean}
 */
export function apiSupportsModel(api) {
  return Boolean(
    api &&
      (API_SPE_TYPES.ai?.has(api.apiType) || api.apiType === OPT_TRANS_QWENMT)
  );
}

/**
 * 去重并裁剪模型 ID 列表，保留原始顺序。
 * @param {Array<string>} values
 * @returns {string[]}
 */
export function uniqueModels(values) {
  const seen = new Set();
  const models = [];
  values.forEach((value) => {
    const model = String(value || "").trim();
    if (!model || seen.has(model)) return;
    seen.add(model);
    models.push(model);
  });
  return models;
}

/**
 * 拉取指定接口的模型目录列表。免密引擎（如 Ollama）无需填写密钥也可获取本地模型目录。
 * @param {object|null} api 当前接口配置
 * @param {object} [options]
 * @param {boolean} [options.enabled=true] 是否启用拉取
 * @param {Function} [options.onError] 错误回调
 * @returns {string[]}
 */
export function useApiModelCatalog(api, { enabled = true, onError } = {}) {
  const [catalogModels, setCatalogModels] = useState([]);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const apiSlug = api?.apiSlug || "";
  const apiType = api?.apiType || "";
  const apiKey = api?.key || "";
  const listUrl = String(api?.url || "").trim();
  const hasRequiredKey = !isMissingRequiredApiKey(api);

  useEffect(() => {
    setCatalogModels([]);
    if (!enabled || !apiType || !listUrl || !hasRequiredKey) {
      return undefined;
    }
    let active = true;
    Promise.resolve(
      fetchModelCatalog({
        apiType,
        modelListUrl: listUrl,
        key: apiKey,
      })
    )
      .then((catalog) => {
        if (!active || !Array.isArray(catalog?.models)) return;
        setCatalogModels(
          catalog.models.filter((model) => typeof model === "string")
        );
      })
      .catch((err) => {
        if (!active) return;
        onErrorRef.current?.(err);
        setCatalogModels([]);
      });
    return () => {
      active = false;
    };
  }, [apiKey, apiSlug, apiType, enabled, hasRequiredKey, listUrl]);

  return catalogModels;
}
