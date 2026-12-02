import {
  APP_LCNAME,
  KV_SETTING_KEY,
  KV_RULES_KEY,
  OPT_SYNCTYPE_WEBDAV,
  OPT_SYNCTYPE_GIST,
  STOKEY_SETTING,
  STOKEY_RULES,
} from "../config";
import {
  getSyncWithDefault,
  putSync,
  updateSyncState,
  storage,
} from "./storage";
import {
  apiCreateGist,
  apiListGists,
  apiGetGist,
  apiUpdateGistFile,
  apiFetchText,
} from "../apis";
import { createClient, getPatcher } from "webdav";
import { fetchPatcher } from "./fetch";
import { kissLog } from "./log";
import { encryptSyncValue, decryptSyncValue } from "./syncCrypto";
import { checkRules } from "./rules";
import { isSameStorageValue } from "./storageEquality";
import {
  enqueueStorageSync,
  enqueueStorageWrite,
  findStorageState,
} from "./storageState";

let webdavRequestPatched = false;
const GIST_SYNC_DESCRIPTION = "kiss translator sync files";

/**
 * 确保 WebDAV 库的 request 通道只被补丁一次。
 *
 * @returns {void}
 */
const ensureWebdavRequestPatched = () => {
  if (webdavRequestPatched) return;
  webdavRequestPatched = true;

  // WebDAV 同步只在实际使用前安装补丁，避免模块导入时产生隐式全局副作用。
  getPatcher().patch("request", (opts) => {
    return fetchPatcher(opts.url, {
      method: opts.method,
      headers: opts.headers,
      body: opts.data,
    });
  });
};

/**
 * 使用 WebDAV 同步规则或设置数据。
 * @param {Object} data 待同步的数据结构
 * @param {string} data.key 数据保存的唯一键值名 (如 setting/rules)
 * @param {string} data.value 数据序列化后的字符串
 * @param {number} data.updateAt 本地最后更新时间戳
 * @param {Object} params WebDAV 连接参数
 * @param {string} params.syncUrl 云端 WebDAV 地址
 * @param {string} params.syncUser 账号用户名
 * @param {string} params.syncKey 账号密码或应用授权码
 * @returns {Promise<Object>} 返回最终云端与本地同步判定后的最新数据对象
 */
const isValidRemoteUpdateAt = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const parseRemotePayload = (text) => {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid remote sync payload");
  }
  return parsed;
};

const syncByWebdav = async (
  data,
  { syncUrl, syncUser, syncKey },
  { forceWrite = false, readOnly = false, getUploadData } = {}
) => {
  ensureWebdavRequestPatched();

  const client = createClient(syncUrl, {
    username: syncUser,
    password: syncKey,
  });
  const pathname = `/${APP_LCNAME}`;
  const filename = `/${APP_LCNAME}/${data.key}`;

  // 1. 若云端应用根目录不存在，只读探针直接返回 null，常规写入才创建文件夹
  const dirExists = await client.exists(pathname);
  if (dirExists === false) {
    if (readOnly) return null;
    await client.createDirectory(pathname);
  }

  // 2. 若云端文件已存在，则读取云端内容，对比 updateAt 时间戳以决定“谁覆盖谁”
  const isExist = dirExists !== false && (await client.exists(filename));
  if (readOnly) {
    if (!isExist) return null;
    const cont = await client.getFileContents(filename, { format: "text" });
    return parseRemotePayload(cont);
  }
  if (isExist && !forceWrite) {
    const cont = await client.getFileContents(filename, { format: "text" });
    const webData = parseRemotePayload(cont);
    if (!isValidRemoteUpdateAt(webData.updateAt)) {
      throw new Error("Invalid remote sync timestamp");
    }

    // REVIEW: 纯时间戳机制。若云端数据版本更新或与本地一致，则放弃本地上传，返回云端数据以更新本地
    if (webData.updateAt >= data.updateAt) {
      return webData;
    }
  }

  // 3. 若云端没有该文件或本地数据更新，则把本地最新数据上传覆盖云端文件
  const payload = getUploadData ? await getUploadData(!isExist) : data;
  await client.putFileContents(filename, JSON.stringify(payload, null, 2));
  return payload;
};

export const getGistId = (input = "") => {
  const value = input.trim();
  if (!value) return "";

  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  } catch {
    return value;
  }
};

const findGistByDescription = async (syncKey) => {
  const gists = await apiListGists(syncKey);
  return gists
    .filter((gist) => gist.description === GIST_SYNC_DESCRIPTION)
    .sort((a, b) => {
      const timeA = Date.parse(a.updated_at || a.created_at || 0);
      const timeB = Date.parse(b.updated_at || b.created_at || 0);
      return timeB - timeA;
    })[0];
};

const syncByGist = async (
  data,
  { syncUrl, syncKey, destinationRevision = 0 },
  { forceWrite = false, readOnly = false, getUploadData } = {}
) => {
  let gistId = getGistId(syncUrl);
  const filename = data.key;

  if (!gistId) {
    const existingGist = await findGistByDescription(syncKey);
    if (existingGist?.id) {
      gistId = existingGist.id;
      await putSync(
        { syncUrl: gistId },
        {
          preserveDestination: true,
          expectedDestinationRevision: destinationRevision,
        }
      );
    }
  }

  if (!gistId) {
    if (readOnly) return null;
    const payload = getUploadData ? await getUploadData(true) : data;
    const gist = await apiCreateGist(
      syncKey,
      {
        key: filename,
        content: JSON.stringify(payload, null, 2),
      },
      GIST_SYNC_DESCRIPTION
    );
    await putSync(
      { syncUrl: gist.id },
      {
        preserveDestination: true,
        expectedDestinationRevision: destinationRevision,
      }
    );
    return payload;
  }

  const gist = await apiGetGist(gistId, syncKey);
  const file = gist.files?.[filename];
  if (readOnly) {
    if (!file) return null;
    const fileContent =
      file.truncated || !file.content
        ? await apiFetchText(file.raw_url)
        : file.content;
    return parseRemotePayload(fileContent);
  }
  if (file && !forceWrite) {
    const fileContent =
      file.truncated || !file.content
        ? await apiFetchText(file.raw_url)
        : file.content;
    const gistData = parseRemotePayload(fileContent);
    if (!isValidRemoteUpdateAt(gistData.updateAt)) {
      throw new Error("Invalid remote sync timestamp");
    }
    if (gistData.updateAt >= data.updateAt) {
      return gistData;
    }
  }

  const payload = getUploadData ? await getUploadData(!file) : data;
  await apiUpdateGistFile(
    gistId,
    syncKey,
    filename,
    JSON.stringify(payload, null, 2)
  );
  return payload;
};

/**
 * 将同步包的业务 value 加密，保留 key/updateAt 用于远端文件定位与冲突判断。
 * @param {Object} data 同步包
 * @param {string} syncEncryptKey 同步加密口令
 * @returns {Promise<Object>}
 */
const encryptSyncData = async (data, syncEncryptKey) => ({
  ...data,
  value: await encryptSyncValue(data.value, syncEncryptKey),
});

/**
 * 解密同步包中的 value。
 * @param {Object} data 远端返回的同步包
 * @param {string} syncEncryptKey 同步加密口令
 * @returns {Promise<Object>}
 */
const decryptSyncData = async (data, syncEncryptKey) => {
  const { value } = await decryptSyncValue(data.value, syncEncryptKey);
  return {
    ...data,
    value,
  };
};

/**
 * 按同步类型分发到 WebDAV 或 Gist。
 * 已保存的其他同步类型保持原值，这里直接拒绝，不改写本地配置。
 * options.forceWrite 用于跳过远端时间戳比较。
 */
const syncByType = async (syncType, data, args, options) => {
  if (syncType === OPT_SYNCTYPE_WEBDAV) {
    return syncByWebdav(data, args, options);
  }
  if (syncType === OPT_SYNCTYPE_GIST) {
    return syncByGist(data, args, options);
  }
  throw new Error(`unsupported sync type: ${syncType}`);
};

const isSameRotationConfig = (current, expected) => {
  if (!current || !expected) return false;
  if (
    (current.destinationRevision || 0) !== (expected.destinationRevision || 0)
  ) {
    return false;
  }
  if ((current.syncEncryptKey || "") !== (expected.syncEncryptKey || "")) {
    return false;
  }
  if (
    current.syncType !== expected.syncType ||
    (current.syncUser || "") !== (expected.syncUser || "") ||
    (current.syncKey || "") !== (expected.syncKey || "")
  ) {
    return false;
  }
  if (expected.syncUrl && current.syncUrl !== expected.syncUrl) {
    return false;
  }
  return true;
};

/**
 * 修改同步加密口令时强制用指定口令回写某一类个人同步数据。
 *
 * @param {string} key 同步文件键名
 * @param {string} storageKey 本地存储键名
 * @param {string} syncEncryptKey 新同步加密口令
 * @param {Object} [expectedSyncConfig] 口令轮换开始时的同步配置快照
 * @returns {Promise<void>}
 */
const forceSyncDataWithEncryptKey = async (
  key,
  storageKey,
  syncEncryptKey,
  expectedSyncConfig
) => {
  const snapshot = await enqueueStorageWrite(storageKey, () =>
    storage.readSyncSnapshot(storageKey)
  );
  const { value, syncConfig } = snapshot;
  const {
    syncType,
    syncUrl,
    syncUser,
    syncKey,
    syncMeta = {},
    destinationRevision = 0,
  } = syncConfig || {};

  if (
    expectedSyncConfig &&
    !isSameRotationConfig(syncConfig, expectedSyncConfig)
  ) {
    throw new Error("Sync destination changed during the request");
  }

  if (
    !syncKey ||
    !syncEncryptKey ||
    (syncType !== OPT_SYNCTYPE_GIST && !syncUrl) ||
    (syncType === OPT_SYNCTYPE_WEBDAV && !syncUser)
  ) {
    throw new Error("sync setting is incomplete");
  }

  const originalKeyMeta = { ...(syncMeta[key] || {}) };
  // 口令轮换会改变密文内容，必须提升 updateAt 让其他设备感知新版本。
  const updateAt = Math.max(Date.now(), (originalKeyMeta.updateAt || 0) + 1);
  const args = {
    syncUrl,
    syncUser,
    syncKey,
    destinationRevision,
  };
  const data = await encryptSyncData(
    {
      key,
      value: JSON.stringify(value),
      updateAt,
    },
    syncEncryptKey
  );

  const res = await syncByType(syncType, data, args, { forceWrite: true });
  if (!res) {
    throw new Error(`sync data got err: ${key}`);
  }

  let committed = false;
  await updateSyncState(
    (current) => {
      if (
        expectedSyncConfig &&
        !isSameRotationConfig(current, expectedSyncConfig)
      ) {
        return undefined;
      }
      if ((current.destinationRevision || 0) !== destinationRevision) {
        return undefined;
      }
      committed = true;
      const currentKeyMeta = current.syncMeta?.[key] || {};
      const concurrentEdit =
        (currentKeyMeta.updateAt || 0) !== (originalKeyMeta.updateAt || 0);
      return {
        ...current,
        syncMeta: {
          ...current.syncMeta,
          [key]: concurrentEdit
            ? {
                ...currentKeyMeta,
                updateAt: Math.max(currentKeyMeta.updateAt || 0, updateAt + 1),
                syncAt: Date.now(),
                pendingUpload: true,
              }
            : {
                updateAt,
                syncAt: Date.now(),
              },
        },
      };
    },
    { preserveDestination: true }
  );
  if (!committed) {
    throw new Error("Sync destination changed during the request");
  }
};

/**
 * 核心同步调度器。根据配置的 syncType（WebDAV / Gist）执行对应的网络同步，
 * 并依据“最新修改时间戳”双向更新本地 Storage 与云端。
 * @param {string} key 存储键值 (如 KV_SETTING_KEY, KV_RULES_KEY)
 * @param {*} value 本地最新的状态数据值
 * @returns {Promise<{value: *, isNew: boolean}|undefined>}
 *          value: 最终判定采用的最新数据值，isNew: 标识该数据是否比本地之前的数据新
 */
export const syncData = async (
  key,
  value,
  {
    syncEncryptKey: syncEncryptKeyOverride,
    forceRemoteRead = false,
    persistMeta = true,
    deferCommit = false,
    isRequestCurrent = () => true,
    syncConfig,
  } = {}
) => {
  // 获取同步服务配置
  const {
    syncType,
    syncUrl,
    syncUser,
    syncKey,
    syncEncryptKey: savedSyncEncryptKey,
    syncMeta = {},
    destinationRevision = 0,
  } = syncConfig || (await getSyncWithDefault());

  if (!isRequestCurrent()) return;

  const syncEncryptKey = syncEncryptKeyOverride ?? savedSyncEncryptKey;

  // 若未填写必要的同步参数，则直接退出不报错
  if (
    !syncKey ||
    !syncEncryptKey ||
    (syncType !== OPT_SYNCTYPE_GIST && !syncUrl) ||
    (syncType === OPT_SYNCTYPE_WEBDAV && !syncUser)
  ) {
    return;
  }

  const originalMeta = { ...(syncMeta[key] || {}) };
  const localUpdateAt = isValidRemoteUpdateAt(originalMeta.updateAt)
    ? originalMeta.updateAt
    : 0;
  const syncAt = isValidRemoteUpdateAt(originalMeta.syncAt)
    ? originalMeta.syncAt
    : 0;
  const isFirstSync = syncAt === 0;
  let updateAt = localUpdateAt;
  if (isFirstSync && !originalMeta.pendingUpload) {
    updateAt = 0; // 若从未同步过，将更新时间置 0 以触发首次拉取云端
  }

  const serializedValue = JSON.stringify(value);
  const data = {
    key,
    value: serializedValue,
    // 修改口令时必须先读取远端密文，不能因为本地元数据较新而覆盖它。
    updateAt: forceRemoteRead ? 0 : updateAt,
  };
  const args = {
    syncUrl,
    syncUser,
    syncKey,
    destinationRevision,
  };

  if (!isRequestCurrent()) return;

  if (isFirstSync && persistMeta && !forceRemoteRead) {
    let currentDestination = false;
    await updateSyncState((current) => {
      if ((current.destinationRevision || 0) !== destinationRevision) return;
      currentDestination = true;
      const meta = current.syncMeta?.[key] || {};
      if (meta.firstAttemptAt || meta.syncAt) return;
      return {
        ...current,
        syncMeta: {
          ...current.syncMeta,
          [key]: { ...meta, firstAttemptAt: Date.now() },
        },
      };
    });
    if (!currentDestination || !isRequestCurrent()) return;
  }

  // 根据同步类型执行不同的同步方法
  const storageKey = {
    [KV_SETTING_KEY]: STOKEY_SETTING,
    [KV_RULES_KEY]: STOKEY_RULES,
  }[key];
  if (isFirstSync && originalMeta.pendingUpload && !forceRemoteRead) {
    // A failed first attempt preserves edits, but does not prove that this
    // passphrase can read the existing backup. Validate read-only before replacing it.
    const backup = await syncByType(syncType, data, args, { readOnly: true });
    if (backup) {
      const verified = await decryptSyncData(backup, syncEncryptKey);
      JSON.parse(verified.value);
    }

    const currentConfig = await getSyncWithDefault();
    if (
      !isRequestCurrent() ||
      (currentConfig.destinationRevision || 0) !== destinationRevision ||
      currentConfig.syncEncryptKey !== savedSyncEncryptKey
    ) {
      return;
    }
    // Gist discovery may have filled the URL during the validation request.
    if (syncType === OPT_SYNCTYPE_GIST && !args.syncUrl) {
      args.syncUrl = currentConfig.syncUrl;
    }
  }

  // 延迟到真正需要上传时才执行 PBKDF2 加密，拉取远端时省去一次完整加密，
  // 上传成功时也无需再对刚加密的本地数据解密。
  let uploadedPayload = null;
  let uploadedUpdateAt = data.updateAt;
  const getUploadData = async (remoteMissing) => {
    uploadedUpdateAt =
      remoteMissing && isFirstSync && data.updateAt === 0
        ? localUpdateAt || Date.now()
        : data.updateAt;
    uploadedPayload = await encryptSyncData(
      { key, value: serializedValue, updateAt: uploadedUpdateAt },
      syncEncryptKey
    );
    return uploadedPayload;
  };

  let remoteRes;
  let remoteMissingOnReadOnly = false;
  if (forceRemoteRead) {
    remoteRes = await syncByType(syncType, data, args, { readOnly: true });
    if (!remoteRes) {
      remoteMissingOnReadOnly = true;
    }
  } else {
    remoteRes = await syncByType(syncType, data, args, { getUploadData });
  }

  if (!remoteRes && !remoteMissingOnReadOnly) {
    throw new Error(`sync data got err: ${key}`);
  }

  const isUploaded = Boolean(uploadedPayload && remoteRes === uploadedPayload);
  let res;
  let newVal;
  if (remoteMissingOnReadOnly) {
    res = { key, value: serializedValue, updateAt: localUpdateAt };
    newVal = value;
  } else if (isUploaded) {
    res = { key, value: serializedValue, updateAt: uploadedUpdateAt };
    newVal = value;
  } else {
    if (!isValidRemoteUpdateAt(remoteRes.updateAt)) {
      throw new Error("Invalid remote sync timestamp");
    }
    res = await decryptSyncData(remoteRes, syncEncryptKey);
    newVal = JSON.parse(res.value);
  }
  // 首次同步时本地与远端时间戳可能同为 0；此时结构内容不同仍需应用远端数据。
  const isNew =
    !remoteMissingOnReadOnly &&
    !isUploaded &&
    (res.updateAt > updateAt ||
      (isFirstSync &&
        res.updateAt === updateAt &&
        !isSameStorageValue(newVal, value)));

  // A deferred consumer accepts the value and its metadata under one guard.
  // Never hold this metadata queue while waiting for another controller queue.
  const commit = async ({
    applyValue = async () => {},
    isCurrent = () => true,
    onCheckDestination,
    shouldRetry = () => false,
    getRetryTimestamp = () => 0,
  } = {}) => {
    let accepted = false;
    const retryState = (current) =>
      persistMeta && shouldRetry()
        ? {
            ...current,
            syncMeta: {
              ...current.syncMeta,
              [key]: {
                ...current.syncMeta?.[key],
                updateAt: Math.max(
                  current.syncMeta?.[key]?.updateAt || 0,
                  getRetryTimestamp()
                ),
                pendingUpload: true,
              },
            },
          }
        : undefined;
    await updateSyncState(async (current, transaction) => {
      const destinationValid = onCheckDestination
        ? onCheckDestination(current)
        : (current.destinationRevision || 0) === destinationRevision;
      if (!destinationValid) return undefined;
      const currentMeta = current.syncMeta?.[key] || {};
      if (
        !isCurrent() ||
        (currentMeta.updateAt || 0) !== (originalMeta.updateAt || 0) ||
        (currentMeta.syncAt || 0) !== (originalMeta.syncAt || 0) ||
        !!currentMeta.pendingUpload !== !!originalMeta.pendingUpload
      ) {
        return retryState(current);
      }
      await applyValue(transaction);
      if (!isCurrent()) {
        transaction.discard(storageKey);
        return retryState(current);
      }
      accepted = true;
      if (!persistMeta || remoteMissingOnReadOnly) return undefined;
      return {
        ...current,
        syncMeta: {
          ...current.syncMeta,
          [key]: { updateAt: res.updateAt, syncAt: Date.now() },
        },
      };
    });
    return accepted;
  };
  const result = { value: newVal, isNew };
  if (deferCommit) return { ...result, commit };
  if (!(await commit())) return { value, isNew: false };
  return result;
};

export function normalizeRemoteSyncValue(storageKey, value) {
  if (storageKey === STOKEY_RULES) {
    return checkRules(value, { ensureGlobal: true });
  }
  if (storageKey === STOKEY_SETTING) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Invalid synced setting data");
    }
    return value;
  }
  return value;
}

async function syncStoredValueUnlocked(key, storageKey, options = {}) {
  let originalState;
  let originalEditVersion;
  let originalCommittedVersion;
  let value;
  let result;
  let requestConfig;
  const hasNewEdit = () => {
    const currentState = findStorageState(storageKey);
    return (
      (originalState && originalState.editVersion !== originalEditVersion) ||
      (currentState && currentState !== originalState && currentState.dirty)
    );
  };
  const hasCommittedEdit = () => {
    const currentState = findStorageState(storageKey);
    return (
      (originalState &&
        originalState.committedEditVersion !== originalCommittedVersion) ||
      (currentState && currentState !== originalState && currentState.dirty)
    );
  };
  const isCurrent = () => {
    const currentState = findStorageState(storageKey);
    return (
      !hasNewEdit() &&
      !currentState?.hasPendingEdits &&
      !currentState?.isRecovering
    );
  };
  do {
    originalState = findStorageState(storageKey);
    originalEditVersion = originalState?.editVersion;
    originalCommittedVersion = originalState?.committedEditVersion;
    const request = await enqueueStorageWrite(storageKey, () =>
      storage.readSyncSnapshot(storageKey)
    );
    value = request.value;
    requestConfig = request.syncConfig;
    if (hasNewEdit()) continue;
    result = await syncData(key, value, {
      ...options,
      deferCommit: true,
      isRequestCurrent: isCurrent,
      syncConfig: requestConfig,
    });
    if (result || !hasNewEdit()) break;
  } while (true);
  if (!result) return result;
  const commitDownloadedValue = async ({ expectedConfig } = {}) => {
    let destinationValid = true;
    const storedValue = result.isNew
      ? normalizeRemoteSyncValue(storageKey, result.value)
      : result.value;
    const commitState = findStorageState(storageKey);
    const enqueueCommit = commitState
      ? commitState.enqueueWrite
      : (operation) => enqueueStorageWrite(storageKey, operation);
    const accepted = await enqueueCommit(async () => {
      try {
        const committed = await result.commit({
          applyValue: async (transaction) => {
            if (result.isNew) {
              await transaction.setObj(storageKey, storedValue);
            }
          },
          isCurrent,
          onCheckDestination: expectedConfig
            ? (current) => {
                destinationValid = isSameRotationConfig(
                  current,
                  expectedConfig
                );
                return destinationValid;
              }
            : undefined,
          shouldRetry: hasCommittedEdit,
          getRetryTimestamp: () =>
            Math.max(
              originalState?.editTimestamp || 0,
              findStorageState(storageKey)?.editTimestamp || 0
            ),
        });
        const currentState = findStorageState(storageKey);
        if (committed && currentState && isCurrent()) {
          if (result.isNew) {
            currentState.acceptValue(storedValue);
          } else if (options.persistMeta !== false) {
            currentState.markSynced(currentState.revision);
          }
        }
        return committed;
      } catch (error) {
        const currentState = findStorageState(storageKey);
        if (
          currentState &&
          (error?.storageRecoveryFailed || error?.storageOutcome === "unknown")
        ) {
          await currentState.recover(error);
        }
        throw error;
      }
    });
    if (!destinationValid) {
      throw new Error("Sync destination changed during the request");
    }
    return accepted;
  };
  // Key rotation intentionally validates every remote file before applying any.
  if (options.applyRemote === false && options.persistMeta === false) {
    return {
      value: result.value,
      isNew: result.isNew,
      syncConfig: requestConfig,
      apply: commitDownloadedValue,
    };
  }
  const accepted = await commitDownloadedValue();
  return accepted
    ? { value: result.value, isNew: result.isNew }
    : { value, isNew: false };
}

function syncStoredValue(key, storageKey, options = {}) {
  return enqueueStorageSync(storageKey, () =>
    syncStoredValueUnlocked(key, storageKey, options)
  );
}

/**
 * 同步用户设置 (Setting)。若云端设置更新，则覆盖本地设置。
 */
const syncSetting = async (options) => {
  return syncStoredValue(KV_SETTING_KEY, STOKEY_SETTING, options);
};

/**
 * 包装错误捕获的设置同步入口，避免网络错误阻断其他逻辑。
 */
export const trySyncSetting = async () => {
  try {
    await syncSetting();
  } catch (err) {
    kissLog("sync setting", err.message);
  }
};

/**
 * 同步规则 (Rules)。若云端规则更新，则覆盖本地规则。
 */
const syncRules = async (options) => {
  return syncStoredValue(KV_RULES_KEY, STOKEY_RULES, options);
};

/**
 * 包装错误捕获的规则同步入口。
 */
export const trySyncRules = async () => {
  try {
    await syncRules();
  } catch (err) {
    kissLog("sync user rules", err.message);
  }
};

/**
 * 顺序同步个人设置和自定义规则。
 */
export const syncSettingAndRules = async (options) => {
  const setting = await syncSetting(options);
  const rules = await syncRules(options);
  return { setting, rules };
};

/**
 * 修改同步加密口令，并用新口令重新加密个人同步数据。
 *
 * 先用旧口令完成一次普通同步，确保本地拿到远端最新数据；设置和规则都
 * 用新口令回写成功后，才保存新的 syncEncryptKey，避免半失败导致旧密文不可读。
 * @param {Object} params 口令轮换参数
 * @param {string} params.oldEncryptKey 用于解密当前云端数据的旧口令
 * @param {string} params.newEncryptKey 用于重新加密数据的新口令
 * @returns {Promise<void>}
 */
export const changeSyncEncryptKey = ({ oldEncryptKey, newEncryptKey }) =>
  enqueueStorageSync(STOKEY_SETTING, () =>
    enqueueStorageSync(STOKEY_RULES, async () => {
      const rotationOptions = {
        syncEncryptKey: oldEncryptKey,
        forceRemoteRead: true,
        persistMeta: false,
        applyRemote: false,
      };
      const setting = await syncStoredValueUnlocked(
        KV_SETTING_KEY,
        STOKEY_SETTING,
        rotationOptions
      );
      const rules = await syncStoredValueUnlocked(
        KV_RULES_KEY,
        STOKEY_RULES,
        rotationOptions
      );

      if (!setting || !rules) {
        throw new Error("sync setting is incomplete");
      }
      const expectedConfig = setting.syncConfig;
      if (!isSameRotationConfig(rules.syncConfig, expectedConfig)) {
        throw new Error("Sync destination changed during the request");
      }

      // 远端设置和规则都通过旧口令校验后，按原快照守卫提交较新版本，防止覆盖并发新编辑。
      await setting.apply({ expectedConfig });
      await rules.apply({ expectedConfig });

      await forceSyncDataWithEncryptKey(
        KV_SETTING_KEY,
        STOKEY_SETTING,
        newEncryptKey,
        expectedConfig
      );
      try {
        await forceSyncDataWithEncryptKey(
          KV_RULES_KEY,
          STOKEY_RULES,
          newEncryptKey,
          expectedConfig
        );
      } catch (rulesError) {
        // 第二个文件回写失败时，尝试用旧口令回滚第一个文件，避免两端密文口令分裂。
        try {
          await forceSyncDataWithEncryptKey(
            KV_SETTING_KEY,
            STOKEY_SETTING,
            oldEncryptKey,
            expectedConfig
          );
        } catch (rollbackError) {
          kissLog("rollback sync encrypt key failed", rollbackError);
          const combined = new Error(
            `Failed to re-encrypt rules and rollback setting with old passphrase: ${rulesError?.message || rulesError}`
          );
          combined.cause = { error: rulesError, rollbackError };
          throw combined;
        }
        const wrapped = new Error(
          `Failed to re-encrypt rules; setting rolled back to old passphrase: ${rulesError?.message || rulesError}`
        );
        wrapped.cause = rulesError;
        throw wrapped;
      }

      await putSync(
        { syncEncryptKey: newEncryptKey },
        {
          preserveDestination: true,
          expectedDestinationRevision: expectedConfig.destinationRevision || 0,
          expectedSyncEncryptKey: expectedConfig.syncEncryptKey || "",
        }
      );
    })
  );

/**
 * 包装错误捕获的完整同步链入口。
 */
export const trySyncSettingAndRules = async () => {
  await trySyncSetting();
  await trySyncRules();
};
