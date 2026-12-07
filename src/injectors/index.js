import { APP_LCNAME } from "../config/app";
import { browser } from "../libs/browser";
import { injectExternalJs } from "../libs/injector";

// 注入脚本名称映射常数
export const INJECTOR = {
  subtitle: "injector-subtitle.js", // 字幕劫持注入器名称
  shadowroot: "injector-shadowroot.js", // Shadow DOM 挂载监听器名称
};

const VALID_INJECTORS = new Set(Object.values(INJECTOR));

/**
 * 在目标页面环境中通过扩展外部脚本 URL 注入 Main World 脚本（符合 CSP 限制）。
 * @param {string} name - 脚本名称
 * @param {string} [id] - 插入标签的 DOM ID 标识
 */
export function injectJs(name, id = `${APP_LCNAME}-inject-js`) {
  if (!VALID_INJECTORS.has(name)) return;

  const src = browser.runtime.getURL(name);
  injectExternalJs(src, id);
}
