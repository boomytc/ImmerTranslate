/**
 * URL 處理工具函數
 */

/**
 * 檢查是否為 IP 位址 (v4 或 v6)
 * @param {string} hostname - 主機名稱
 * @returns {boolean}
 * @example
 * isIPAddress("192.168.1.1") -> true
 * isIPAddress("::1") -> true
 * isIPAddress("example.com") -> false
 */
export const isIPAddress = (hostname) => {
  const isIPv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
  const isIPv6 = hostname.includes(":");
  return isIPv4 || isIPv6;
};

/**
 * 中間截斷字串，保留頭尾
 * @param {string} str - 原始字串
 * @param {number} [maxLen=45] - 最大長度
 * @returns {string} 截斷後的字串
 * @example
 * truncateMiddle("short") -> "short"
 * truncateMiddle("/C:/Users/JohnDoe/Documents/Projects/article.txt", 30) -> "/C:/Users/Joh...cle/article.txt"
 */
export const truncateMiddle = (str, maxLen = 45) => {
  if (str.length <= maxLen) return str;
  const ellipsis = "...";
  const charsToShow = maxLen - ellipsis.length;
  const frontChars = Math.ceil(charsToShow / 2);
  const backChars = Math.floor(charsToShow / 2);
  return `${str.slice(0, frontChars)}${ellipsis}${str.slice(-backChars)}`;
};

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/**
 * 從 file:// URL 提取檔案匹配選項
 * @param {URL} url - file:// URL 物件
 * @returns {string[]} 匹配選項陣列，由精確到寬鬆排序
 * @example
 * "file:///C:/docs/article.txt" -> ["/C:/docs/article.txt", "/C:/docs/*", "*.txt", "article.txt"]
 * "file:///home/user/test.md" -> ["/home/user/test.md", "/home/user/*", "*.md", "test.md"]
 */
const getFileOptions = (url) => {
  const path = safeDecode(url.pathname || "");
  const slashIdx = path.lastIndexOf("/");
  const filename = slashIdx >= 0 ? path.substring(slashIdx + 1) : path;
  const dir = slashIdx > 0 ? path.substring(0, slashIdx) : "";
  const dotIdx = filename.lastIndexOf(".");
  const ext = dotIdx > 0 ? filename.substring(dotIdx) : "";

  const options = [];

  // 完整路徑（最精確）
  if (path) {
    options.push(path);
  }
  // 目錄萬用
  if (dir) {
    options.push(`${dir}/*`);
  }
  // 副檔名萬用
  if (ext) {
    options.push(`*${ext}`);
  }
  // 檔名（最寬鬆）
  if (filename && filename !== path) {
    options.push(filename);
  }

  return options;
};

const getWildcardOptions = (rawHostname) => {
  const hostname = String(rawHostname || "").replace(/\.$/, "");
  if (!hostname) return [];
  if (isIPAddress(hostname)) {
    return [hostname];
  }

  const parts = hostname.split(".");

  if (parts.length <= 1) {
    return [hostname];
  }

  if (parts.length === 2) {
    return [hostname, `*.${hostname}`];
  }

  // 逐層往上替換成 *
  // foo.bar.example.com -> [foo.bar.example.com, *.bar.example.com, *.*.example.com]
  const options = [hostname];
  for (let i = 1; i <= parts.length - 2; i++) {
    const wildcards = "*.".repeat(i);
    const remainingParts = parts.slice(i).join(".");
    options.push(`${wildcards}${remainingParts}`);
  }

  return options;
};

export const getDomainOptions = (href) => {
  if (!href || typeof href !== "string") {
    return [];
  }

  try {
    const url = new URL(href);
    const { hostname, port, protocol } = url;

    if (protocol === "file:") {
      return getFileOptions(url);
    }

    if (protocol !== "http:" && protocol !== "https:") {
      return [];
    }

    const defaultPort = protocol === "https:" ? "443" : "80";
    const wildcardOptions = getWildcardOptions(hostname);
    if (!wildcardOptions.length) return [];

    // 非預設 port 時，加入 port 相關選項
    if (port && port !== defaultPort) {
      const host = wildcardOptions[0];
      return [
        `${host}:${port}`,
        `${host}:*`,
        host,
        ...wildcardOptions.slice(1),
      ];
    }

    return wildcardOptions;
  } catch {
    return [];
  }
};
