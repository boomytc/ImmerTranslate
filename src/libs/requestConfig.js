import { getCacheDigest } from "./cacheDigest";
import { parseApiKeys } from "./apiKey";

/** 缓存签名盐。字段集合变化时递增，避免新旧指纹撞车。 */
export const REQUEST_CONFIG_SALT = "request-config-v2";

/**
 * 进入指纹的请求配置。
 * 这些字段会改变实际请求目标或模型输出。提示词、语气、术语表已由 promptSig 覆盖。
 * API Key 故意不在此列：它只用于鉴权，多 Key 轮询还会在单次请求时才选定具体密钥。
 */
export const REQUEST_CONFIG_FIELDS = [
  "apiSlug",
  "apiType",
  "model",
  "url",
  "temperature",
  "maxTokens",
  "thinkingMode",
  "thinkingEffort",
  "region",
  "folderId",
  "customHeader",
  "customBody",
  "reqHook",
  "resHook",
  "useContext",
  "contextSize",
  "useBatchFetch",
];

const BOOLEAN_FIELDS = new Set(["useContext", "useBatchFetch"]);
const MIN_SECRET_LENGTH = 8;

const collectSecrets = (key) => {
  const secrets = parseApiKeys(key).filter(
    (item) => item.length >= MIN_SECRET_LENGTH
  );

  return [...new Set(secrets)].sort(
    (left, right) => right.length - left.length
  );
};

const canonicalizeValue = (value) => {
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = canonicalizeValue(value[key]);
  }
  return sorted;
};

const encodeField = (field, value) => {
  if (BOOLEAN_FIELDS.has(field)) {
    return value ? "1" : "0";
  }
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") return value ? "1" : "0";
  return JSON.stringify(canonicalizeValue(value));
};

const redactSecrets = (text, secrets) => {
  let redacted = text;
  for (const secret of secrets) {
    if (!redacted.includes(secret)) continue;
    redacted = redacted.split(secret).join("");
  }
  return redacted;
};

/**
 * 构造稳定的请求配置原文。
 * 自由文本字段里出现的密钥会被去掉，避免摘要原文或后台代算消息携带密钥。
 * @param {Object} [apiSetting]
 * @returns {string}
 */
export const buildRequestConfigPayload = (apiSetting = {}) => {
  const secrets = collectSecrets(apiSetting.key);
  const source = {
    ...apiSetting,
    // 上下文关闭时历史条数不会进入请求，避免只改这个数字就拆散缓存。
    contextSize: apiSetting.useContext ? apiSetting.contextSize : "",
  };
  const entries = REQUEST_CONFIG_FIELDS.map((field) => [
    field,
    redactSecrets(encodeField(field, source[field]), secrets),
  ]);
  return JSON.stringify(entries);
};

const requestConfigSigCache = new WeakMap();

/**
 * 请求配置指纹。只返回摘要前 16 位，调用方把它放进缓存键或批队列键。
 * 按不可变 apiSetting 对象引用缓存，热路径零重复序列化与哈希计算。
 * @param {Object} [apiSetting]
 * @returns {string}
 */
export const getRequestConfigSig = (apiSetting = {}) => {
  if (apiSetting && typeof apiSetting === "object") {
    const cached = requestConfigSigCache.get(apiSetting);
    if (cached !== undefined) return cached;
    const sig = getCacheDigest(
      buildRequestConfigPayload(apiSetting),
      REQUEST_CONFIG_SALT
    ).slice(0, 16);
    requestConfigSigCache.set(apiSetting, sig);
    return sig;
  }
  return getCacheDigest(
    buildRequestConfigPayload(apiSetting),
    REQUEST_CONFIG_SALT
  ).slice(0, 16);
};
