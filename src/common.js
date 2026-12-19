import { APP_NAME } from "./config/app";
import { getFabWithDefault, getSettingWithDefault } from "./libs/storage";
import { isIframe } from "./libs/iframe";
import { startPageRuntime } from "./libs/pageRuntime";
import { runSubtitle } from "./subtitle/subtitle";
import { logger } from "./libs/log";
import { normalizeFabConfig } from "./config/fab";

/**
 * 在页面右上角弹出 Shadow DOM 隔离的 M3 轻浮卡错误提示，悬停暂停 8 秒倒计时。
 * @param {string} message 错误内容信息
 */
function showErr(message) {
  const hostId = `${APP_NAME}-message`;
  const existing = document.getElementById(hostId);
  if (existing) {
    existing.remove();
  }

  const host = document.createElement("div");
  host.id = hostId;
  host.className = "notranslate";
  Object.assign(host.style, {
    all: "initial",
    position: "fixed",
    top: "16px",
    right: "16px",
    zIndex: "2147483647",
    pointerEvents: "none",
  });

  const shadow = host.attachShadow({ mode: "open" });
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colors = prefersDark
    ? {
        bg: "#171B22",
        border: "#531B18",
        text: "#EDF1F7",
        muted: "#9AA6B8",
        err: "#F8A39D",
        track: "rgba(248, 163, 157, 0.35)",
        hover: "rgba(237, 241, 247, 0.08)",
        shadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
      }
    : {
        bg: "#FFFFFF",
        border: "#FECDCA",
        text: "#14181F",
        muted: "#525B69",
        err: "#B42318",
        track: "rgba(180, 35, 24, 0.28)",
        hover: "rgba(20, 24, 31, 0.06)",
        shadow: "0 10px 28px rgba(20, 24, 31, 0.14)",
      };

  const DURATION_MS = 8000;
  const style = document.createElement("style");
  style.textContent = `
    .toast {
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: min(340px, calc(100vw - 32px));
      padding: 11px 12px 13px;
      border-radius: 12px;
      border: 1px solid ${colors.border};
      background: ${colors.bg};
      color: ${colors.text};
      box-shadow: ${colors.shadow};
      font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
      pointer-events: auto;
      opacity: ${reducedMotion ? "1" : "0"};
      transform: ${reducedMotion ? "none" : "translateY(-8px) scale(0.98)"};
      transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .toast.is-open {
      opacity: 1;
      transform: none;
    }
    .toast.is-closing {
      opacity: 0;
      transform: ${reducedMotion ? "none" : "translateY(-6px) scale(0.98)"};
    }
    .dot {
      width: 8px;
      height: 8px;
      margin-top: 5px;
      flex: none;
      border-radius: 50%;
      background: ${colors.err};
    }
    .body {
      flex: 1 1 auto;
      min-width: 0;
      word-break: break-word;
    }
    .brand {
      display: block;
      font-weight: 600;
      color: ${colors.err};
      margin-bottom: 2px;
    }
    .close {
      flex: none;
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 6px;
      padding: 0;
      margin: -2px -2px 0 0;
      background: transparent;
      color: ${colors.muted};
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .close:hover {
      background: ${colors.hover};
      color: ${colors.text};
    }
    .track {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: ${colors.track};
      transform-origin: left center;
      animation: kt-err-countdown ${DURATION_MS}ms linear forwards;
    }
    .toast:hover .track {
      animation-play-state: paused;
    }
    @keyframes kt-err-countdown {
      from { transform: scaleX(1); }
      to { transform: scaleX(0); }
    }
  `;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "alert");

  const dot = document.createElement("span");
  dot.className = "dot";
  dot.setAttribute("aria-hidden", "true");

  const body = document.createElement("div");
  body.className = "body";
  const brand = document.createElement("span");
  brand.className = "brand";
  brand.textContent = APP_NAME;
  const text = document.createElement("span");
  text.textContent = String(message ?? "");
  body.append(brand, text);

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "close";
  closeButton.setAttribute("aria-label", "Close");
  closeButton.textContent = "×";

  const track = document.createElement("span");
  track.className = "track";
  track.setAttribute("aria-hidden", "true");

  toast.append(dot, body, closeButton, track);
  shadow.append(style, toast);
  (document.documentElement || document.body).appendChild(host);

  let closed = false;
  let remainingMs = DURATION_MS;
  let startedAt = Date.now();
  let timer = null;

  const removeToast = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    toast.classList.remove("is-open");
    toast.classList.add("is-closing");
    setTimeout(
      () => {
        host.remove();
      },
      reducedMotion ? 0 : 180
    );
  };

  const scheduleClose = () => {
    clearTimeout(timer);
    startedAt = Date.now();
    timer = setTimeout(removeToast, remainingMs);
  };

  toast.addEventListener("mouseenter", () => {
    clearTimeout(timer);
    remainingMs = Math.max(0, remainingMs - (Date.now() - startedAt));
  });
  toast.addEventListener("mouseleave", () => {
    if (!closed) scheduleClose();
  });
  closeButton.addEventListener("click", removeToast);

  requestAnimationFrame(() => {
    toast.classList.add("is-open");
  });
  scheduleClose();
}

const IFRAME_TEXT_CHECK_TIMEOUT = 1000;
const IFRAME_TEXT_IGNORE_SELECTOR = [
  "script",
  "style",
  "template",
  "noscript",
  "svg",
  "canvas",
  "iframe",
  "input",
  "textarea",
  "select",
  "option",
  ".notranslate",
  "[translate='no']",
  "[contenteditable='true']",
].join(", ");

function waitForDocumentReady(timeout = IFRAME_TEXT_CHECK_TIMEOUT) {
  if (document.readyState !== "loading") {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener("DOMContentLoaded", done);
      resolve();
    };
    const timer = setTimeout(done, timeout);
    document.addEventListener("DOMContentLoaded", done, { once: true });
  });
}

function hasIframeTranslatableText() {
  if (!document.body) return false;

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (!node.nodeValue?.trim()) {
          return NodeFilter.FILTER_REJECT;
        }

        if (node.parentElement?.closest(IFRAME_TEXT_IGNORE_SELECTOR)) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      },
    }
  );

  return Boolean(walker.nextNode());
}

async function waitForIframeTranslatableText() {
  await waitForDocumentReady();
  return hasIframeTranslatableText();
}

/**
 * 前端翻译器的核心运行总入口。
 */
export async function run() {
  try {
    // 1. 加载本地设置
    const setting = await getSettingWithDefault();

    // 2. 初始化全局日志配置
    logger.setLevel(setting.logLevel);

    // 3. 页面类型拦截：若是 PDF / 图片 / 音视频等非 HTML 或纯文本媒体页面，则终止执行，避免注入多余 DOM
    const contentType = document?.contentType?.toLowerCase() || "";
    const isPdfDocument = contentType.includes("application/pdf");
    if (
      !contentType.includes("text") &&
      !contentType.includes("html") &&
      !isPdfDocument
    ) {
      logger.info("Skip running in document content type: ", contentType);
      return;
    }

    // 5.1. iframe 空内容拦截：默认允许 iframe 翻译，但空 iframe 不继续挂载后续脚本
    if (isIframe && !(await waitForIframeTranslatableText())) {
      return;
    }

    let sideEffectsStarted = false;
    const startSideEffects = ({
      href: pageHref,
      setting: pageSetting,
      rule: pageRule,
    }) => {
      if (sideEffectsStarted || isIframe || isPdfDocument) return;
      sideEffectsStarted = true;
      runSubtitle({
        href: pageHref,
        setting: pageSetting,
        rule: pageRule,
      });
    };

    const runtimeOptions = {
      setting,
      fabConfig: null,
      isIframe,
      transboxOnly: isPdfDocument,
      onActivate: startSideEffects,
    };

    // 管理器只在 PageRuntime 里构造，并在构造时传入真正的手动开关。
    runtimeOptions.fabConfig = normalizeFabConfig(await getFabWithDefault());
    await startPageRuntime(runtimeOptions);
  } catch (err) {
    console.error("[ImmerTranslate]", err);
    showErr(err.message); // 向前台页面绘制报错 Banner，便于用户感知与排查问题
  }
}
