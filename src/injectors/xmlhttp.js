import { MSG_XHR_DATA_YOUTUBE, MSG_SUBTITLE_DATA_X } from "../config/msg";

const YOUTUBE_HOST = "www.youtube.com";
const X_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
]);
const TWIMG_HOST_REGEX = /(?:^|\.)twimg\.com$/i;
const X_SUBTITLE_PATH_REGEX = /\.(?:m3u8|vtt|srt)$/i;
const MAX_X_RESPONSE_BYTES = 2 * 1024 * 1024;

function extractUrlString(input) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input.url === "string") return input.url;
  return "";
}

function parseXSubtitleUrl(rawUrl) {
  const urlStr = extractUrlString(rawUrl);
  if (!urlStr) return null;

  let parsed;
  try {
    parsed = new URL(urlStr, window.location.href);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (!TWIMG_HOST_REGEX.test(parsed.hostname)) return null;
  if (!X_SUBTITLE_PATH_REGEX.test(parsed.pathname)) return null;

  const kind = /\.m3u8$/i.test(parsed.pathname) ? "m3u8" : "vtt";
  return { kind, url: parsed.href };
}

function shouldForwardXSubtitle(kind, text) {
  if (typeof text !== "string" || !text || text.length > MAX_X_RESPONSE_BYTES) {
    return false;
  }
  if (kind === "m3u8") {
    return (
      text.includes("TYPE=SUBTITLES") ||
      text.includes("TYPE=CLOSED-CAPTIONS") ||
      /\.(?:vtt|srt)(?:$|[?#\s])/i.test(text)
    );
  }
  return text.includes("WEBVTT") || text.includes("-->");
}

function forwardXSubtitle(kind, url, response) {
  if (!shouldForwardXSubtitle(kind, response)) {
    return;
  }
  window.postMessage(
    {
      type: MSG_SUBTITLE_DATA_X,
      kind,
      url,
      response,
    },
    window.location.origin
  );
}

function hookYouTubeXhr() {
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (...args) {
    const url = args[1];
    // 匹配 YouTube 的 timedtext 字幕网络请求链接
    if (typeof url === "string" && url.includes("timedtext")) {
      this.addEventListener(
        "load",
        function () {
          try {
            if (this.responseType !== "" && this.responseType !== "text") {
              return;
            }
            const response = this.responseText;
            if (!response) {
              return;
            }
            // 向主应用派发字幕数据，使用了安全的原点限制 (window.location.origin)
            window.postMessage(
              {
                type: MSG_XHR_DATA_YOUTUBE,
                url: this.responseURL,
                response,
              },
              window.location.origin
            );
          } catch (loadErr) {
            // 忽略非文本或异常状态的响应读取错误，避免影响页面原请求。
          }
        },
        { once: true }
      );
    }
    return originalOpen.apply(this, args);
  };
}

function hookXNetwork() {
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (...args) {
    let matched = null;
    try {
      matched = parseXSubtitleUrl(args[1]);
    } catch {
      matched = null;
    }

    if (matched) {
      this.addEventListener(
        "load",
        function () {
          try {
            if (this.status < 200 || this.status >= 300) {
              return;
            }
            const finalMatch = this.responseURL
              ? parseXSubtitleUrl(this.responseURL)
              : matched;
            if (!finalMatch) {
              return;
            }
            let response = "";
            if (this.responseType === "" || this.responseType === "text") {
              response = this.responseText;
            } else if (
              this.responseType === "arraybuffer" &&
              this.response instanceof ArrayBuffer
            ) {
              if (this.response.byteLength > MAX_X_RESPONSE_BYTES) {
                return;
              }
              response = new TextDecoder("utf-8").decode(this.response);
            } else {
              return;
            }
            forwardXSubtitle(finalMatch.kind, finalMatch.url, response);
          } catch {
            // 忽略非文本或异常状态的响应读取错误，避免影响页面原请求。
          }
        },
        { once: true }
      );
    }
    return originalOpen.apply(this, args);
  };

  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (...args) {
      let matched = null;
      try {
        matched = parseXSubtitleUrl(args[0]);
      } catch {
        matched = null;
      }

      const fetchPromise = originalFetch.apply(this, args);
      if (matched && fetchPromise && typeof fetchPromise.then === "function") {
        fetchPromise
          .then((res) => {
            try {
              if (!res || !res.ok || typeof res.clone !== "function") {
                return;
              }
              const finalMatch = res.url ? parseXSubtitleUrl(res.url) : matched;
              if (!finalMatch) {
                return;
              }
              const contentLength = Number(
                res.headers?.get?.("content-length")
              );
              if (
                Number.isFinite(contentLength) &&
                contentLength > MAX_X_RESPONSE_BYTES
              ) {
                return;
              }
              return res
                .clone()
                .text()
                .then((text) => {
                  forwardXSubtitle(finalMatch.kind, finalMatch.url, text);
                })
                .catch(() => {});
            } catch {
              // 忽略克隆或读取错误，避免影响页面原请求。
            }
          })
          .catch(() => {});
      }
      return fetchPromise;
    };
  }
}

/**
 * 字幕网络请求拦截注入器
 * 按当前站点主机名分流拦截字幕请求：
 * - YouTube（www.youtube.com）：拦截 XHR `timedtext` 字幕响应
 * - X / Twitter（x.com / twitter.com）：拦截 twimg.com 的 `.m3u8`/`.vtt`/`.srt` XHR 与 fetch 响应
 */
export const XMLHttpRequestInjector = () => {
  try {
    const hookFlag = "__IMMERTRANSLATE_XHR_HOOKED__";
    if (window[hookFlag]) {
      return;
    }
    window[hookFlag] = true;

    const hostname = window.location.hostname.toLowerCase();
    if (hostname === YOUTUBE_HOST) {
      hookYouTubeXhr();
    } else if (X_HOSTS.has(hostname)) {
      hookXNetwork();
    }
  } catch (err) {
    console.log("XMLHttpRequestInjector", err);
  }
};
