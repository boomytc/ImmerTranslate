/**
 * @file syncCrypto.js
 * @description 个人同步数据的端到端加密工具。只加密远端同步包中的 value 字段，
 * 外层 key/updateAt 保持明文，以兼容现有文件名与时间戳冲突判断。
 */

const SYNC_CRYPTO_VERSION = 1;
const SYNC_CRYPTO_ALG = "AES-GCM";
const SYNC_CRYPTO_KDF = "PBKDF2-SHA-256";
const SYNC_CRYPTO_ITERATIONS = 100000;
const SYNC_CRYPTO_SALT_LENGTH = 16;
const SYNC_CRYPTO_IV_LENGTH = 12;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const getSubtleCrypto = () => {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto is not available");
  }
  return subtle;
};

const BASE64_CHUNK_SIZE = 0x8000;
const AES_GCM_MIN_TAG_LENGTH = 16;

const bytesToBase64 = (bytes) => {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    chunks.push(
      String.fromCharCode.apply(
        null,
        bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.length))
      )
    );
  }
  return btoa(chunks.join(""));
};

const base64ToBytes = (base64) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

/**
 * 通过用户设定的同步加密口令和随机盐派生 AES-GCM 密钥。
 * @param {string} syncKey 用户设定的同步加密口令
 * @param {Uint8Array} salt 每次加密生成并随密文保存的随机盐
 * @returns {Promise<CryptoKey>}
 */
const deriveSyncKey = async (syncKey, salt) => {
  const subtle = getSubtleCrypto();
  const keyMaterial = await subtle.importKey(
    "raw",
    textEncoder.encode(syncKey),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: SYNC_CRYPTO_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: SYNC_CRYPTO_ALG, length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

const isNonEmptyString = (val) => typeof val === "string" && val.length > 0;

/**
 * 识别同步加密 envelope。无法识别时返回 null。
 * @param {string} value 远端同步包中的 value 字符串
 * @returns {Object|null}
 */
const parseSyncValueEnvelope = (value) => {
  try {
    const parsed = JSON.parse(value);
    if (
      parsed?.encrypted === true &&
      parsed.version &&
      parsed.alg &&
      parsed.kdf &&
      isNonEmptyString(parsed.salt) &&
      isNonEmptyString(parsed.iv) &&
      isNonEmptyString(parsed.data)
    ) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
};

/**
 * 加密同步 value，并返回可直接写入远端 JSON 的 envelope 字符串。
 * @param {string} value 已序列化的业务数据
 * @param {string} syncKey 用户设定的同步加密口令
 * @returns {Promise<string>}
 */
export const encryptSyncValue = async (value, syncKey) => {
  if (typeof value !== "string") {
    throw new TypeError("Sync value must be a string");
  }
  if (!isNonEmptyString(syncKey)) {
    throw new Error("Sync passphrase is required");
  }
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(
    new Uint8Array(SYNC_CRYPTO_SALT_LENGTH)
  );
  const iv = globalThis.crypto.getRandomValues(
    new Uint8Array(SYNC_CRYPTO_IV_LENGTH)
  );
  const key = await deriveSyncKey(syncKey, salt);
  const encrypted = await subtle.encrypt(
    { name: SYNC_CRYPTO_ALG, iv },
    key,
    textEncoder.encode(value)
  );

  return JSON.stringify({
    encrypted: true,
    version: SYNC_CRYPTO_VERSION,
    alg: SYNC_CRYPTO_ALG,
    kdf: SYNC_CRYPTO_KDF,
    iterations: SYNC_CRYPTO_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(encrypted)),
  });
};

/**
 * 解密同步 value。不是当前加密 envelope 时拒绝。
 * @param {string} value 远端同步包中的 value 字符串
 * @param {string} syncKey 用户设定的同步加密口令
 * @returns {Promise<{value: string, encrypted: boolean}>}
 */
export const decryptSyncValue = async (value, syncKey) => {
  const envelope = parseSyncValueEnvelope(value);
  if (!envelope) {
    throw new Error("Unsupported sync encryption format");
  }

  if (
    envelope.version !== SYNC_CRYPTO_VERSION ||
    envelope.alg !== SYNC_CRYPTO_ALG ||
    envelope.kdf !== SYNC_CRYPTO_KDF ||
    envelope.iterations !== SYNC_CRYPTO_ITERATIONS
  ) {
    throw new Error("Unsupported sync encryption format");
  }

  let salt;
  let iv;
  let data;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    data = base64ToBytes(envelope.data);
  } catch {
    throw new Error("Unsupported sync encryption format");
  }
  if (
    salt.length !== SYNC_CRYPTO_SALT_LENGTH ||
    iv.length !== SYNC_CRYPTO_IV_LENGTH ||
    data.length < AES_GCM_MIN_TAG_LENGTH
  ) {
    throw new Error("Unsupported sync encryption format");
  }

  const subtle = getSubtleCrypto();
  let decrypted;
  try {
    const key = await deriveSyncKey(syncKey, salt);
    decrypted = await subtle.decrypt({ name: SYNC_CRYPTO_ALG, iv }, key, data);
  } catch (err) {
    const rejected = new Error("Sync passphrase rejected");
    rejected.code = "SYNC_DECRYPT_FAILED";
    rejected.cause = err;
    throw rejected;
  }

  return {
    value: textDecoder.decode(decrypted),
    encrypted: true,
  };
};
