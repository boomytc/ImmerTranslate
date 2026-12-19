import browser from "webextension-polyfill";
import { writeSiteRule } from "./libs/ruleEditorStorage";
import {
  PORT_REQUEST_FETCH,
  MSG_GET_HTTPCACHE,
  MSG_PUT_HTTPCACHE,
  MSG_TRANS_TOGGLE,
  MSG_TRANS_TOGGLE_ONLY,
  MSG_OPEN_OPTIONS,
  MSG_SAVE_RULE,
  MSG_EDIT_RULE,
  MSG_TRANS_TOGGLE_STYLE,
  MSG_OPEN_TRANBOX,
  MSG_TRANSBOX_TOGGLE,
  MSG_CONTEXT_MENUS,
  MSG_COMMAND_SHORTCUTS,
  MSG_INSTALL_LOCATION_HOOK,
  MSG_INJECT_CSS,
  MSG_UPDATE_CSP,
  MSG_BUILTINAI_DETECT,
  MSG_BUILTINAI_TRANSLATE,
  CMD_TOGGLE_TRANSLATE,
  CMD_TOGGLE_TRANSLATE_ONLY,
  CMD_TOGGLE_STYLE,
  CMD_OPEN_OPTIONS,
  CMD_OPEN_TRANBOX,
  CMD_TOGGLE_TRANBOX,
  CMD_OPEN_SEPARATE_WINDOW,
  MSG_SET_LOGLEVEL,
  MSG_CLEAR_CACHES,
  MSG_OPEN_SEPARATE_WINDOW,
  MSG_FIT_SEPARATE_WINDOW,
  MSG_UPDATE_SEPARATE_WINDOW_BOUNDS,
  SEPARATE_WINDOW_CONTENT_WIDTH,
  STOKEY_SEPARATE_WINDOW,
  PORT_STREAM_FETCH,
  MSG_UPDATE_ICON,
  MSG_GET_FRAME_ID,
  MSG_VALIDATE_DOCUMENT,
  MSG_TRANS_CURRULE,
} from "./config";
import { getSettingWithDefault, tryInitDefaultData } from "./libs/storage";
import { trySyncSettingAndRules } from "./libs/sync";
import { fetchHandle, fetchStreamNative } from "./libs/fetch";
import { handleRequestPort } from "./libs/requestPort";
import { normalizeHttpStatus } from "./libs/response";
import { tryClearCaches, getHttpCache, putHttpCache } from "./libs/cache";
import { sendTabMsg, broadcastPageCommand, getCurTabId } from "./libs/msg";
import { saveRuleMessage } from "./libs/rules";
import { splitEntryList } from "./libs/siteMatch";
import { INJECT_SOURCE_PREFIX, injectInternalCss } from "./libs/injector";
import { kissLog, logger } from "./libs/log";
import { chromeDetect, chromeTranslate } from "./libs/builtinAI";
import { installStorageCoordinator } from "./libs/storageCoordination";
import { isCurrentPopupDocument } from "./libs/popupDocument";
import { locationHookInjection } from "./libs/locationHook";
import { optionsApisHash } from "./libs/optionsEntry";
import { APP_CONTEXT_KEY } from "./libs/browser";

globalThis[APP_CONTEXT_KEY] = "background";
installStorageCoordinator();

let logLevelRestored = false;
let logLevelRestorePromise = null;
let logLevelRevision = 0;

function applyLogLevel(level) {
  logLevelRevision += 1;
  logLevelRestored = true;
  logger.setLevel(level);
}

function ensureLogLevelRestored() {
  if (logLevelRestored) return Promise.resolve();
  if (!logLevelRestorePromise) {
    const startRevision = logLevelRevision;
    logLevelRestorePromise = getSettingWithDefault()
      .then(({ logLevel }) => {
        if (logLevelRevision === startRevision && logLevel !== undefined) {
          logger.setLevel(logLevel);
        }
        logLevelRestored = true;
      })
      .catch((err) => {
        kissLog("restore logLevel error", err);
      })
      .finally(() => {
        logLevelRestorePromise = null;
      });
  }
  return logLevelRestorePromise;
}

void ensureLogLevelRestored();

let openingOptionsPage = false;

/**
 * Find an already-open options tab without the "tabs" permission.
 * getContexts can see this extension's own documents; a miss falls through to tabs.create.
 * @returns {Promise<number | null>}
 */
async function findOptionsTabId() {
  const base = browser.runtime.getURL("options.html");
  const getContexts = browser.runtime?.getContexts;
  if (typeof getContexts !== "function") return null;
  try {
    const contexts = await getContexts({
      contextTypes: ["TAB"],
    });
    const hit = (contexts || []).find(
      (item) =>
        typeof item?.documentUrl === "string" &&
        (item.documentUrl === base ||
          item.documentUrl.startsWith(`${base}#`) ||
          item.documentUrl.startsWith(`${base}?`)) &&
        Number.isInteger(item?.tabId) &&
        item.tabId >= 0
    );
    if (!hit) return null;
    if (
      Number.isInteger(hit.windowId) &&
      hit.windowId >= 0 &&
      browser.windows?.update
    ) {
      try {
        await browser.windows.update(hit.windowId, { focused: true });
      } catch (err) {
        kissLog("focus options window", err);
      }
    }
    return hit.tabId;
  } catch (err) {
    kissLog("find options tab", err);
    return null;
  }
}

/**
 * Open options.html at a hash. Reuses an existing options tab when one is already open.
 * @param {string} hash
 */
async function openOptionsDeepLink(hash) {
  const url = browser.runtime.getURL(`options.html${hash}`);
  try {
    const tabId = await findOptionsTabId();
    if (tabId != null) {
      await browser.tabs.update(tabId, { active: true, url });
      return;
    }
    await browser.tabs.create({ url });
    return;
  } catch (err) {
    kissLog("open options page in new tab", err);
  }
  if (typeof browser.runtime.openOptionsPage === "function") {
    try {
      await browser.runtime.openOptionsPage();
    } catch (err) {
      kissLog("open options page with runtime API", err);
    }
  }
}

/**
 * Open the extension settings with the native API when available.
 * Fall back to a new tab when the native API is unavailable or fails.
 * A `{ hash: "/apis" }` argument from a translate failure opens the APIs tab.
 * Calls with no hash keep the existing settings open.
 * @param {unknown} [args]
 */
async function openOptionsPage(args) {
  if (openingOptionsPage) return;

  openingOptionsPage = true;
  try {
    const hash = optionsApisHash(args);
    if (hash) {
      await openOptionsDeepLink(hash);
      return;
    }

    if (typeof browser.runtime.openOptionsPage === "function") {
      try {
        await browser.runtime.openOptionsPage();
        return;
      } catch (err) {
        kissLog("open options page with runtime API", err);
      }
    }

    try {
      await browser.tabs.create({
        url: browser.runtime.getURL("options.html"),
      });
    } catch (err) {
      kissLog("open options page in new tab", err);
    }
  } finally {
    openingOptionsPage = false;
  }
}

/**
 * 根据前台翻译的激活状态更新浏览器插件栏图标。
 * @param {boolean} isActive 翻译器是否激活 (是否处于高亮彩色状态)
 * @param {number} tabId 目标标签页 ID
 */
async function updateIcon(isActive, tabId) {
  const suffix = isActive ? "_active" : "";
  const path = {
    16: `images/logo16${suffix}.png`,
    32: `images/logo32${suffix}.png`,
    48: `images/logo48${suffix}.png`,
    128: `images/logo128${suffix}.png`,
    192: `images/logo192${suffix}.png`,
  };
  try {
    await browser.action.setIcon({ path, tabId });
  } catch (err) {
    kissLog("updateIcon error", err);
  }
}

// declarativeNetRequest 动态规则的起始 ID 段，避免 ID 冲突
const CSP_RULE_START_ID = 1;
const ORI_RULE_START_ID = 10000;

const TWO_LEVEL_PUBLIC_SUFFIXES = new Set([
  "com.cn",
  "org.cn",
  "net.cn",
  "gov.cn",
  "edu.cn",
  "co.uk",
  "org.uk",
  "ac.uk",
  "co.jp",
  "ne.jp",
  "or.jp",
  "com.au",
  "net.au",
  "org.au",
  "co.kr",
  "com.tw",
  "com.hk",
  "com.sg",
  "com.br",
]);

/**
 * 从一个 URL 或域名字符串中提取可注册域名 (registrable domain, 即 eTLD+1)。
 * 例如 "https://dict.youdao.com/xxx" -> "youdao.com"、"https://a.b.co.uk" -> "b.co.uk"。
 * 用于 DNR 的 excludedInitiatorDomains，使其能匹配目标站点的所有子域名页面。
 * @param {string} input URL 或域名（可不带协议）
 * @returns {string} 可注册域名；解析失败时返回空字符串
 */
function getRegistrableDomain(input) {
  try {
    const rawHost = new URL(
      /^[a-z]+:\/\//i.test(input) ? input : `https://${input}`
    ).hostname;
    const hostname = rawHost.toLowerCase().replace(/\.+$/, "");
    if (!hostname) return "";
    // IPv4 / IPv6 / localhost 直接返回完整主机名，避免截断成非法后缀。
    if (
      hostname === "localhost" ||
      hostname.includes(":") ||
      /^\d+(?:\.\d+){3}$/.test(hostname)
    ) {
      return hostname;
    }
    const labels = hostname.split(".").filter(Boolean);
    if (labels.length <= 2) return hostname;
    const lastTwo = labels.slice(-2).join(".");
    if (TWO_LEVEL_PUBLIC_SUFFIXES.has(lastTwo) && labels.length >= 3) {
      return labels.slice(-3).join(".");
    }
    return lastTwo;
  } catch (err) {
    kissLog("getRegistrableDomain error", err);
    return "";
  }
}
// 需要从 HTTP 响应头中移除的 CSP (Content-Security-Policy) 键名，用以允许加载第三方翻译接口脚本/发送翻译请求
const CSP_REMOVE_HEADERS = [
  `content-security-policy`,
  `content-security-policy-report-only`,
  `x-webkit-csp`,
  `x-content-security-policy`,
];

// 独立窗口 (TranBox 独立窗口模式) 的全局状态变量
const SEPARATE_WINDOW_SESSION_KEY = `${STOKEY_SEPARATE_WINDOW}_session`;
let separateWindowId = null; // 当前已打开窗口的 ID
let lastKnownBounds = null; // 缓存窗口最后一次有效的屏幕位置坐标与大小
let separateWindowFitPending = false; // Whether a default-sized window still needs content fitting.
let separateWindowFitSize = null;
let separateWindowBoundsRevision = 0;
let separateWindowBoundsRead = 0;
let separateWindowHydrated = false;
let separateWindowHydratePromise = null;
let separateWindowOpenPromise = null;
let separateWindowSessionTimer = null;
let separateWindowSessionQueue = Promise.resolve();

function getSessionStorage() {
  return browser.storage?.session || null;
}

function flushSeparateWindowSession() {
  const sessionStorage = getSessionStorage();
  if (!sessionStorage) return;

  const snapshot =
    separateWindowId === null
      ? null
      : {
          separateWindowId,
          lastKnownBounds,
          separateWindowFitPending,
          separateWindowFitSize,
        };

  separateWindowSessionQueue = separateWindowSessionQueue
    .catch(() => {})
    .then(() => {
      if (snapshot === null) {
        if (typeof sessionStorage.remove === "function") {
          return sessionStorage.remove([SEPARATE_WINDOW_SESSION_KEY]);
        }
        return undefined;
      }
      if (typeof sessionStorage.set === "function") {
        return sessionStorage.set({
          [SEPARATE_WINDOW_SESSION_KEY]: snapshot,
        });
      }
      return undefined;
    })
    .catch((err) => {
      kissLog("save separate window session state", err);
    });
}

function persistSeparateWindowSession({ immediate = false } = {}) {
  if (separateWindowSessionTimer !== null) {
    clearTimeout(separateWindowSessionTimer);
    separateWindowSessionTimer = null;
  }
  if (immediate || separateWindowId === null) {
    flushSeparateWindowSession();
    return;
  }
  separateWindowSessionTimer = setTimeout(() => {
    separateWindowSessionTimer = null;
    flushSeparateWindowSession();
  }, 150);
}

async function findSeparateWindowIdFromContexts() {
  const getContexts = browser.runtime?.getContexts;
  if (typeof getContexts !== "function") return null;
  try {
    const popupBase = browser.runtime.getURL("popup.html");
    const contexts = await getContexts({
      documentUrls: [`${popupBase}#tranbox`],
    });
    const hit = (contexts || []).find(
      (item) => Number.isInteger(item?.windowId) && item.windowId >= 0
    );
    if (hit) return hit.windowId;

    const allContexts = await getContexts({});
    const hashHit = (allContexts || []).find(
      (item) =>
        typeof item?.documentUrl === "string" &&
        item.documentUrl.startsWith(popupBase) &&
        item.documentUrl.includes("#tranbox") &&
        Number.isInteger(item?.windowId) &&
        item.windowId >= 0
    );
    return hashHit ? hashHit.windowId : null;
  } catch (err) {
    kissLog("find separate window context", err);
    return null;
  }
}

async function ensureSeparateWindowState() {
  if (separateWindowHydrated) return;
  if (!separateWindowHydratePromise) {
    separateWindowHydratePromise = (async () => {
      try {
        const sessionStorage = getSessionStorage();
        if (
          separateWindowId === null &&
          typeof sessionStorage?.get === "function"
        ) {
          const stored = await sessionStorage.get(SEPARATE_WINDOW_SESSION_KEY);
          const saved = stored?.[SEPARATE_WINDOW_SESSION_KEY];
          if (
            separateWindowId === null &&
            saved &&
            Number.isInteger(saved.separateWindowId)
          ) {
            separateWindowId = saved.separateWindowId;
            lastKnownBounds = saved.lastKnownBounds || null;
            separateWindowFitPending = Boolean(saved.separateWindowFitPending);
            separateWindowFitSize = saved.separateWindowFitSize || null;
          }
        }

        if (separateWindowId === null) {
          const contextWindowId = await findSeparateWindowIdFromContexts();
          if (separateWindowId === null && contextWindowId !== null) {
            separateWindowId = contextWindowId;
            try {
              const win = await browser.windows.get(contextWindowId);
              if (
                win &&
                win.state === "normal" &&
                [win.left, win.top, win.width, win.height].every(
                  Number.isFinite
                )
              ) {
                lastKnownBounds = {
                  left: Math.round(win.left),
                  top: Math.round(win.top),
                  width: Math.round(win.width),
                  height: Math.round(win.height),
                };
              }
            } catch {
              // 窗口可能在恢复期间已关闭，由后续调用处理。
            }
            persistSeparateWindowSession();
          }
        }
      } catch (err) {
        kissLog("hydrate separate window state", err);
      } finally {
        separateWindowHydrated = true;
        separateWindowHydratePromise = null;
      }
    })();
  }
  await separateWindowHydratePromise;
}

// Start near the expected content size to reduce visible resizing during rendering.
// MSG_FIT_SEPARATE_WINDOW adjusts the initial height after layout.
// Subsequent resizing uses the full window without a fixed content width cap.
const SEPARATE_WINDOW_CHROME_ALLOWANCE = 24;
const DEFAULT_SEPARATE_WINDOW_BOUNDS = {
  left: 100,
  top: 100,
  width: SEPARATE_WINDOW_CONTENT_WIDTH + SEPARATE_WINDOW_CHROME_ALLOWANCE,
  height: 720,
};

/**
 * Center a new window over the last focused browser window.
 *
 * Fixed coordinates can place it on the wrong monitor. The background service
 * worker has no screen object, so use the focused window's bounds instead.
 *
 * @param {{width: number, height: number}} bounds Desired window size.
 * @returns {Promise<{left: number, top: number}|null>} Centered coordinates, if available.
 */
async function centerOnFocusedWindow({ width, height }) {
  try {
    const focused = await browser.windows.getLastFocused();
    if (
      !focused ||
      typeof focused.left !== "number" ||
      typeof focused.top !== "number" ||
      typeof focused.width !== "number" ||
      typeof focused.height !== "number"
    ) {
      return null;
    }

    return {
      left: Math.round(focused.left + (focused.width - width) / 2),
      top: Math.round(focused.top + (focused.height - height) / 2),
    };
  } catch (err) {
    kissLog("center separate window", err);
    return null;
  }
}

/**
 * Fit the separate window to its rendered content.
 *
 * Content height depends on language, browser zoom, and system font size.
 * The page measures its layout after opening and sends the required bounds.
 *
 * Fit only when opened with default bounds, preserving any saved user size.
 *
 * @param {Object} args Measured size including window chrome, and available screen bounds.
 * @returns {Promise<void>}
 */
async function fitSeparateWindow(args) {
  await ensureSeparateWindowState();
  if (!separateWindowFitPending || separateWindowId === null) return;

  const { width, height, availWidth, availHeight, availLeft, availTop } =
    args || {};
  if (!Number.isFinite(width) || !Number.isFinite(height)) return;
  const windowId = separateWindowId;
  const initialSize = separateWindowFitSize;
  separateWindowFitPending = false;
  persistSeparateWindowSession();

  // Leave room around the screen edges and taskbar.
  const maxWidth = Number.isFinite(availWidth) ? availWidth - 40 : Infinity;
  const maxHeight = Number.isFinite(availHeight) ? availHeight - 80 : Infinity;
  const nextWidth = Math.round(Math.max(360, Math.min(width, maxWidth)));
  const nextHeight = Math.round(Math.max(320, Math.min(height, maxHeight)));

  try {
    const win = await browser.windows.get(windowId);
    // Preserve windows that are no longer in their normal state.
    if (windowId !== separateWindowId || !win || win.state !== "normal") return;
    // A resize can arrive before this request or while its window read is pending.
    if (!initialSize || initialSize !== separateWindowFitSize) return;
    if (
      Math.round(win.width) !== initialSize.width ||
      Math.round(win.height) !== initialSize.height
    ) {
      cacheSeparateWindowBounds(win);
      return;
    }

    const nextBounds = {
      width: nextWidth,
      height: nextHeight,
    };
    // Widening a new window can move its right or bottom edge off-screen.
    // Use the measured screen origin to support monitors with negative offsets.
    if (Number.isFinite(availLeft) && Number.isFinite(availWidth)) {
      nextBounds.left = Math.round(
        Math.max(
          availLeft + 20,
          Math.min(win.left, availLeft + availWidth - nextWidth - 20)
        )
      );
    }
    if (Number.isFinite(availTop) && Number.isFinite(availHeight)) {
      nextBounds.top = Math.round(
        Math.max(
          availTop + 40,
          Math.min(win.top, availTop + availHeight - nextHeight - 40)
        )
      );
    }
    // Bounds events from our own update must not count as a user resize.
    separateWindowFitSize = null;
    persistSeparateWindowSession();
    const boundsRevision = separateWindowBoundsRevision;
    const updatedWindow = await browser.windows.update(windowId, nextBounds);
    if (boundsRevision === separateWindowBoundsRevision) {
      cacheSeparateWindowBounds(updatedWindow);
    } else if (windowId === separateWindowId) {
      await updateCacheFromActual(windowId);
    }
    kissLog("Separate window fitted to content", { nextWidth, nextHeight });
  } catch (err) {
    kissLog("fit separate window", err);
  }
}

// Cache the actual browser result even when onBoundsChanged is unavailable.
function cacheSeparateWindowBounds(win) {
  if (!win || win.id !== separateWindowId) return;
  if (win.state && win.state !== "normal") {
    separateWindowFitPending = false;
    separateWindowFitSize = null;
    persistSeparateWindowSession();
    return;
  }
  if (
    win.state !== "normal" ||
    ![win.left, win.top, win.width, win.height].every(Number.isFinite)
  ) {
    return;
  }
  if (
    separateWindowFitSize &&
    (Math.round(win.width) !== separateWindowFitSize.width ||
      Math.round(win.height) !== separateWindowFitSize.height)
  ) {
    separateWindowFitPending = false;
    separateWindowFitSize = null;
  }
  lastKnownBounds = {
    left: Math.round(win.left),
    top: Math.round(win.top),
    width: Math.round(win.width),
    height: Math.round(win.height),
  };
  separateWindowBoundsRevision += 1;
  persistSeparateWindowSession();
}

/**
 * 将独立窗口的位置及宽高数据持久化保存到 storage.local 中。
 * @param {Object} bounds 坐标大小数据
 */
async function persistSeparateWindowBounds(bounds) {
  if (!bounds) return;
  try {
    await browser.storage.local.set({ [STOKEY_SEPARATE_WINDOW]: bounds });
    kissLog("Final separate window bounds saved to storage", bounds);
  } catch (err) {
    kissLog("Save separate window bounds error", err);
  }
}

/**
 * 读取上次保存的窗口位置与大小，启动/聚焦翻译独立窗口。
 * 并发调用复用同一在途 Promise，避免连点快捷键打开两个独立窗口。
 */
function openSeparateWindowWithSavedBounds() {
  if (separateWindowOpenPromise) {
    return separateWindowOpenPromise;
  }
  separateWindowOpenPromise = (async () => {
    try {
      await ensureSeparateWindowState();

      // 窗口单例机制。若窗口已存在，直接聚焦避免重复创建。
      if (separateWindowId !== null) {
        const allWindows = await browser.windows.getAll();
        const existingWin = allWindows.find((w) => w.id === separateWindowId);
        if (existingWin) {
          await browser.windows.update(separateWindowId, { focused: true });
          kissLog("Separate window is ready");
          return existingWin;
        }
        separateWindowId = null;
        lastKnownBounds = null;
        separateWindowFitPending = false;
        separateWindowFitSize = null;
        persistSeparateWindowSession({ immediate: true });
      }

      const stored = await browser.storage.local.get(STOKEY_SEPARATE_WINDOW);
      const saved = stored && stored[STOKEY_SEPARATE_WINDOW];
      const bounds = Object.assign(
        {},
        DEFAULT_SEPARATE_WINDOW_BOUNDS,
        saved || {}
      );

      // Center and fit only on the first opening, preserving saved user bounds.
      if (!saved) {
        const centered = await centerOnFocusedWindow(bounds);
        if (centered) Object.assign(bounds, centered);
      }

      const win = await browser.windows.create({
        url: "popup.html#tranbox",
        type: "popup", // 以弹出窗口（无地址栏、无工具栏）形式创建
        left: Math.round(bounds.left),
        top: Math.round(bounds.top),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
        focused: true,
      });

      separateWindowId = win.id;
      lastKnownBounds = {
        left: win.left,
        top: win.top,
        width: win.width,
        height: win.height,
      };
      // Use the browser's actual creation size, which can differ from the request.
      // Repeated initial bounds and position-only changes still allow fitting.
      separateWindowFitPending = !saved;
      separateWindowFitSize = saved
        ? null
        : { width: Math.round(win.width), height: Math.round(win.height) };
      persistSeparateWindowSession({ immediate: true });

      return win;
    } catch (err) {
      kissLog("open separate window error", err);
    } finally {
      separateWindowOpenPromise = null;
    }
  })();
  return separateWindowOpenPromise;
}

const MAX_BOUNDS_REFRESH_RETRIES = 3;

/**
 * 从实际的窗口实例中同步并更新内存缓存的坐标尺寸。
 * @param {number} windowId 窗口 ID
 * @param {number} [attempt=0] 当前重试次数
 */
async function updateCacheFromActual(windowId, attempt = 0) {
  const read = ++separateWindowBoundsRead;
  const revision = separateWindowBoundsRevision;
  try {
    const win = await browser.windows.get(windowId);
    if (read !== separateWindowBoundsRead || windowId !== separateWindowId)
      return;
    if (revision !== separateWindowBoundsRevision) {
      if (attempt >= MAX_BOUNDS_REFRESH_RETRIES) return;
      // Another update may have cached an older snapshot while this read was
      // pending. Read again instead of dropping the only notification of a move.
      return updateCacheFromActual(windowId, attempt + 1);
    }
    cacheSeparateWindowBounds(win);
  } catch (e) {
    // 忽略窗口已被关闭时的查询异常
  }
}

/**
 * 监听窗口大小及位置移动变化。
 * 此时只实时更新内存中的 lastKnownBounds 缓存，不频繁写入 Storage，防止 Storage API 限频报错。
 */
browser.windows?.onBoundsChanged?.addListener?.((win) => {
  if (!separateWindowHydrated) {
    void ensureSeparateWindowState().then(() => {
      cacheSeparateWindowBounds(win);
    });
    return;
  }
  cacheSeparateWindowBounds(win);
});

/**
 * 监听窗口关闭事件。
 * 在独立窗口彻底销毁后，才将最终的 lastKnownBounds 写入磁盘（Storage.local）中持久化，
 * 并释放全局引用。该时机设计得非常好，能极大节约 IO 开销。
 */
browser.windows?.onRemoved?.addListener?.(async (windowId) => {
  await ensureSeparateWindowState();
  if (windowId === separateWindowId) {
    const bounds = lastKnownBounds;
    separateWindowId = null;
    lastKnownBounds = null;
    separateWindowFitPending = false;
    separateWindowFitSize = null;
    persistSeparateWindowSession();
    await persistSeparateWindowBounds(bounds);
  }
});

// onInstalled、onStartup 与设置页可能同时重建菜单。后一次必须等前一次
// 的 create 回调结束，否则 Chrome 会在 removeAll 之后叠上两套相同项。
let contextMenusQueue = Promise.resolve();

/**
 * 动态增删及配置右键快捷菜单。
 * @param {number} contextMenuType 菜单类型标识 (1: 简易模式, 2: 完整模式)
 */
async function addContextMenus(contextMenuType = 1) {
  const task = contextMenusQueue
    .catch(() => {})
    .then(() => rebuildContextMenus(contextMenuType));
  contextMenusQueue = task;
  return task;
}

/**
 * 清空现有右键菜单后，按当前模式重新创建。调用方需保证不会并发进入。
 * @param {number} contextMenuType 菜单类型标识 (1: 简易模式, 2: 完整模式)
 */
async function rebuildContextMenus(contextMenuType = 1) {
  try {
    // 添加右键菜单前，务必先全部清空，防止因为重复添加相同 ID 菜单导致插件崩溃
    await browser.contextMenus.removeAll();
  } catch (err) {
    kissLog("remove contextMenus", err);
  }

  for (const item of contextMenuItems(contextMenuType)) {
    try {
      await createContextMenuItem(item);
    } catch (err) {
      kissLog("create contextMenus", err);
    }
  }
}

function validTabId(tab) {
  return Number.isInteger(tab?.id) && tab.id >= 0 ? tab.id : undefined;
}

/**
 * 右键菜单动作。菜单项和点击都从这里取。
 * 显隐划词面板只留给快捷键，不在这张表里。
 */
const contextMenuActions = {
  [CMD_TOGGLE_TRANSLATE]: {
    handle: (_info, tabId) => broadcastPageCommand(MSG_TRANS_TOGGLE, tabId),
    modes: {
      1: { title: "toggle_translate", contexts: ["page"] },
      2: { title: "toggle_translate", contexts: ["page", "selection"] },
    },
  },
  [CMD_TOGGLE_TRANSLATE_ONLY]: {
    handle: (_info, tabId) =>
      broadcastPageCommand(MSG_TRANS_TOGGLE_ONLY, tabId),
    modes: {
      2: { title: "toggle_translate_only", contexts: ["page", "selection"] },
    },
  },
  [CMD_TOGGLE_STYLE]: {
    handle: (_info, tabId) =>
      broadcastPageCommand(MSG_TRANS_TOGGLE_STYLE, tabId),
    modes: {
      2: { title: "toggle_style", contexts: ["page", "selection"] },
    },
  },
  [CMD_OPEN_TRANBOX]: {
    handle: (info, tabId) =>
      sendTabMsg(
        MSG_OPEN_TRANBOX,
        { text: info.selectionText },
        undefined,
        tabId
      ),
    modes: {
      1: { title: "translate_selection", contexts: ["selection"] },
      2: { title: "open_tranbox", contexts: ["page", "selection"] },
    },
  },
  [CMD_OPEN_OPTIONS]: {
    handle: () => openOptionsPage(),
    modes: {
      2: { title: "open_options", contexts: ["page", "selection"] },
    },
  },
};

/**
 * 按菜单模式返回要创建的项。文案与上下文和原先的 create 调用保持一致。
 * @param {number} contextMenuType 菜单类型标识 (0: 禁用, 1: 简易模式, 2: 完整模式)
 * @returns {Array<object>}
 */
function contextMenuItems(contextMenuType) {
  if (contextMenuType !== 1 && contextMenuType !== 2) return [];
  const items = [];
  for (const [id, action] of Object.entries(contextMenuActions)) {
    if (contextMenuType === 2 && id === CMD_OPEN_OPTIONS) {
      items.push({
        id: "options_separator",
        type: "separator",
        contexts: ["page", "selection"],
      });
    }
    const presentation = action.modes[contextMenuType];
    if (!presentation) continue;
    items.push({
      id,
      title: browser.i18n.getMessage(presentation.title),
      contexts: [...presentation.contexts],
    });
  }
  return items;
}

/**
 * 监听全局右键菜单的点击项，按菜单 id 走 contextMenuActions。
 */
browser?.contextMenus?.onClicked?.addListener?.((info, tab) => {
  const action = contextMenuActions[info.menuItemId];
  if (!action) return;
  Promise.resolve(action.handle(info, validTabId(tab))).catch((err) =>
    kissLog("context menu action error", info.menuItemId, err)
  );
});

/**
 * 等右键项真正注册完成。
 * contextMenus.create 会立刻返回 id，菜单要等回调才落定。
 * @param {object} item contextMenus.create 的参数
 * @returns {Promise<void>}
 */
function createContextMenuItem(item) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve();
    };

    try {
      browser.contextMenus.create(item, () => {
        const lastError = contextMenuLastError();
        finish(
          lastError ? new Error(lastError.message || String(lastError)) : null
        );
      });
    } catch (callbackError) {
      try {
        browser.contextMenus.create(item);
      } catch (error) {
        finish(error || callbackError);
        return;
      }
      finish(null);
    }
  });
}

/**
 * 在 create 回调里同步读取 lastError。优先用 chrome，避免 polyfill 把该属性缓存住。
 * @returns {{message?: string}|undefined}
 */
function contextMenuLastError() {
  const runtime = globalThis.chrome?.runtime ?? browser.runtime;
  return runtime?.lastError;
}

let cspRulesQueue = Promise.resolve();

function normalizeOriginHeader(input) {
  try {
    const parsed = new URL(
      /^[a-z]+:\/\//i.test(input) ? input : `https://${input}`
    );
    return parsed.origin && parsed.origin !== "null" ? parsed.origin : "";
  } catch (err) {
    kissLog("normalizeOriginHeader error", input, err);
    return "";
  }
}

/**
 * 动态更新浏览器的 CSP (Content Security Policy) 和跨域 Origin 修改策略。
 * 利用 Chrome MV3 declarativeNetRequest (DNR) 动态配置规则，
 * 实现“剥离第三方 CSP 限制”和“伪装 Origin 请求头以绕过跨域防护”的能力。
 * 并发调用通过队列串行执行，避免旧规则读取与批量更新相互覆盖。
 * @param {Object} params
 * @param {Array<string>|string} params.csplist 需移除 CSP 响应头的域名规则列表
 * @param {Array<string>|string} params.orilist 需伪装 Origin 请求头的请求过滤列表
 */
function updateCspRules(params = {}) {
  const task = cspRulesQueue.catch(() => {}).then(() => applyCspRules(params));
  cspRulesQueue = task;
  return task;
}

async function applyCspRules({ csplist, orilist } = {}) {
  try {
    // 1. 获取当前所有已注册的动态 DNR 规则
    const oldRules = await browser.declarativeNetRequest.getDynamicRules();

    const rulesToAdd = [];
    const idsToRemove = [];

    // 2. 构造并处理 CSP 移除过滤规则
    if (csplist !== undefined) {
      const processedCspList = Array.isArray(csplist)
        ? csplist
        : typeof csplist === "string"
          ? splitEntryList(csplist)
          : [];

      // 获取所有属于 CSP 段的旧规则 ID，准备予以清理
      const oldCspRuleIds = oldRules
        .filter(
          (rule) => rule.id >= CSP_RULE_START_ID && rule.id < ORI_RULE_START_ID
        )
        .map((rule) => rule.id);
      idsToRemove.push(...oldCspRuleIds);

      // 为每个目标 url 分配新的规则 ID 并构造 removeHeaders 行动
      const newCspRules = processedCspList.map((url, index) => ({
        id: CSP_RULE_START_ID + index,
        action: {
          type: "modifyHeaders",
          responseHeaders: CSP_REMOVE_HEADERS.map((header) => ({
            operation: "remove",
            header,
          })),
        },
        condition: {
          urlFilter: url,
          resourceTypes: ["main_frame", "sub_frame"],
        },
      }));
      rulesToAdd.push(...newCspRules);
    }

    // 3. 构造并处理 Origin 请求头重写伪装规则
    if (orilist !== undefined) {
      const processedOriList = Array.isArray(orilist)
        ? orilist
        : typeof orilist === "string"
          ? splitEntryList(orilist)
          : [];

      // 获取所有属于 Origin 修改段的旧规则 ID，准备清理
      const oldOriRuleIds = oldRules
        .filter((rule) => rule.id >= ORI_RULE_START_ID)
        .map((rule) => rule.id);
      idsToRemove.push(...oldOriRuleIds);

      // 将发往特定翻译源的 xmlhttprequest 请求的 Origin 修改为目标源 origin，伪装成同源请求
      const newOriRules = processedOriList
        .map((url) => ({
          url,
          origin: normalizeOriginHeader(url),
        }))
        .filter(({ origin }) => Boolean(origin))
        .map(({ url, origin }, index) => {
          const condition = {
            urlFilter: url,
            resourceTypes: ["xmlhttprequest"],
          };

          // 仅对“非目标站点本身”的页面发起的请求伪装 Origin。
          // 否则会篡改用户在目标站点（如有道）自身页面上发出的请求的 Origin，
          // 反而触发该站点的跨域校验失败 (CORS AllowOriginMismatch)。详见 issue #759。
          const initiatorDomain = getRegistrableDomain(origin);
          if (initiatorDomain) {
            condition.excludedInitiatorDomains = [initiatorDomain];
          }

          return {
            id: ORI_RULE_START_ID + index,
            action: {
              type: "modifyHeaders",
              requestHeaders: [
                { header: "Origin", operation: "set", value: origin },
              ],
            },
            condition,
          };
        });
      rulesToAdd.push(...newOriRules);
    }

    // 批量更新 DNR 规则。更新失败时由 catch 捕获，基础功能仍可继续。
    if (idsToRemove.length > 0 || rulesToAdd.length > 0) {
      await browser.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: idsToRemove,
        addRules: rulesToAdd,
      });
    }
  } catch (err) {
    kissLog("update csp rules", err);
  }
}

/**
 * 把浏览器界面语言收成项目支持的两种界面语言。
 * @returns {Promise<"zh" | "en">}
 */
async function getUiLanguage() {
  try {
    const lang = await browser.i18n.getUILanguage();
    return lang.startsWith("zh") ? "zh" : "en";
  } catch (err) {
    kissLog("get UI language error", err);
    return "en";
  }
}

/**
 * 监听扩展安装/升级事件 (onInstalled)。
 * 此时触发数据库默认初始化、右键菜单生成与 CSP 网络过滤器注册。
 */
browser.runtime.onInstalled.addListener(async (details) => {
  const uiLang = await getUiLanguage();
  await tryInitDefaultData(uiLang);

  const { contextMenuType, csplist, orilist } = await getSettingWithDefault();

  await Promise.allSettled([
    addContextMenus(contextMenuType),
    updateCspRules({ csplist, orilist }),
  ]);

  if (details?.reason === "install") {
    try {
      await browser.tabs.create({
        url: browser.runtime.getURL("options.html#/welcome"),
      });
    } catch (err) {
      kissLog("open welcome page", err);
    }
  }
});

/**
 * 监听浏览器/扩展启动事件 (onStartup)。
 * 此时从本地恢复日志级别、清空不需要的翻译长缓存、重建右键菜单，并与云端同步设置与本地规则。
 */
browser.runtime.onStartup.addListener(async () => {
  const { clearCache, contextMenuType, csplist, orilist, logLevel } =
    await getSettingWithDefault();

  applyLogLevel(logLevel);

  await Promise.allSettled([
    clearCache ? tryClearCaches() : Promise.resolve(),
    addContextMenus(contextMenuType),
    updateCspRules({ csplist, orilist }),
    trySyncSettingAndRules(),
  ]);
});

/**
 * 辅助函数：向前台目标标签页注入指定的 JS 脚本或样式逻辑。
 * 优先定向到消息发送方所在的标签页与 frame，避免切页后错注到其他标签页。
 * @param {Function} func 待注入的函数
 * @param {*} args 传递给注入函数的入参（数组时展开传递）
 * @param {Object} [sender] runtime.onMessage 的发送方上下文
 */
const injectToCurrentTab = async (func, args, sender) => {
  const tabId = validTabId(sender?.tab) ?? (await getCurTabId());
  if (!Number.isInteger(tabId)) return;
  const target = Number.isInteger(sender?.frameId)
    ? { tabId, frameIds: [sender.frameId] }
    : { tabId, allFrames: true };
  return browser.scripting.executeScript({
    target,
    func,
    args: Array.isArray(args) ? args : [args],
    world: "MAIN", // 运行在前台页面的真实主环境 (MAIN world)，而非隔离环境 (ISOLATED)
  });
};

// 后台消息指令与对应处理器映射表
const messageHandlers = {
  [MSG_GET_FRAME_ID]: (_args, sender) =>
    Number.isInteger(sender?.frameId) ? sender.frameId : undefined,
  [MSG_VALIDATE_DOCUMENT]: (args, sender) =>
    isCurrentPopupDocument(sender?.tab?.id, args),
  [MSG_GET_HTTPCACHE]: (args) => getHttpCache(args), // 读取翻译 HTTP 缓存
  [MSG_PUT_HTTPCACHE]: (args) => putHttpCache(args), // 存入翻译 HTTP 缓存
  [MSG_OPEN_OPTIONS]: (args) => openOptionsPage(args), // 打开设置选项页
  [MSG_SAVE_RULE]: (args) => saveRuleMessage(args), // 写入/保存规则
  [MSG_EDIT_RULE]: (args) => writeSiteRule(args),
  [MSG_INSTALL_LOCATION_HOOK]: (_args, sender) => {
    const injection = locationHookInjection(sender);
    if (!injection) return;
    return browser.scripting.executeScript(injection);
  },
  [MSG_INJECT_CSS]: (args, sender) =>
    injectToCurrentTab(injectInternalCss, [args, INJECT_SOURCE_PREFIX], sender), // 注入 CSS 样式到前台
  [MSG_UPDATE_CSP]: (args) => updateCspRules(args), // 触发 CSP 重写规则变更
  [MSG_CONTEXT_MENUS]: (args) => addContextMenus(args), // 切换右键菜单样式
  [MSG_COMMAND_SHORTCUTS]: () => browser.commands.getAll(), // 获取 manifest 注册的所有快捷键
  [MSG_BUILTINAI_DETECT]: (args) => chromeDetect(args), // 触发 Chrome 127+ 内置 Gemini AI 语言检测
  [MSG_BUILTINAI_TRANSLATE]: (args) => chromeTranslate(args), // 触发 Chrome 内置 AI 翻译接口
  [MSG_SET_LOGLEVEL]: (args) => applyLogLevel(args), // 修改运行时的日志记录等级
  [MSG_CLEAR_CACHES]: () => tryClearCaches(), // 清空翻译缓存
  [MSG_OPEN_SEPARATE_WINDOW]: () => openSeparateWindowWithSavedBounds(), // 打开独立翻译小窗口
  [MSG_FIT_SEPARATE_WINDOW]: (args) => fitSeparateWindow(args), // Fit the separate window to its content.
  [MSG_UPDATE_SEPARATE_WINDOW_BOUNDS]: async (args) => {
    await ensureSeparateWindowState();
    return args?.windowId === separateWindowId
      ? updateCacheFromActual(args.windowId)
      : undefined;
  },
  [MSG_UPDATE_ICON]: (args, sender) => {
    const tabId = validTabId(sender?.tab);
    if (tabId === undefined) return;
    return updateIcon(args, tabId);
  }, // 变更页面的插件高亮图标
  // Content scripts publish the current page rule so an open toolbar popup can
  // listen. The popup receives the same runtime message; nothing else to do.
  [MSG_TRANS_CURRULE]: () => undefined,
};

/**
 * 注册全局统一的 runtime.onMessage 消息通道监听器。
 * 非 async 实现：未知 action 或非对象消息直接返回 undefined，避免吞掉其它监听器的应答。
 */
browser.runtime.onMessage.addListener((message, sender) => {
  if (!message || typeof message !== "object") {
    return undefined;
  }
  const { action, args } = message;
  const handler = Object.prototype.hasOwnProperty.call(messageHandlers, action)
    ? messageHandlers[action]
    : null;
  if (!handler) {
    return undefined;
  }

  if (action !== MSG_SET_LOGLEVEL) {
    void ensureLogLevelRestored();
  }

  // 执行对应的处理器并回传结果给发送方 (Content Script / Popup)
  return Promise.resolve().then(() => handler(args, sender));
});

/**
 * 监听浏览器系统快捷键事件 (browser.commands)。
 * 用户在 manifest 中声明的快捷键按下时，后台直接将对应的翻译指令广播给前台 content 脚本。
 */
browser.commands?.onCommand?.addListener?.((command, tab) => {
  const tabId = validTabId(tab);
  let result;
  switch (command) {
    case CMD_TOGGLE_TRANSLATE:
      result = broadcastPageCommand(MSG_TRANS_TOGGLE, tabId);
      break;
    case CMD_TOGGLE_TRANSLATE_ONLY:
      result = broadcastPageCommand(MSG_TRANS_TOGGLE_ONLY, tabId);
      break;
    case CMD_OPEN_TRANBOX:
      result = sendTabMsg(MSG_OPEN_TRANBOX, undefined, undefined, tabId);
      break;
    case CMD_TOGGLE_TRANBOX:
      result = sendTabMsg(MSG_TRANSBOX_TOGGLE, undefined, undefined, tabId);
      break;
    case CMD_TOGGLE_STYLE:
      result = broadcastPageCommand(MSG_TRANS_TOGGLE_STYLE, tabId);
      break;
    case CMD_OPEN_OPTIONS:
      result = openOptionsPage();
      break;
    case CMD_OPEN_SEPARATE_WINDOW:
      result = messageHandlers[MSG_OPEN_SEPARATE_WINDOW]();
      break;
    default:
      return;
  }
  Promise.resolve(result).catch((err) =>
    kissLog("command action error", command, err)
  );
});

/**
 * 专门处理 SSE/翻译大模型的流式数据请求通道。
 * 使用 for-await 逐帧读取流式 chunk，通过 port.postMessage 实时推送到前台，避免 onMessage 一次性通信无法传输流数据的限制。
 * @param {Port} port 专属长连接通信端口
 * @param {Object} args 流式请求参数 (包含接口 input, fetch 配置 init 等)
 */
async function handleStreamFetch(port, args) {
  const { input, init, opts } = args || {};
  const controller = new AbortController();
  let disconnected = false;
  const handleDisconnect = () => {
    disconnected = true;
    // 前台 Port 断开代表调用方已停止消费流，必须同步中止后台 fetch。
    controller.abort();
  };
  const safePostMessage = (message) => {
    if (disconnected) return false;
    try {
      port.postMessage(message);
      return true;
    } catch {
      handleDisconnect();
      try {
        port.disconnect();
      } catch {
        /* 对端可能已经断开。 */
      }
      return false;
    }
  };
  port.onDisconnect.addListener(handleDisconnect);

  try {
    // 立即断开的端口不能触发外部 HTTP 副作用。
    await Promise.resolve();
    if (disconnected) return;
    for await (const chunk of fetchStreamNative(input, init, {
      httpTimeout: opts?.httpTimeout,
      signal: controller.signal,
    })) {
      if (disconnected) break;
      // 实时向发送端传送当前收到的流式增量文本块
      if (!safePostMessage({ type: "delta", data: chunk })) break;
    }
    // 只有 Port 仍连接时才发送完成信号，避免断开后继续 postMessage。
    safePostMessage({ type: "done" });
  } catch (error) {
    // 只要端口尚未断开（包括后台超时导致的 AbortError），必须回报错误避免前台永久挂起。
    if (!disconnected) {
      const status = normalizeHttpStatus(error?.status);
      safePostMessage({
        type: "error",
        error: {
          message: error?.message || String(error),
          name: error?.name || "Error",
          ...(status ? { status } : {}),
        },
      });
    }
  } finally {
    port.onDisconnect.removeListener?.(handleDisconnect);
  }
}

/**
 * 监听 runtime.onConnect 连接事件。
 * 普通请求使用独立可取消端口；流式端口继续逐帧传输响应。
 */
browser.runtime.onConnect.addListener((port) => {
  if (port.name === PORT_REQUEST_FETCH) {
    handleRequestPort(port, fetchHandle);
    return;
  }
  if (port.name === PORT_STREAM_FETCH) {
    let started = false;
    const cleanup = () => {
      port.onMessage.removeListener?.(onMessage);
      port.onDisconnect.removeListener?.(onDisconnect);
    };
    const onDisconnect = () => {
      cleanup();
    };
    const onMessage = (message) => {
      if (!started && message?.action === "start") {
        started = true;
        cleanup();
        handleStreamFetch(port, message.args);
      }
    };
    port.onDisconnect.addListener(onDisconnect);
    port.onMessage.addListener(onMessage);
  }
});
