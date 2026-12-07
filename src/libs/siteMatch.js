import { isMatch } from "./utils";

/**
 * 站点/黑名单多条目拆分工具：按换行或逗号切分，去空白并过滤空项。
 */
export function splitEntryList(list) {
  return String(list ?? "")
    .split(/\n|,/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * 悬浮球、规则与黑名单共用的站点条目匹配。
 *
 * 没有斜杠、也没有协议的条目按主机名比较，避免 isMatch 前后补 * 把
 * x.com 误伤成 netflix.com / box.com。带协议/路径的写法按主机+路径前缀精确匹配，
 * 避免命中无关域名或查询参数中的子串。
 */
const HOST_ENTRY =
  /^((?:\*\.)*)(\[[0-9a-f:.]+\]|[a-z0-9_\u0080-\uffff-]+(?:\.[a-z0-9_\u0080-\uffff-]+)*\.?)(?::(\d+|\*))?$/i;
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const SCHEME_HOST_PATH_REGEX = /^(https?):\/\/([^/?#]+)([/?#].*)?$/i;
const HOST_ENTRY_CACHE_LIMIT = 512;
const hostEntryCache = new Map();

function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function matchAnchoredPath(actual, pattern) {
  if (!pattern || pattern === "/") return true;
  if (!pattern.includes("*")) {
    return actual.startsWith(pattern);
  }
  const parts = pattern.split(/\*+/);
  if (!actual.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    const idx = actual.indexOf(part, pos);
    if (idx === -1) return false;
    pos = idx + part.length;
  }
  return true;
}

function matchesParsedHost(url, parsed) {
  const port =
    url.port ||
    (url.protocol === "https:" ? "443" : url.protocol === "http:" ? "80" : "");
  if (parsed.port != null && parsed.port !== "*" && port !== parsed.port) {
    return false;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (parsed.wildcard) {
    const prefix =
      host === parsed.domain
        ? ""
        : host.endsWith(`.${parsed.domain}`)
          ? host.slice(0, -parsed.domain.length - 1)
          : null;
    return (
      prefix !== null &&
      (prefix ? prefix.split(".").length : 0) >= parsed.wildcards - 1
    );
  }
  return host === parsed.domain;
}

export function matchesSiteEntry(href, entry, parsedHrefUrl = null) {
  const pattern = typeof entry === "string" ? entry.trim() : "";
  const target = typeof href === "string" ? href : "";
  if (!pattern || !target) return false;

  let url = parsedHrefUrl;
  if (!url) {
    try {
      url = new URL(target);
    } catch {
      url = null;
    }
  }

  // file:// URLs match against pathname / decoded pathname (never DNS hostnames).
  if (url && url.protocol === "file:" && !url.hostname) {
    const rawPath = url.pathname;
    const decodedPath = safeDecodeURIComponent(rawPath);
    if (!pattern.includes("/") && !pattern.includes("://")) {
      if (pattern.startsWith("*.") && !pattern.slice(2).includes("*")) {
        const suffix = pattern.slice(1).toLowerCase();
        return (
          rawPath.toLowerCase().endsWith(suffix) ||
          decodedPath.toLowerCase().endsWith(suffix)
        );
      }
      if (!pattern.includes("*")) {
        const rawBase = rawPath.slice(rawPath.lastIndexOf("/") + 1);
        const decodedBase = decodedPath.slice(decodedPath.lastIndexOf("/") + 1);
        return rawBase === pattern || decodedBase === pattern;
      }
    }
    return (
      isMatch(rawPath, pattern) ||
      (decodedPath !== rawPath && isMatch(decodedPath, pattern)) ||
      isMatch(target, pattern)
    );
  }

  const hostLike = !pattern.includes("/") && !pattern.includes("://");
  if (hostLike) {
    const parsed = parseHostEntry(pattern);
    if (parsed) {
      if (!url) return false;
      return matchesParsedHost(url, parsed);
    }
  }

  if (url) {
    const actualPath = `${url.pathname}${url.search}${url.hash}`;
    const schemeMatch = SCHEME_HOST_PATH_REGEX.exec(pattern);
    if (schemeMatch) {
      const parsed = parseHostEntry(schemeMatch[2]);
      if (parsed) {
        if (url.protocol !== `${schemeMatch[1].toLowerCase()}:`) return false;
        if (!matchesParsedHost(url, parsed)) return false;
        const rawSuffix = schemeMatch[3] || "";
        const suffix =
          rawSuffix.startsWith("?") || rawSuffix.startsWith("#")
            ? `/${rawSuffix}`
            : rawSuffix;
        return matchAnchoredPath(actualPath, suffix);
      }
    } else if (
      !pattern.includes("://") &&
      !pattern.startsWith("/") &&
      pattern.includes("/")
    ) {
      const slashIdx = pattern.indexOf("/");
      const hostPart = pattern.slice(0, slashIdx);
      const pathPart = pattern.slice(slashIdx);
      const parsed = parseHostEntry(hostPart);
      if (parsed) {
        if (!matchesParsedHost(url, parsed)) return false;
        return matchAnchoredPath(actualPath, pathPart);
      }
    }
  }

  return isMatch(target, pattern);
}

export function parseHostEntry(pattern) {
  if (typeof pattern !== "string") return null;
  const normalizedInput = pattern.trim().toLowerCase();
  if (!normalizedInput) return null;
  if (hostEntryCache.has(normalizedInput)) {
    return hostEntryCache.get(normalizedInput);
  }

  let result = null;
  const match = HOST_ENTRY.exec(normalizedInput);
  if (match) {
    const rawHost = match[2].replace(/\.$/, "");
    // Bare integers (e.g. "12345") must not be coerced to IPv4 ("0.0.48.57").
    if (rawHost && !/^\d+$/.test(rawHost)) {
      let domain = null;
      try {
        domain = new URL(`http://${rawHost}`).hostname
          .toLowerCase()
          .replace(/\.$/, "");
      } catch {
        domain = null;
      }
      if (domain) {
        const hasWildcard = Boolean(match[1]);
        const isIp = domain.startsWith("[") || IPV4_REGEX.test(domain);
        if (!(hasWildcard && isIp)) {
          let port = null;
          let portValid = true;
          if (match[3] != null) {
            if (match[3] === "*") {
              port = "*";
            } else {
              const portNum = Number(match[3]);
              if (
                Number.isInteger(portNum) &&
                portNum >= 0 &&
                portNum <= 65535
              ) {
                port = String(portNum);
              } else {
                portValid = false;
              }
            }
          }
          if (portValid) {
            result = {
              wildcard: hasWildcard,
              wildcards: match[1].length / 2,
              domain,
              port,
            };
          }
        }
      }
    }
  }

  if (hostEntryCache.size >= HOST_ENTRY_CACHE_LIMIT) {
    hostEntryCache.delete(hostEntryCache.keys().next().value);
  }
  hostEntryCache.set(normalizedInput, result);
  return result;
}

export const HOSTNAME_PREFIX_REGEX = /^hostname:/i;

function parseRulePatternKey(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isHostname = HOSTNAME_PREFIX_REGEX.test(trimmed);
  const host = isHostname ? trimmed.slice("hostname:".length) : trimmed;
  const parsed = parseHostEntry(host);
  if (isHostname && parsed?.wildcard) return null;
  return parsed;
}

export const sameRulePattern = (first, second) => {
  if (typeof first !== "string" || typeof second !== "string") return false;
  const a = first.trim();
  const b = second.trim();
  if (!a || !b) return false;
  if (a === b) return true;
  const left = parseRulePatternKey(a);
  const right = parseRulePatternKey(b);
  return Boolean(
    left &&
      right &&
      left.domain === right.domain &&
      left.wildcards === right.wildcards &&
      (left.port || "*") === (right.port || "*")
  );
};

export function rulePatternIndex(rules, pattern) {
  if (typeof pattern !== "string" || !pattern.trim()) return -1;
  const exact = rules.findIndex((rule) => rule?.pattern === pattern);
  if (exact >= 0) return exact;
  const targetTrimmed = pattern.trim();
  const targetParsed = parseRulePatternKey(targetTrimmed);
  return rules.findIndex((rule) => {
    const candidate = rule?.pattern;
    if (typeof candidate !== "string") return false;
    const candidateTrimmed = candidate.trim();
    if (!candidateTrimmed) return false;
    if (candidateTrimmed === targetTrimmed) return true;
    if (!targetParsed) return false;
    const parsed = parseRulePatternKey(candidateTrimmed);
    return Boolean(
      parsed &&
        parsed.domain === targetParsed.domain &&
        parsed.wildcards === targetParsed.wildcards &&
        (parsed.port || "*") === (targetParsed.port || "*")
    );
  });
}
