/**
 * @file blacklist.js
 * @description 黑名单检测。与规则/悬浮球统一复用 matchesSiteEntry，避免裸域名误伤其他站点。
 */

import { matchesSiteEntry, splitEntryList } from "./siteMatch";

export const blacklistEntries = splitEntryList;

/** 当前 URL 命中的全部黑名单条目，顺序与配置一致。 */
export function matchingBlacklistEntries(list, url) {
  const href = typeof url === "string" ? url : "";
  if (!href) return [];
  let parsedUrl = null;
  try {
    parsedUrl = new URL(href);
  } catch {
    parsedUrl = null;
  }
  return splitEntryList(list).filter((entry) =>
    matchesSiteEntry(href, entry, parsedUrl)
  );
}

export const isInBlacklist = (href, blacklist = "") =>
  matchingBlacklistEntries(blacklist, href).length > 0;

/** 按条目原文删除。同文多写会一并去掉，其它条目保持原样。 */
export function removeBlacklistEntry(list, entry) {
  const target = String(entry ?? "").trim();
  return splitEntryList(list)
    .filter((item) => item !== target)
    .join("\n");
}
