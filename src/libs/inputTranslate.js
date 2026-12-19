import {
  DEFAULT_INPUT_RULE,
  DEFAULT_INPUT_SHORTCUT,
  OPT_LANGS_LIST,
  DEFAULT_API_SETTING,
  isInputDotShown,
} from "../config";
import { APP_LCNAME } from "../config/app";
import { newI18n } from "../config/i18n";
import { resolveApiPromptSettings } from "../config/prompt";
import { inputTranslateFailureKey } from "./pageTranslateError";
import { genEventName, removeEndchar, matchInputStr, sleep } from "./utils";
import { parseMathInText } from "./mathParse";
import { stepShortcutRegister } from "./shortcut";
import { apiTranslate } from "../apis";
import { logger } from "./log";
import { getDeepActiveElement } from "./shadowHost";

const TEXT_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel"]);
const MODIFIER_KEYS = new Set([
  "Alt",
  "AltGraph",
  "CapsLock",
  "Control",
  "Meta",
  "Shift",
]);

function normalizeReplaceText(node, text) {
  const value = String(text ?? "");
  if (node?.nodeName?.toUpperCase() === "INPUT") {
    return value.replace(/[\r\n]+/g, " ");
  }
  return value;
}

/**
 * 判断是否为可编辑区域
 * 兼容 input, textarea, 以及 contenteditable="true" 的 div/span
 */
function isEditableTarget(node) {
  if (!node) return false;

  if (node.disabled || node.readOnly) return false;

  // 忽略扩展自身界面（如划词翻译框输入框、设置页）避免浮标叠压工具按钮
  const root = node.getRootNode?.();
  const hostId = root?.host?.id || "";
  if (hostId.startsWith(APP_LCNAME) || node.closest?.(".kt-m3-root")) {
    return false;
  }

  // 1. 标准输入框
  const nodeName = node.nodeName?.toUpperCase();
  if (nodeName === "INPUT") return TEXT_INPUT_TYPES.has(node.type);
  if (nodeName === "TEXTAREA") return true;

  // 2. 检查 contenteditable 属性 (HTML 属性或 DOM 属性)
  if (
    node.isContentEditable ||
    node.getAttribute("contenteditable") === "true"
  ) {
    return true;
  }
  return false;
}

/**
 * 获取节点文本
 */
function getNodeText(node) {
  const nodeName = node.nodeName?.toUpperCase();
  if (nodeName === "INPUT" || nodeName === "TEXTAREA") {
    return node.value || "";
  }
  // 对于 contenteditable，优先取 innerText (也就是视觉可见的文本)
  return node.innerText || node.textContent || "";
}

/**
 * 针对 React 等框架的特殊赋值
 * React 重写了 input 的 value setter，直接 .value = xx 经常无效
 * 需要调用原生原型链上的 setter
 */
function setNativeValue(element, value) {
  const valueSetter = Object.getOwnPropertyDescriptor(element, "value")?.set;
  const prototype = Object.getPrototypeOf(element);
  const prototypeValueSetter = Object.getOwnPropertyDescriptor(
    prototype,
    "value"
  )?.set;

  if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
    prototypeValueSetter.call(element, value);
  } else {
    element.value = value;
  }

  element.dispatchEvent(new Event("input", { bubbles: true }));
}

// ==========================================
// 核心逻辑：智能替换文本
// ==========================================
/**
 * 智能替换文本函数
 * 核心逻辑：利用各种兼容策略，将新翻译的文本回填写入页面中的目标输入框（支持普通 input、textarea 以及各类富文本编辑器）
 *
 * // REVIEW: 合成 Paste 事件与硬编码延时竞态风险。
 * // 1. 针对富文本编辑器，代码试图通过自定义派发合成的 ClipboardEvent("paste") 事件来绕过浏览器的安全机制。
 * //    如果目标富文本库内部直接读取了浏览器的原生 Clipboard 硬件数据而非从 Event 的 clipboardData 中提取，此合成事件将被抛弃。
 * // 2. 采用了硬编码的延时等待机制（如 `sleep(100)`, `sleep(20)` 等）来等待框架重新渲染。
 * //    在用户设备性能不佳、CPU 占用过高或标签页置于后台时，React 渲染延时可能远大于此，
 * //    导致 `checkSuccess()` 提前校验失败并误触发降级替换策略，造成文本被重复插入或覆盖失败。
 * @param {HTMLElement} node - 输入目标 DOM 节点
 * @param {string} newText - 翻译回填文本
 * @returns {Promise<boolean>} 是否成功替换
 */
async function smartReplaceText(
  node,
  newText,
  { shouldContinue = () => true, onMutationPhase } = {}
) {
  if (!shouldContinue({ beforeMutation: true })) return false;
  const textToInsert = normalizeReplaceText(node, newText);
  node.focus();
  await sleep(10);
  if (!shouldContinue({ beforeMutation: true })) return false;

  // 判断是否为富文本编辑器 (X.com, Discord, Slack 等通常是 contenteditable 的 div/span)
  const isRichEditor =
    node.isContentEditable || node.getAttribute("contenteditable") === "true";

  // ------------------------------------------------
  // 步骤 1: 全选内容
  // ------------------------------------------------
  const selectNodeRange = () => {
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.addRange(range);
  };

  const performSelectAll = () => {
    if (typeof node.select === "function") {
      node.select();
      return;
    }
    try {
      if (!document.execCommand("selectAll", false, null)) {
        selectNodeRange();
      }
    } catch (e) {
      selectNodeRange();
    }
  };
  performSelectAll();
  await sleep(50);
  if (!shouldContinue({ beforeMutation: true })) return false;

  // ------------------------------------------------
  // 步骤 2: 针对富文本编辑器的优先策略 (Clipboard Paste)
  // ------------------------------------------------
  if (isRichEditor) {
    try {
      logger.debug("Rich Editor detected: Priority Strategy (Clipboard Paste)");
      const dt = new DataTransfer();
      dt.setData("text/plain", textToInsert);
      const pasteEvt = new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
      });
      onMutationPhase?.(true);
      try {
        node.dispatchEvent(pasteEvt);
      } finally {
        onMutationPhase?.(false);
      }

      // 给 React 一点时间去处理 Paste 事件
      await sleep(100);
      if (!shouldContinue()) return false;

      if (checkSuccess(node, textToInsert)) return true;
      if (!shouldContinue({ beforeMutation: true })) return false;
    } catch (e) {
      logger.debug("Strategy Paste failed", e);
    }
  }

  // ------------------------------------------------
  // 步骤 3: 原有的 execCommand 策略 (降级 / 普通输入框)
  // ------------------------------------------------
  if (!shouldContinue({ beforeMutation: true })) return false;
  try {
    // 降级到 insertText 前重新全选，防止上一步 paste 或延时期间选区折叠导致拼接原文。
    node.focus();
    performSelectAll();
    onMutationPhase?.(true);
    let success = false;
    try {
      success = document.execCommand("insertText", false, textToInsert);
    } finally {
      onMutationPhase?.(false);
    }
    if (success) {
      await sleep(20);
      if (!shouldContinue()) return false;
      if (checkSuccess(node, textToInsert)) return true;
      if (!shouldContinue({ beforeMutation: true })) return false;
    }
  } catch (e) {
    logger.debug("Strategy 1 (insertText) failed", e);
  }

  // === 策略 2: 标准 Input 处理 (React/Vue 兼容) ===
  if (!shouldContinue({ beforeMutation: true })) return false;
  if (node.nodeName === "INPUT" || node.nodeName === "TEXTAREA") {
    try {
      onMutationPhase?.(true);
      try {
        setNativeValue(node, textToInsert);
      } finally {
        onMutationPhase?.(false);
      }
      return true;
    } catch (e) {
      logger.debug("Strategy 2 (Input Value) failed", e);
    }
  }

  return false;
}

// 辅助验证函数
function checkSuccess(node, targetText) {
  const currentText = getNodeText(node);
  return currentText.includes(targetText.trim());
}

// ==========================================
// UI 辅助函数
// ==========================================

function isSystemDark() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function createTranslateIconSVG() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const paths = [
    "M5 8l6 6",
    "M4 14l6-6 2-3",
    "M2 5h12",
    "M7 2h1",
    "M22 22l-5-10-5 10",
    "M14 18h6",
  ];
  paths.forEach((d) => {
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  });
  return svg;
}

function addLoading(node, loadingId) {
  const rect = node.getBoundingClientRect();
  const dark = isSystemDark();
  const ringSize = 22;
  const host = document.createElement("div");
  host.id = loadingId;
  host.className = "notranslate";
  // 贴在输入框右上/右下边缘，不盖住用户正在查看或编辑的文字
  const top = Math.max(
    4,
    Math.min(
      window.innerHeight - ringSize - 4,
      rect.height < 60
        ? rect.top + (rect.height - ringSize) / 2
        : rect.bottom - ringSize - 6
    )
  );
  const left = Math.max(
    4,
    Math.min(window.innerWidth - ringSize - 4, rect.right - ringSize - 6)
  );
  Object.assign(host.style, {
    all: "initial",
    position: "fixed",
    left: `${left}px`,
    top: `${top}px`,
    width: `${ringSize}px`,
    height: `${ringSize}px`,
    zIndex: "2147483647",
    pointerEvents: "none",
  });
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .badge {
      width: ${ringSize}px;
      height: ${ringSize}px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: ${dark ? "#171B22" : "#FFFFFF"};
      border: 1px solid ${dark ? "#2A313E" : "#DCE2EA"};
      box-shadow: 0 2px 8px ${dark ? "rgba(0,0,0,0.4)" : "rgba(20,24,31,0.12)"};
    }
    .spinner {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid ${dark ? "rgba(114,190,248,0.28)" : "rgba(15,92,158,0.22)"};
      border-top-color: ${dark ? "#72BEF8" : "#0F5C9E"};
      animation: kt-input-spin 720ms linear infinite;
    }
    @keyframes kt-input-spin {
      to { transform: rotate(360deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .spinner { animation-duration: 2.4s; }
    }
  `;
  const badge = document.createElement("div");
  badge.className = "badge";
  const spinner = document.createElement("span");
  spinner.className = "spinner";
  badge.appendChild(spinner);
  shadow.append(style, badge);
  (document.documentElement || document.body).appendChild(host);
  return host;
}

function removeLoading(loadingId) {
  const div = document.getElementById(loadingId);
  if (div) div.remove();
}

/** 失败提示自动消失前停留的时间。 */
const INPUT_FAILURE_NOTICE_MS = 8000;

const NOTICE_MAX_WIDTH = 320;
const NOTICE_GAP = 8;
const NOTICE_MARGIN = 8;
const NOTICE_FALLBACK_SIZE = { width: 280, height: 72 };
const FLOAT_BTN_SIZE = 28;

/**
 * 生成输入框翻译失败的 Shadow DOM 隔离 M3 提示（自动适配明暗主题）。
 * 点关闭时不会把焦点从输入框上挪走。
 */
function createInputTranslateFailureNotice({ message, closeLabel, onDismiss }) {
  const dark = isSystemDark();
  const colors = dark
    ? {
        bg: "#171B22",
        border: "#531B18",
        text: "#EDF1F7",
        muted: "#9AA6B8",
        hover: "rgba(237, 241, 247, 0.08)",
        shadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
      }
    : {
        bg: "#FFFFFF",
        border: "#FECDCA",
        text: "#14181F",
        muted: "#525B69",
        hover: "rgba(20, 24, 31, 0.06)",
        shadow: "0 8px 24px rgba(20, 24, 31, 0.14)",
      };

  const host = document.createElement("div");
  host.className = `${APP_LCNAME}-input-translate-error notranslate`;
  host.setAttribute("role", "alert");
  host.setAttribute("translate", "no");
  Object.assign(host.style, {
    all: "initial",
    position: "fixed",
    zIndex: "2147483647",
    display: "block",
    width: "max-content",
    maxWidth: `min(${NOTICE_MAX_WIDTH}px, calc(100vw - ${NOTICE_MARGIN * 2}px))`,
    pointerEvents: "auto",
    visibility: "hidden",
  });

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .card {
      position: relative;
      box-sizing: border-box;
      padding: 10px 34px 10px 12px;
      border: 1px solid ${colors.border};
      border-radius: 10px;
      background: ${colors.bg};
      color: ${colors.text};
      box-shadow: ${colors.shadow};
      font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
      white-space: normal;
      overflow-wrap: anywhere;
      user-select: text;
    }
    .close {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 26px;
      height: 26px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: ${colors.muted};
      font: 16px/1 sans-serif;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .close:hover {
      background: ${colors.hover};
      color: ${colors.text};
    }
  `;

  const card = document.createElement("div");
  card.className = "card";
  const text = document.createElement("div");
  text.dataset.inputTranslateMessage = "true";
  text.textContent = message;

  const close = document.createElement("button");
  close.type = "button";
  close.className = "close";
  close.setAttribute("aria-label", closeLabel);
  close.textContent = "×";
  close.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onDismiss?.();
  });

  host.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  card.append(text, close);
  shadow.append(style, card);
  return host;
}

/**
 * 把提示放在输入框旁；「译」点可见时放在它上方，并保持在视口内。
 *
 * @param {{
 *   inputRect: {top: number, right: number, bottom: number},
 *   buttonRect?: {top: number, right: number, bottom: number}|null,
 *   viewport: {width: number, height: number},
 *   noticeSize: {width: number, height: number},
 * }} options
 * @returns {{top: number, left: number, width: number}}
 */
function anchorInputFailureNotice({
  inputRect,
  buttonRect = null,
  viewport,
  noticeSize,
}) {
  const maxWidth = Math.max(0, viewport.width - NOTICE_MARGIN * 2);
  const width = Math.min(NOTICE_MAX_WIDTH, noticeSize.width, maxWidth);
  const height = noticeSize.height;
  const anchorBottom = buttonRect
    ? Math.min(inputRect.top, buttonRect.top)
    : inputRect.top;
  const anchorRight = buttonRect
    ? Math.max(inputRect.right, buttonRect.right)
    : inputRect.right;

  let top = anchorBottom - height - NOTICE_GAP;
  if (top < NOTICE_MARGIN) {
    const belowAnchor = buttonRect
      ? Math.max(inputRect.bottom, buttonRect.bottom)
      : inputRect.bottom;
    top = belowAnchor + NOTICE_GAP;
  }

  let left = anchorRight - width;
  left = Math.max(
    NOTICE_MARGIN,
    Math.min(left, viewport.width - width - NOTICE_MARGIN)
  );
  const maxTop = Math.max(
    NOTICE_MARGIN,
    viewport.height - height - NOTICE_MARGIN
  );
  top = Math.max(NOTICE_MARGIN, Math.min(top, maxTop));
  return { top, left, width };
}

function measureFailureNotice(notice) {
  const card = notice.shadowRoot?.querySelector(".card") || notice;
  const rect = card.getBoundingClientRect();
  const width = rect.width || card.offsetWidth;
  const height = rect.height || card.offsetHeight;
  if (width >= 1 && height >= 1) return { width, height };
  return NOTICE_FALLBACK_SIZE;
}

// ==========================================
// 主类：InputTranslator
// ==========================================

export class InputTranslator {
  #config;
  #unregisterShortcut = null;
  #isEnabled = false;
  #triggerShortcut;

  // 状态管理
  #activeInput = null; // 当前获得焦点的输入框
  #isComposing = false; // 当前焦点元素是否处于 IME 输入法组合态
  #floatBtn = null; // 悬浮按钮 DOM
  #resizeObserver = null; // 监听输入框尺寸变化
  #blurTimer = null; // 存储失焦隐藏的定时器 ID
  #failureNotice = null; // 输入框旁的失败提示
  #failureTimer = null; // 失败提示自动消失的定时器
  #translateRunId = 0; // 用来作废过期的进行中翻译与失败提示
  #translateController = null; // 当前进行中翻译请求的 AbortController
  #activeLoadingEl = null; // 当前进行中翻译挂载的 loading 节点
  #queuedFailure = null; // 等悬浮点恢复后再摆放的失败
  #uiLang = "zh";

  // 绑定的事件处理函数
  #boundFocusIn;
  #boundFocusOut;
  #boundUpdatePos;
  #boundCompositionStart;
  #boundCompositionEnd;

  constructor({
    inputRule = DEFAULT_INPUT_RULE,
    transApis = [],
    prompts = [],
    subtitleSetting = {},
    translateVariants = true,
    parseLatex = false,
    uiLang = "zh",
  } = {}) {
    this.#config = {
      inputRule,
      prompts,
      subtitleSetting,
      transApis,
      translateVariants,
      parseLatex,
    };
    this.#uiLang = uiLang || "zh";

    const { triggerShortcut: initialTriggerShortcut } = this.#config.inputRule;
    this.#triggerShortcut =
      initialTriggerShortcut && initialTriggerShortcut.length > 0
        ? initialTriggerShortcut
        : DEFAULT_INPUT_SHORTCUT;

    this.#boundFocusIn = this.handleFocusIn.bind(this);
    this.#boundFocusOut = this.handleFocusOut.bind(this);
    this.#boundUpdatePos = this.updateBtnPosition.bind(this);
    this.#boundCompositionStart = this.#handleCompositionStart.bind(this);
    this.#boundCompositionEnd = this.#handleCompositionEnd.bind(this);

    if (this.#config.inputRule.transOpen) {
      this.enable();
    }
  }

  #handleCompositionStart() {
    this.#isComposing = true;
  }

  #handleCompositionEnd() {
    this.#isComposing = false;
  }

  enable() {
    if (this.#isEnabled) return; // 避免重复开启

    // 1. 注册快捷键
    const { triggerCount, triggerTime } = this.#config.inputRule;
    this.#unregisterShortcut = stepShortcutRegister(
      this.#triggerShortcut,
      ({ key } = {}) => this.handleTranslate({ triggerKey: key }),
      triggerCount,
      triggerTime
    );

    // 2. 注册 DOM 监听
    document.addEventListener("focusin", this.#boundFocusIn);
    document.addEventListener("focusout", this.#boundFocusOut);
    document.addEventListener(
      "compositionstart",
      this.#boundCompositionStart,
      true
    );
    document.addEventListener(
      "compositionend",
      this.#boundCompositionEnd,
      true
    );
    window.addEventListener("scroll", this.#boundUpdatePos, true);
    window.addEventListener("resize", this.#boundUpdatePos);

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", this.#boundUpdatePos);
      window.visualViewport.addEventListener("scroll", this.#boundUpdatePos);
    }

    this.#isEnabled = true;

    // [修复问题2-B]：开启时，如果当前焦点已经在输入框内，立即触发逻辑
    const currentFocus = getDeepActiveElement();
    if (isEditableTarget(currentFocus)) {
      this.handleFocusIn();
    }

    logger.info("Input Translator enabled.");
  }

  #cancelInFlightTranslate() {
    this.#translateRunId += 1;
    this.#queuedFailure = null;
    if (this.#translateController) {
      this.#translateController.abort();
      this.#translateController = null;
    }
    if (this.#activeLoadingEl) {
      this.#activeLoadingEl.remove();
      this.#activeLoadingEl = null;
    }
  }

  disable() {
    this.#cancelInFlightTranslate();
    this.#clearFailureNotice();
    this.#isComposing = false;
    if (this.#blurTimer) {
      clearTimeout(this.#blurTimer);
      this.#blurTimer = null;
    }

    if (!this.#isEnabled) return;

    // 1. 移除快捷键
    if (this.#unregisterShortcut) {
      this.#unregisterShortcut();
      this.#unregisterShortcut = null;
    }

    // 2. 移除 DOM 监听
    document.removeEventListener("focusin", this.#boundFocusIn);
    document.removeEventListener("focusout", this.#boundFocusOut);
    document.removeEventListener(
      "compositionstart",
      this.#boundCompositionStart,
      true
    );
    document.removeEventListener(
      "compositionend",
      this.#boundCompositionEnd,
      true
    );
    window.removeEventListener("scroll", this.#boundUpdatePos, true);
    window.removeEventListener("resize", this.#boundUpdatePos);

    if (window.visualViewport) {
      window.visualViewport.removeEventListener("resize", this.#boundUpdatePos);
      window.visualViewport.removeEventListener("scroll", this.#boundUpdatePos);
    }

    // 3. 清理 UI 和 观察器
    // [修复问题2-A]：彻底销毁 DOM，防止僵尸状态
    this.removeFloatButton();

    if (this.#resizeObserver) {
      this.#resizeObserver.disconnect();
      this.#resizeObserver = null;
    }
    this.#activeInput = null;

    this.#isEnabled = false;
    logger.info("Input Translator disabled.");
  }

  toggle() {
    this.#isEnabled ? this.disable() : this.enable();
  }

  // ============================
  // UI 交互事件处理
  // ============================

  handleFocusIn() {
    // [修复问题2-C]：如果刚刚触发了 blur 延时还没执行，立刻清除它，防止按钮闪现后消失
    if (this.#blurTimer) {
      clearTimeout(this.#blurTimer);
      this.#blurTimer = null;
    }

    const target = getDeepActiveElement();
    if (isEditableTarget(target)) {
      if (this.#activeInput && target !== this.#activeInput) {
        this.#isComposing = false;
        if (this.#failureNotice) {
          this.#clearFailureNotice();
        }
      }
      this.#activeInput = target;

      if (this.#resizeObserver) this.#resizeObserver.disconnect();
      this.#resizeObserver = new ResizeObserver(() => this.updateBtnPosition());
      this.#resizeObserver.observe(target);

      this.showFloatButton(target);
    }
  }

  handleFocusOut() {
    if (this.#blurTimer) {
      clearTimeout(this.#blurTimer);
      this.#blurTimer = null;
    }
    // 延时处理，因为点击按钮时会短暂触发 blur
    this.#blurTimer = setTimeout(() => {
      this.#blurTimer = null;
      const newFocus = getDeepActiveElement();
      // 如果焦点转移到了我们的按钮上，或者还在原输入框（某些特殊情况），则不隐藏
      if (
        newFocus !== this.#activeInput &&
        !this.#floatBtn?.contains(newFocus)
      ) {
        this.hideFloatButton();
        this.#activeInput = null;
        this.#isComposing = false;
        if (this.#resizeObserver) {
          this.#resizeObserver.disconnect();
          this.#resizeObserver = null;
        }
      }
    }, 150);
  }

  // [修复问题1]：使用参数 inputNode 确保逻辑闭环
  showFloatButton(inputNode) {
    if (!this.#isEnabled) return;
    if (!isInputDotShown(this.#config.inputRule.showDot)) return;

    // 确保 activeInput 与传入的节点一致
    this.#activeInput = inputNode;

    // 创建按钮 DOM (如果不存在)
    if (!this.#floatBtn) {
      this.createFloatButtonDOM();
    }

    this.#floatBtn.style.display = "flex";
    this.updateBtnPosition();
  }

  // Shadow DOM 隔离的输入框翻译浮标（SVG 图标 + 明暗自适应 M3 风格）
  createFloatButtonDOM() {
    const dark = isSystemDark();
    const host = document.createElement("div");
    host.className = "notranslate";
    host.setAttribute("translate", "no");
    const size = `${FLOAT_BTN_SIZE}px`;
    Object.assign(host.style, {
      all: "initial",
      position: "fixed",
      width: size,
      height: size,
      zIndex: "2147483647",
      display: "flex",
    });

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      .btn {
        width: ${size};
        height: ${size};
        border-radius: 50%;
        border: 1px solid ${dark ? "#2A313E" : "#DCE2EA"};
        padding: 0;
        background: ${dark ? "#171B22" : "#FFFFFF"};
        color: ${dark ? "#72BEF8" : "#0F5C9E"};
        box-shadow: 0 2px 8px ${dark ? "rgba(0,0,0,0.42)" : "rgba(20,24,31,0.12)"};
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0.86;
        transition: opacity 140ms ease-out, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms ease-out;
        user-select: none;
      }
      .btn:hover {
        opacity: 1;
        background: ${dark ? "#133A5C" : "#E3F0FC"};
        transform: scale(1.05);
      }
      .btn:active {
        transform: scale(0.96);
      }
    `;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn";
    btn.setAttribute(
      "aria-label",
      newI18n(this.#uiLang || "zh")("input_translate")
    );
    btn.appendChild(createTranslateIconSVG());

    const preventFocusLoss = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    host.addEventListener("mousedown", preventFocusLoss);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.#activeInput) this.#activeInput.focus();
      this.handleTranslate({ isBtnTrigger: true });
    });

    shadow.append(style, btn);
    (document.documentElement || document.body).appendChild(host);
    this.#floatBtn = host;
  }

  // 仅仅隐藏（失焦时用）
  hideFloatButton() {
    if (this.#floatBtn) {
      this.#floatBtn.style.display = "none";
    }
  }

  // 彻底移除（禁用时用）
  removeFloatButton() {
    if (this.#floatBtn) {
      this.#floatBtn.remove(); // 从 DOM 删除
      this.#floatBtn = null; // 清空引用
    }
  }

  updateBtnPosition() {
    if (this.#failureNotice && this.#activeInput) {
      this.#positionFailureNotice(this.#activeInput);
    }

    // 增加对 activeInput 是否还在文档中的检查
    if (
      !this.#activeInput ||
      !this.#activeInput.isConnected || // 检查元素是否已被移除
      !this.#floatBtn ||
      this.#floatBtn.style.display === "none"
    ) {
      // 如果输入框都不在了，直接隐藏按钮
      if (this.#floatBtn) this.hideFloatButton();
      return;
    }

    const rect = this.#activeInput.getBoundingClientRect();
    const btnSize = FLOAT_BTN_SIZE;
    const padding = 5;
    const isTextarea = this.#activeInput.nodeName?.toUpperCase() === "TEXTAREA";
    const rightInset = isTextarea ? padding + 14 : padding;
    let top = rect.bottom - btnSize - padding;
    let left = rect.right - btnSize - rightInset;

    if (rect.height < 60) {
      const gap = 2;
      const above = rect.top - btnSize - gap;
      const below = rect.bottom + gap;

      if (above >= 0) {
        top = above;
      } else if (below + btnSize <= window.innerHeight) {
        top = below;
      } else {
        const spaceAbove = rect.top;
        const spaceBelow = window.innerHeight - rect.bottom;
        top = spaceAbove >= spaceBelow ? above : below;
      }
    }
    // 确保按钮不超出屏幕范围
    left = Math.max(0, Math.min(left, window.innerWidth - btnSize - 2));
    top = Math.max(0, Math.min(top, window.innerHeight - btnSize - 2));

    this.#floatBtn.style.top = `${top}px`;
    this.#floatBtn.style.left = `${left}px`;
  }

  // ============================
  // 核心业务：翻译处理
  // ============================

  /**
   * 执行翻译逻辑
   * @param {Object} options
   * @param {boolean} options.isBtnTrigger 是否由悬浮按钮触发
   * @param {string} [options.triggerKey] 快捷键触发时透传的 event.key
   * @param {string} [options.key] 兼容直接透传的 event.key
   */
  async handleTranslate({
    isBtnTrigger = false,
    triggerKey = "",
    key = "",
  } = {}) {
    logger.debug("handle input translate");

    // 1. 获取真正的焦点元素
    const node = getDeepActiveElement();

    // 2. 检查节点是否支持以及是否处于 IME 组合态
    if (!node || !isEditableTarget(node)) {
      logger.debug("Active node is not editable");
      return;
    }
    if (this.#isComposing) {
      logger.debug("Active node is composing, skip input translate");
      return;
    }

    const { apiSlug, transSign, triggerCount } = this.#config.inputRule;
    let { fromLang, toLang } = this.#config.inputRule;

    // 3. 获取文本
    const initialNodeText = getNodeText(node);
    let initText = initialNodeText;

    // 4. 处理触发字符逻辑
    // 仅当单键快捷键触发且透传字符为单字符（如 Space -> " "、Slash -> "/"）时剥离末尾触发符。
    const resolvedTriggerKey = triggerKey || key;
    if (
      !isBtnTrigger &&
      this.#triggerShortcut.length === 1 &&
      typeof resolvedTriggerKey === "string" &&
      resolvedTriggerKey.length === 1
    ) {
      initText = removeEndchar(initText, resolvedTriggerKey, triggerCount);
    }

    if (!initText.trim()) return;

    this.#cancelInFlightTranslate();
    const runId = this.#translateRunId;
    const controller = new AbortController();
    this.#translateController = controller;
    this.#clearFailureNotice();

    let mutationPhase = false;
    let userEditedDuringRun = false;
    const onTargetBeforeInput = (event) => {
      if (!mutationPhase && event?.isTrusted === true) {
        userEditedDuringRun = true;
      }
    };
    const onTargetKeyDown = (event) => {
      if (
        !mutationPhase &&
        event?.isTrusted === true &&
        !MODIFIER_KEYS.has(event.key)
      ) {
        userEditedDuringRun = true;
      }
    };
    const onTargetCompositionStart = () => {
      if (!mutationPhase) {
        userEditedDuringRun = true;
      }
    };
    node.addEventListener("beforeinput", onTargetBeforeInput);
    node.addEventListener("keydown", onTargetKeyDown);
    node.addEventListener("compositionstart", onTargetCompositionStart);

    const shouldContinue = ({ beforeMutation = false } = {}) => {
      if (runId !== this.#translateRunId || controller.signal.aborted) {
        return false;
      }
      if (userEditedDuringRun || this.#isComposing) return false;
      if (!node.isConnected || !isEditableTarget(node)) return false;
      if (getDeepActiveElement() !== node) return false;
      if (beforeMutation && getNodeText(node) !== initialNodeText) {
        return false;
      }
      return true;
    };

    // 5. 解析语言指令 (例如 "en:你好")
    let text = initText;
    if (transSign) {
      const res = matchInputStr(text, transSign);
      if (res) {
        let lang = res[1];
        // 简写映射
        const langMap = {
          zh: "zh-CN",
          cn: "zh-CN",
          tw: "zh-TW",
          hk: "zh-TW",
          jp: "ja",
          kr: "ko",
        };
        if (langMap[lang.toLowerCase()]) lang = langMap[lang.toLowerCase()];

        if (lang && OPT_LANGS_LIST.includes(lang)) {
          toLang = lang;
        }
        text = res[2];
      }
    }

    const matchedApi = this.#config.transApis.find(
      (api) => api.apiSlug === apiSlug
    );
    const rawApiSetting = matchedApi || DEFAULT_API_SETTING;

    const apiSetting = resolveApiPromptSettings(
      rawApiSetting,
      this.#config.prompts,
      this.#config.subtitleSetting
    );
    // 已停用或列表里没有这条服务时，免钥接口仍可能翻译成功。先拦住，不要发请求。
    const serviceUnavailable =
      !matchedApi || matchedApi.isDisabled || apiSetting?.isDisabled;

    const loadingId = "kiss-loading-" + genEventName();
    let loadingEl = null;

    try {
      if (serviceUnavailable) {
        if (shouldContinue({ beforeMutation: true })) {
          this.#queuedFailure = {
            node,
            error: new Error("translator is disabled"),
            apiSetting: {
              ...(apiSetting || rawApiSetting || {}),
              isDisabled: true,
            },
          };
        }
      } else {
        loadingEl = addLoading(node, loadingId);
        this.#activeLoadingEl = loadingEl;
        this.hideFloatButton(); // 翻译期间隐藏按钮

        // 调用翻译 API
        const { trText, isSame } = await apiTranslate({
          text,
          fromLang,
          toLang,
          apiSetting,
          textFormat: "text",
          translateVariants: this.#config.translateVariants,
          signal: controller.signal,
        });

        if (!shouldContinue({ beforeMutation: true })) return;

        // 输入框写回纯文本，开启后将模型输出的行内 LaTeX 转成可读的 Unicode
        const trimmedText = trText?.trim() || "";
        const formattedText = this.#config.parseLatex
          ? parseMathInText(trimmedText)
          : trimmedText;
        const newText = normalizeReplaceText(node, formattedText).trim();
        if (!newText || isSame) return;

        // 6. 执行替换 (使用新的智能替换函数)
        const success = await smartReplaceText(node, newText, {
          shouldContinue,
          onMutationPhase: (active) => {
            mutationPhase = active;
          },
        });
        if (!success && shouldContinue()) {
          logger.warn("Text replacement failed after all strategies.");
        }
      }
    } catch (err) {
      // 取消不是输入框翻译失败，不弹出失败提示。
      if (err?.name === "AbortError") {
        return;
      }
      // 只把可行动文案放到输入框旁；原始异常留在日志里。
      logger.error("Translate input error:", err);
      if (shouldContinue({ beforeMutation: true })) {
        this.#queuedFailure = { node, error: err, apiSetting };
      }
    } finally {
      node.removeEventListener("beforeinput", onTargetBeforeInput);
      node.removeEventListener("keydown", onTargetKeyDown);
      node.removeEventListener("compositionstart", onTargetCompositionStart);
      if (loadingEl) {
        loadingEl.remove();
        if (this.#activeLoadingEl === loadingEl) {
          this.#activeLoadingEl = null;
        }
      } else {
        removeLoading(loadingId);
      }
      if (this.#translateController === controller) {
        this.#translateController = null;
      }
      if (runId === this.#translateRunId) {
        // 恢复显示按钮后再摆放提示，避免盖住「译」点。
        if (this.#activeInput === node && getDeepActiveElement() === node) {
          this.showFloatButton(node);
        }
        if (this.#queuedFailure) {
          const queued = this.#queuedFailure;
          this.#queuedFailure = null;
          if (shouldContinue({ beforeMutation: true })) {
            this.#showFailureNotice(
              queued.node,
              queued.error,
              queued.apiSetting
            );
          }
        }
      }
    }
  }

  #clearFailureNotice() {
    if (this.#failureTimer) {
      clearTimeout(this.#failureTimer);
      this.#failureTimer = null;
    }
    if (this.#failureNotice) {
      this.#failureNotice.remove();
      this.#failureNotice = null;
    }
  }

  #visibleButtonRect() {
    const button = this.#floatBtn;
    if (!button || button.style.display === "none" || !button.isConnected) {
      return null;
    }
    const rect = button.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return rect;
  }

  #positionFailureNotice(node) {
    const notice = this.#failureNotice;
    if (!notice) return;

    if (!node?.isConnected) {
      notice.style.setProperty("top", `${NOTICE_MARGIN}px`, "important");
      notice.style.setProperty("right", `${NOTICE_MARGIN}px`, "important");
      notice.style.setProperty("left", "auto", "important");
      notice.style.setProperty("visibility", "visible", "important");
      return;
    }

    const { top, left, width } = anchorInputFailureNotice({
      inputRect: node.getBoundingClientRect(),
      buttonRect: this.#visibleButtonRect(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      noticeSize: measureFailureNotice(notice),
    });
    notice.style.setProperty("width", `${width}px`, "important");
    notice.style.setProperty("left", `${left}px`, "important");
    notice.style.setProperty("right", "auto", "important");
    notice.style.setProperty("top", `${top}px`, "important");
    notice.style.setProperty("visibility", "visible", "important");
  }

  #showFailureNotice(node, error, apiSetting) {
    this.#clearFailureNotice();
    const i18n = newI18n(this.#uiLang || "zh");
    const notice = createInputTranslateFailureNotice({
      message: i18n(inputTranslateFailureKey(error, apiSetting)),
      closeLabel: i18n("close"),
      onDismiss: () => this.#clearFailureNotice(),
    });
    document.body.appendChild(notice);
    this.#failureNotice = notice;
    this.#positionFailureNotice(node);
    this.#failureTimer = setTimeout(
      () => this.#clearFailureNotice(),
      INPUT_FAILURE_NOTICE_MS
    );
  }

  updateConfig({
    inputRule,
    transApis,
    prompts,
    subtitleSetting,
    translateVariants,
    parseLatex,
    uiLang,
  } = {}) {
    const wasEnabled = this.#isEnabled;
    if (wasEnabled) this.disable();
    if (this.#blurTimer) {
      clearTimeout(this.#blurTimer);
      this.#blurTimer = null;
    }

    if (inputRule) this.#config.inputRule = inputRule;
    if (prompts) this.#config.prompts = prompts;
    if (subtitleSetting) {
      this.#config.subtitleSetting = subtitleSetting;
    }
    if (transApis) {
      this.#config.transApis = transApis;
    }
    if (typeof translateVariants === "boolean") {
      this.#config.translateVariants = translateVariants;
    }
    if (typeof parseLatex === "boolean") {
      this.#config.parseLatex = parseLatex;
    }
    if (uiLang) this.#uiLang = uiLang;

    const { triggerShortcut } = this.#config.inputRule;
    this.#triggerShortcut =
      triggerShortcut && triggerShortcut.length > 0
        ? triggerShortcut
        : DEFAULT_INPUT_SHORTCUT;

    if (wasEnabled) this.enable();
  }
}
