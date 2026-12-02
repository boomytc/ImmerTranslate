import {
  STOKEY_SETTING,
  STOKEY_RULES,
  STOKEY_FAB,
  STOKEY_TRANBOX,
  STOKEY_SYNC,
  DEFAULT_SETTING,
  DEFAULT_RULES,
  DEFAULT_SYNC,
  DEFAULT_TRANBOX_SETTING,
  normalizeApiThinkingSettings,
  KV_SETTING_KEY,
  KV_RULES_KEY,
} from "../config";
import { isExt } from "./client";
import { browser } from "./browser";
import { kissLog } from "./log";
import { debounce } from "./utils";
import { publishStorageWrite } from "./storageEvents";
import { withStorageLock } from "./storageCoordination";
import { cloneStorageValue, isSameStorageValue } from "./storageEquality";
import { normalizeFabConfig } from "../config/fab";

const SYNC_KEYS = {
  [STOKEY_SETTING]: KV_SETTING_KEY,
  [STOKEY_RULES]: KV_RULES_KEY,
};
const EDIT_DEFAULTS = {
  [STOKEY_SETTING]: DEFAULT_SETTING,
  [STOKEY_RULES]: DEFAULT_RULES,
  [STOKEY_SYNC]: DEFAULT_SYNC,
  [STOKEY_FAB]: {},
  [STOKEY_TRANBOX]: {},
};
const DESTINATION_FIELDS = [
  "syncType",
  "syncUrl",
  "syncUser",
  "syncKey",
  "syncEncryptKey",
];

/** Update metadata under the same boundary as related business writes. */
export function updateSyncState(updater, options) {
  return withTransaction((transaction) =>
    transaction.updateSyncState(updater, options)
  );
}

const toFiniteNonNeg = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;

const toPositiveFinite = (value) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

function mergeSyncMetaEntry(a, b) {
  const m1 = a && typeof a === "object" ? a : null;
  const m2 = b && typeof b === "object" ? b : null;
  if (!m1 && !m2) return { updateAt: 0, syncAt: 0 };
  const u1 = toFiniteNonNeg(m1?.updateAt);
  const u2 = toFiniteNonNeg(m2?.updateAt);
  const s1 = toFiniteNonNeg(m1?.syncAt);
  const s2 = toFiniteNonNeg(m2?.syncAt);
  const f1 = toPositiveFinite(m1?.firstAttemptAt);
  const f2 = toPositiveFinite(m2?.firstAttemptAt);
  const firstAttemptAt = f1 && f2 ? Math.min(f1, f2) : f1 || f2;
  let pendingUpload = false;
  if (u1 > u2) {
    pendingUpload = Boolean(m1?.pendingUpload);
  } else if (u2 > u1) {
    pendingUpload = Boolean(m2?.pendingUpload);
  } else if (s1 > s2) {
    pendingUpload = Boolean(m1?.pendingUpload);
  } else if (s2 > s1) {
    pendingUpload = Boolean(m2?.pendingUpload);
  } else {
    pendingUpload = Boolean(m1?.pendingUpload || m2?.pendingUpload);
  }

  const merged = {
    updateAt: Math.max(u1, u2),
    syncAt: Math.max(s1, s2),
  };
  if (firstAttemptAt && (merged.syncAt === 0 || pendingUpload)) {
    merged.firstAttemptAt = firstAttemptAt;
  }
  if (pendingUpload) merged.pendingUpload = true;
  return merged;
}

function preserveNewerSyncMeta(current, incoming) {
  const keys = new Set([
    ...Object.keys(current || {}),
    ...Object.keys(incoming || {}),
  ]);
  const merged = {};
  for (const key of keys) {
    merged[key] = mergeSyncMetaEntry(current?.[key], incoming?.[key]);
  }
  return merged;
}

/**
 * 跨平台存储底层读取操作。
 * @param {string} key 键名
 * @returns {Promise<string|null>} 读取到的原始字符串数据
 */
async function rawGet(key) {
  if (isExt) {
    const val = await browser.storage.local.get([key]);
    return val[key];
  }
  return window.localStorage.getItem(key);
}

async function rawGetMany(keys) {
  const unique = [...new Set(keys)];
  if (!unique.length) return {};
  if (isExt) {
    return (await browser.storage.local.get(unique)) || {};
  }
  const result = {};
  for (const key of unique) {
    result[key] = window.localStorage.getItem(key);
  }
  return result;
}

/**
 * 写入序列化后的对象数据。
 * @param {string} key 键名
 * @param {Object|Array} obj 待存入 of JS 对象或数组
 */
async function setObj(key, obj) {
  return withTransaction(async (transaction) => {
    if (key === STOKEY_SYNC) {
      const current = await transaction.getObj(key);
      return transaction.setObj(key, {
        ...obj,
        syncMeta: preserveNewerSyncMeta(current?.syncMeta, obj?.syncMeta),
      });
    }
    await transaction.setObj(key, obj);
  });
}

/**
 * 尝试写入默认对象数据。仅在当前键名不存在任何值时才会触发写入。
 * @param {string} key 键名
 * @param {Object|Array} obj 默认值对象
 */
async function trySetObj(key, obj) {
  return withTransaction(async (transaction) => {
    if ((await transaction.getObj(key)) === null)
      await transaction.setObj(key, obj);
  });
}

/**
 * 读取并自动反序列化 JSON 字符串为 JS 对象。
 * @param {string} key 键名
 * @returns {Promise<Object|Array|null>} 返回反序列化后的数据，发生解析错误或为空时返回 null
 */
function parseStoredValue(val, key) {
  if (val === null || val === undefined) return null;
  try {
    return JSON.parse(val);
  } catch (err) {
    kissLog("parse json in storage err: ", key);
  }
  return null;
}

async function getObj(key) {
  return parseStoredValue(await rawGet(key), key);
}

/** Read and parse keys without the write lock. Extension reads share one get. */
async function readStoredObjects(keys) {
  const unique = [...new Set(keys)];
  if (isExt) {
    const stored = await browser.storage.local.get(unique);
    return Object.fromEntries(
      unique.map((key) => [key, parseStoredValue(stored?.[key], key)])
    );
  }
  const stored = {};
  for (const key of unique) {
    stored[key] = parseStoredValue(await rawGet(key), key);
  }
  return stored;
}

const get = rawGet;

async function set(key, value) {
  return withStorageLock(async (coordinator) => {
    await coordinator.commit([{ key, value, previous: await rawGet(key) }]);
  });
}

async function del(key) {
  return withTransaction((transaction) => transaction.del(key));
}

function serializeStorageValue(value) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError("Storage values must be JSON-serializable");
  }
  return serialized;
}

/** Stage writes, compensate failures, and notify only after persistence succeeds. */
export function withTransaction(operation) {
  return withStorageLock(async (coordinator) => {
    const writes = new Map();
    const originals = new Map();
    const readMany = async (keys) => {
      const missing = [];
      for (const key of keys) {
        if (!writes.has(key) && !originals.has(key)) missing.push(key);
      }
      if (missing.length) {
        const rawMap = await rawGetMany(missing);
        for (const key of missing) {
          const raw = rawMap[key];
          originals.set(key, { raw, parsed: parseStoredValue(raw, key) });
        }
      }
      const result = {};
      for (const key of keys) {
        result[key] = writes.has(key)
          ? writes.get(key).value
          : originals.get(key).parsed;
      }
      return result;
    };
    const read = async (key) => {
      if (writes.has(key)) return writes.get(key).value;
      if (!originals.has(key)) {
        const raw = await rawGet(key);
        originals.set(key, { raw, parsed: parseStoredValue(raw, key) });
      }
      return originals.get(key).parsed;
    };
    const stage = async (key, value, remove = false, options = {}) => {
      let serialized = remove ? null : serializeStorageValue(value);
      const current =
        (await read(key)) ??
        (key === STOKEY_SYNC && (options.syncStateUpdate || options.userEdit)
          ? DEFAULT_SYNC
          : null);
      if (key === STOKEY_SYNC && value && current) {
        const destinationChanged = DESTINATION_FIELDS.some(
          (field) => current[field] !== value[field]
        );
        const revision = current.destinationRevision || 0;
        const { destinationRevision: _ignoredRev, ...cleanValue } = value;
        value = {
          ...cleanValue,
          ...(current.destinationRevision !== undefined ||
          (destinationChanged && !options.preserveDestination)
            ? {
                destinationRevision:
                  revision +
                  (destinationChanged && !options.preserveDestination ? 1 : 0),
              }
            : {}),
          ...(destinationChanged && !options.preserveDestination
            ? { syncMeta: {} }
            : {}),
        };
        serialized = serializeStorageValue(value);
      }
      writes.set(key, { value, remove, serialized });
      return value;
    };
    const transaction = {
      getObj: read,
      getObjs: readMany,
      setObj: (key, value) => stage(key, value),
      discard: (key) => writes.delete(key),
      del: (key) => stage(key, null, true),
      saveEdit: (key, valueOrFn, syncKey = SYNC_KEYS[key], options = {}) =>
        stageEdit(transaction, stage, key, valueOrFn, syncKey, options),
      updateSyncState: async (updater, { preserveDestination } = {}) => {
        const current = (await read(STOKEY_SYNC)) ?? DEFAULT_SYNC;
        const next = await updater(current, transaction);
        if (next === undefined) return current;
        return stage(STOKEY_SYNC, next, false, {
          preserveDestination,
          syncStateUpdate: true,
        });
      },
    };
    const result = await operation(transaction);
    if (!writes.size) return result;
    const missingRawKeys = [...writes.keys()].filter(
      (key) => !originals.has(key)
    );
    if (missingRawKeys.length) {
      const rawMap = await rawGetMany(missingRawKeys);
      for (const key of missingRawKeys) {
        const raw = rawMap[key];
        originals.set(key, { raw, parsed: parseStoredValue(raw, key) });
      }
    }
    const entries = [...writes].map(([key, { serialized }]) => ({
      key,
      previous: originals.get(key)?.raw,
      value: serialized,
    }));
    await coordinator.commit(entries);
    for (const [key, { value }] of writes) {
      publishStorageWrite(key, value, key === STOKEY_SYNC);
    }
    return result;
  }).catch((error) => {
    error.storageOutcome ||= "not-committed";
    throw error;
  });
}

/** Stage a pure edit and its metadata without acquiring another lock. */
async function stageEdit(
  transaction,
  stage,
  key,
  valueOrFn,
  syncKey,
  options = {}
) {
  const {
    timestamp = Date.now(),
    defaultValue = EDIT_DEFAULTS[key],
    _captured = false,
  } = options;
  const captured =
    typeof valueOrFn === "function" || _captured
      ? valueOrFn
      : cloneStorageValue(valueOrFn);
  const keysToFetch =
    syncKey && key !== STOKEY_SYNC ? [key, STOKEY_SYNC] : [key];
  const fetched = await transaction.getObjs(keysToFetch);
  const storedPrevious = fetched[key];
  const previous =
    storedPrevious ??
    (_captured ? defaultValue : cloneStorageValue(defaultValue));
  const computed =
    typeof captured === "function"
      ? captured(cloneStorageValue(previous))
      : captured;
  if (computed && typeof computed.then === "function") {
    void Promise.resolve(computed).catch(() => {});
    throw new TypeError("Storage edit updaters must be synchronous");
  }
  serializeStorageValue(computed);
  let value = cloneStorageValue(computed);
  const current =
    key === STOKEY_SYNC
      ? previous
      : syncKey
        ? (fetched[STOKEY_SYNC] ?? DEFAULT_SYNC)
        : undefined;
  const meta = current?.syncMeta?.[syncKey] || {};
  if (key === STOKEY_SYNC && value) {
    // Configuration edits cannot restore stale metadata or choose a revision.
    const { destinationRevision, ...configuration } = value;
    value = {
      ...configuration,
      ...(current?.syncMeta !== undefined || value.syncMeta !== undefined
        ? { syncMeta: cloneStorageValue(current?.syncMeta || {}) }
        : {}),
      ...(current?.destinationRevision !== undefined
        ? { destinationRevision: current.destinationRevision }
        : {}),
    };
  }
  if (isSameStorageValue(previous, value))
    return {
      value: cloneStorageValue(previous),
      changed: false,
      updateAt: meta.updateAt || 0,
    };
  value = await stage(key, value, false, { userEdit: true });
  let updateAt = meta.updateAt || 0;
  if (syncKey) {
    updateAt = Math.max(timestamp, updateAt + 1);
    await transaction.updateSyncState(() => ({
      ...current,
      syncMeta: {
        ...current.syncMeta,
        [syncKey]: {
          ...meta,
          updateAt,
          ...(meta.firstAttemptAt ? { pendingUpload: true } : {}),
        },
      },
    }));
  }
  return { value: cloneStorageValue(value), changed: true, updateAt };
}

/** Keep an edit and its timestamp in the same ordered write operation. */
export function saveEdit(
  key,
  valueOrFn,
  syncKey = SYNC_KEYS[key],
  options = {}
) {
  const captured =
    typeof valueOrFn === "function" ? valueOrFn : cloneStorageValue(valueOrFn);
  const capturedOptions = {
    ...options,
    timestamp: options.timestamp ?? Date.now(),
    _captured: true,
    ...(options.defaultValue !== undefined
      ? { defaultValue: cloneStorageValue(options.defaultValue) }
      : {}),
  };
  return withTransaction((transaction) =>
    transaction.saveEdit(key, captured, syncKey, capturedOptions)
  );
}

/** Read business data and sync settings within the page's write boundary. */
export function readSyncSnapshot(storageKey) {
  return withTransaction(async (transaction) => {
    const batch = await transaction.getObjs([storageKey, STOKEY_SYNC]);
    const rawValue = batch[storageKey];
    const syncConfig = batch[STOKEY_SYNC] || DEFAULT_SYNC;
    const value =
      storageKey === STOKEY_SETTING
        ? normalizeStoredSetting(rawValue)
        : storageKey === STOKEY_RULES
          ? rawValue || DEFAULT_RULES
          : rawValue;
    return { value, syncConfig };
  });
}

/**
 * 局部合并并更新已存的对象数据。
 * REVIEW: 该方法采用 ES6 属性展开符进行浅拷贝合并。若原对象含有较深的嵌套子结构，
 * 在调用此方法更新子结构时需要调用者自行处理好深度合并，否则会导致深层字段丢失。
 * @param {string} key 键名
 * @param {Object} obj 待合并的数据切片
 */
async function putObj(key, obj) {
  return withTransaction(async (transaction) => {
    const cur = (await transaction.getObj(key)) ?? {};
    await transaction.setObj(key, { ...cur, ...obj });
  });
}

/**
 * 对外暴露的底层通用 storage 接口封装
 */
export const storage = {
  get,
  set,
  del,
  setObj,
  trySetObj,
  getObj,
  readStoredObjects,
  putObj,
  withTransaction,
  saveEdit,
  readSyncSnapshot,
};

// --- 应用设置 (Settings) 数据存取 ---
export const getSetting = () => getObj(STOKEY_SETTING);
const mergeSettingWithDefault = (setting) => {
  const mergedSetting = {
    ...DEFAULT_SETTING,
    ...(setting || {}),
    tranboxSetting: {
      ...DEFAULT_TRANBOX_SETTING,
      ...(setting?.tranboxSetting || {}),
    },
    version: setting?.version ?? DEFAULT_SETTING.version,
  };

  // 设置读取时只在内存中归一化一次，避免每次请求重复解析模型能力。
  return {
    ...mergedSetting,
    transApis: normalizeApiThinkingSettings(mergedSetting.transApis),
  };
};

export const normalizeStoredSetting = (rawSetting) =>
  mergeSettingWithDefault(rawSetting);
export const getSettingWithDefault = async () =>
  normalizeStoredSetting(await getSetting());

// --- 用户翻译规则 (Rules) 数据存取 ---
export const getRules = () => getObj(STOKEY_RULES);
export const getRulesWithDefault = async () =>
  (await getRules()) || DEFAULT_RULES;

// --- 悬浮球 (Fab Button) 位置及偏好存取 ---
export const getFab = () => getObj(STOKEY_FAB);
export const getFabWithDefault = async () =>
  normalizeFabConfig((await getFab()) || {});
export const putFab = (obj) => putObj(STOKEY_FAB, obj);

// --- 交互翻译框 (TranBox UI) 位置与大小存取 ---
export const getTranBox = () => getObj(STOKEY_TRANBOX);
export const putTranBox = (obj) => putObj(STOKEY_TRANBOX, obj);
// 节流处理高频更新的 TranBox 位置写入
export const debouncePutTranBox = debounce((obj) => {
  putTranBox(obj).catch((err) => {
    kissLog("put tranbox error", err);
  });
}, 300);

// --- 云同步元数据 (Sync Settings & Timestamps) 存取 ---
export const getSync = () => getObj(STOKEY_SYNC);
export const getSyncWithDefault = async () => (await getSync()) || DEFAULT_SYNC;
export const putSync = (obj, options) =>
  updateSyncState((current) => {
    if (
      options?.expectedDestinationRevision !== undefined &&
      (current.destinationRevision || 0) !== options.expectedDestinationRevision
    ) {
      throw new Error("Sync destination changed during the request");
    }
    if (
      options?.expectedSyncEncryptKey !== undefined &&
      (current.syncEncryptKey || "") !== options.expectedSyncEncryptKey
    ) {
      throw new Error("Sync destination changed during the request");
    }
    return {
      ...current,
      ...obj,
      ...(obj.syncMeta
        ? {
            syncMeta: preserveNewerSyncMeta(current.syncMeta, obj.syncMeta),
          }
        : {}),
    };
  }, options);

/**
 * 首次加载或升级时，尝试向本地写入系统默认初始数据。
 * @param {string} uiLang 系统的默认语言设置
 */
export const tryInitDefaultData = async (uiLang) => {
  try {
    await trySetObj(STOKEY_SETTING, { ...DEFAULT_SETTING, uiLang });
    await trySetObj(STOKEY_RULES, DEFAULT_RULES);
    await trySetObj(STOKEY_SYNC, DEFAULT_SYNC);
  } catch (err) {
    kissLog("init default", err);
  }
};
