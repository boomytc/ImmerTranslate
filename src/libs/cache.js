/**
 * @file cache.js
 * @description 本地缓存管理模块。使用浏览器的 CacheStorage 缓存翻译接口响应结果，提供高效的 POST 请求虚拟化 GET 转换技术，以及 Content 到 Background 的中转 Polyfill。
 */

import {
  CACHE_NAME,
  DEFAULT_CACHE_TIMEOUT,
  MSG_CLEAR_CACHES,
  MSG_GET_HTTPCACHE,
  MSG_PUT_HTTPCACHE,
} from "../config";
import { kissLog } from "./log";
import { isExt } from "./client";
import { isBg } from "./browser";
import { sendBgMsg } from "./msg";
import { parseResponse } from "./response";
import { getCacheDigest } from "./cacheDigest";

const HEADER_CACHED_AT = "X-Cached-At";
const MAX_HTTP_CACHE_ENTRIES = 2000;
const EVICT_CHECK_WRITE_INTERVAL = 50;
const EVICT_CHECK_TIME_INTERVAL_MS = 60 * 1000;

const EVICT_DELETE_CHUNK_SIZE = 32;

let cacheWritesSinceEvict = 0;
let lastEvictCheckAt = 0;
let pendingEvictPromise = null;
let cacheClearGeneration = 0;

const stripInitSignal = (init) => {
  if (!init || typeof init !== "object") return init;
  if (!("signal" in init)) return init;
  const { signal: _signal, ...rest } = init;
  return rest;
};

const isCacheResponseExpired = (response) => {
  const cachedAt = Number(response.headers.get(HEADER_CACHED_AT));
  if (!Number.isFinite(cachedAt) || cachedAt <= 0) {
    return false;
  }
  const cacheControl = response.headers.get("Cache-Control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch
    ? Number(maxAgeMatch[1])
    : DEFAULT_CACHE_TIMEOUT;
  if (!Number.isFinite(maxAgeSec)) {
    return false;
  }
  if (maxAgeSec <= 0) {
    return true;
  }
  return Date.now() - cachedAt > maxAgeSec * 1000;
};

const evictOverflowCacheEntries = async (cache, generation) => {
  const keys = await cache.keys();
  const overflow = keys.length - MAX_HTTP_CACHE_ENTRIES;
  if (overflow <= 0) return;
  for (let i = 0; i < overflow; i += EVICT_DELETE_CHUNK_SIZE) {
    if (generation !== cacheClearGeneration) return;
    const chunk = keys.slice(
      i,
      Math.min(overflow, i + EVICT_DELETE_CHUNK_SIZE)
    );
    await Promise.all(chunk.map((key) => cache.delete(key)));
  }
};

const maybeEvictOverflowCacheEntries = async (cache) => {
  cacheWritesSinceEvict += 1;
  const now = Date.now();
  const shouldEvict =
    cacheWritesSinceEvict >= EVICT_CHECK_WRITE_INTERVAL ||
    now - lastEvictCheckAt >= EVICT_CHECK_TIME_INTERVAL_MS;
  if (!shouldEvict) return;

  if (pendingEvictPromise) {
    await pendingEvictPromise;
    return;
  }

  const generation = cacheClearGeneration;
  pendingEvictPromise = (async () => {
    try {
      while (
        generation === cacheClearGeneration &&
        (cacheWritesSinceEvict >= EVICT_CHECK_WRITE_INTERVAL ||
          Date.now() - lastEvictCheckAt >= EVICT_CHECK_TIME_INTERVAL_MS)
      ) {
        cacheWritesSinceEvict = 0;
        lastEvictCheckAt = Date.now();
        await evictOverflowCacheEntries(cache, generation);
      }
    } catch (err) {
      kissLog("evict cache", err);
    } finally {
      pendingEvictPromise = null;
    }
  })();

  await pendingEvictPromise;
};

/**
 * Clear translation caches and report whether the operation completed.
 * A cache that does not exist is already clear and counts as success.
 * @returns {Promise<boolean>} Whether the local or background clear succeeded.
 */
export const tryClearCaches = async () => {
  try {
    if (isExt && !isBg()) {
      return (await sendBgMsg(MSG_CLEAR_CACHES)) === true;
    }
    cacheClearGeneration += 1;
    if (pendingEvictPromise) {
      await pendingEvictPromise.catch(() => {});
    }
    await caches.delete(CACHE_NAME);
    cacheWritesSinceEvict = 0;
    lastEvictCheckAt = Date.now();
    return true;
  } catch (err) {
    kissLog("clean caches", err);
    return false;
  }
};

/**
 * 构造缓存所用的 Request 对象。
 * CacheStorage 仅支持 GET 请求，因此对非 GET 请求计算 method+body 摘要写入
 * `__cache_body` 查询参数并转为 GET，避免直接拼入长 Body 导致 URL 过长或泄漏原文。
 * @param {string} input
 * @param {Object} init
 * @returns {Promise<Request>} 虚拟转换后的 GET 缓存 Request 对象
 */
const newCacheReq = async (input, init) => {
  const safeInit = stripInitSignal(init);
  let request = new Request(input, safeInit);
  if (request.method !== "GET") {
    const body = await request.text();
    const cacheUrl = new URL(request.url);
    const bodyDigest = getCacheDigest(
      `${request.method}:${body}`,
      "http-cache-body"
    );
    cacheUrl.searchParams.set("__cache_body", bodyDigest);
    request = new Request(cacheUrl.toString(), { method: "GET" });
  }

  return request;
};

/**
 * 查询本地 CacheStorage 中是否缓存了该请求的翻译结果
 * @param {string} input
 * @param {Object} init
 * @param {string} [expect] 预期的解析格式 (如 json/text 等)
 * @returns {Promise<*>} 缓存的数据，若无缓存返回 null
 */
export const getHttpCache = async ({ input, init, expect }) => {
  try {
    const request = await newCacheReq(input, init);
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(request);
    if (response) {
      if (isCacheResponseExpired(response)) {
        await cache.delete(request);
        return null;
      }
      const res = await parseResponse(response, expect);
      return res;
    }
  } catch (err) {
    kissLog("get cache", err);
  }
  return null;
};

/**
 * 将成功请求回来的翻译数据及语种缓存写入 CacheStorage 中
 * @param {string} input
 * @param {Object} init
 * @param {Object} data 待缓存的数据
 * @param {number} [maxAge=DEFAULT_CACHE_TIMEOUT] 缓存有效期 (秒)
 */
export const putHttpCache = async ({
  input,
  init,
  data,
  maxAge = DEFAULT_CACHE_TIMEOUT,
}) => {
  try {
    const req = await newCacheReq(input, init);
    const cache = await caches.open(CACHE_NAME);
    const parsedMaxAge = Number(maxAge);
    const ttlSeconds =
      Number.isFinite(parsedMaxAge) && parsedMaxAge > 0
        ? Math.floor(parsedMaxAge)
        : DEFAULT_CACHE_TIMEOUT;
    const res = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `max-age=${ttlSeconds}`,
        [HEADER_CACHED_AT]: String(Date.now()),
      },
    });
    await cache.put(req, res);
    await maybeEvictOverflowCacheEntries(cache);
  } catch (err) {
    kissLog("put cache", err);
  }
};

/**
 * getHttpCache 的跨环境包装层，若是 Content Script 会交由 Background 查询
 * @param {string} input
 * @param {Object} init
 * @returns {Promise<*>}
 */
export const getHttpCachePolyfill = (input, init) => {
  const safeInit = stripInitSignal(init);
  // 插件前端：发送消息查询
  if (isExt && !isBg()) {
    return sendBgMsg(MSG_GET_HTTPCACHE, { input, init: safeInit });
  }

  // 后台或非扩展页面：直接本地查询
  return getHttpCache({ input, init: safeInit });
};

/**
 * putHttpCache 的跨环境包装层，若是 Content Script 会交由 Background 写入
 * @param {string} input
 * @param {Object} init
 * @param {Object} data
 * @returns {Promise<void>}
 */
export const putHttpCachePolyfill = (input, init, data) => {
  const safeInit = stripInitSignal(init);
  // 插件前端：发送消息写入
  if (isExt && !isBg()) {
    return sendBgMsg(MSG_PUT_HTTPCACHE, { input, init: safeInit, data });
  }

  // 后台或非扩展页面：直接本地写入
  return putHttpCache({ input, init: safeInit, data });
};
