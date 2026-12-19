import {
  APP_LCNAME,
  APP_CONSTS,
  OPT_STYLE_FUZZY,
  GLOBLA_RULE,
  GLOBAL_KEY,
  DEFAULT_SETTING,
  // DEFAULT_MOUSEHOVER_KEY,
  OPT_STYLE_NONE,
  DEFAULT_API_SETTING,
  DEFAULT_MOUSE_HOVER_BUBBLE_STYLE,
  TRANS_MIN_LENGTH,
  TRANS_MAX_LENGTH,
  TRANS_NEWLINE_LENGTH,
  OPT_TRANS_MICROSOFT,
  DEFAULT_MOUSE_HOVER_HOLD_DELAY,
  OPT_MOUSE_HOVER_DISPLAY_BUBBLE,
  OPT_MOUSE_HOVER_TRANS_AREA,
  OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK,
  OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE,
  OPT_MOUSE_HOVER_TRANS_PARAGRAPH,
  OPT_MOUSE_HOVER_TRANS_REGION,
  OPT_SPLIT_PARAGRAPH_PUNCTUATION,
  OPT_SPLIT_PARAGRAPH_DISABLE,
  OPT_SPLIT_PARAGRAPH_TEXTLENGTH,
  API_SPE_TYPES,
  MSG_INJECT_CSS,
  MSG_SHADOW_ROOT_CREATED,
  MSG_UPDATE_ICON,
  newI18n,
} from "../config";
import { resolveApiPromptSettings } from "../config/prompt";
import { debounce, scheduleIdle, parseAITerms } from "./utils";
import { parseTerms, buildTermsMatcher, applyTermReplace } from "./terms";
import { escapeHTML, decodeHTMLEntities } from "./html";
import { parseMathInText } from "./mathParse";
import { apiTranslate } from "../apis";
import { kissLog } from "./log";
import { builtinStylesMap, genTextClass } from "./style";
import {
  applyInlineCss,
  applySourceTypography,
  applyWrapperLayout,
  BILINGUAL_TYPOGRAPHY_PROPERTIES,
  clearInlineCss,
  clearPageTranslationChrome,
  ensurePageTranslationChromeStyle,
  PAGE_TRANSLATION_CHROME_CSS,
  styleOwnsProperty,
} from "./translationTypography";
import { createLoadingSVG, createRetrySVG } from "./svg";
import { shortcutRegister } from "./shortcut";
import { tryDetectLang } from "./detect";
import { isSameTranslationLanguage, normalizeLanguageCode } from "./language";
import { trustedTypesHelper } from "./trustedTypes";
import { injectJs, INJECTOR } from "../injectors";
import { INJECT_SOURCE_PREFIX } from "./injector";
import { sendBgMsg } from "./msg";
import { isMissingRequiredApiKey } from "./apiKey";
import { openOptionsApisPage } from "./optionsEntry";
import {
  hoverTranslateFailureKey,
  pageTranslateFailureKey,
} from "./pageTranslateError";
import { getDocInfo } from "./docInfo";
import { visitTranslationTargets } from "./translationTargets";

const TRANS_INTERVAL = 100;

/**
 * @class Translator
 * @description 翻译核心逻辑封装
 */
// 源语言为自动时，普通文本共用一个批量键，少发请求。
// 这只减少请求次数，不能掩盖网络失败。
// 同一基础语言的不同变体（zh-TW → zh-CN）不能并进 from 为空的批次。
const microsoftAutoBatchFromLang = (deLang, toLang, translateVariants) => {
  if (deLang && translateVariants !== false) {
    const source = normalizeLanguageCode(deLang);
    const target = normalizeLanguageCode(toLang);
    if (
      source &&
      target &&
      source !== target &&
      source.split("-")[0] === target.split("-")[0]
    ) {
      return deLang;
    }
  }
  return "auto";
};

function normalizeBubbleStyle(style) {
  return String(style || "")
    .trim()
    .replace(/;+\s*$/, "")
    .replace(/\s+/g, " ");
}

function resolveHoverBubbleStyle(userStyle) {
  return (
    normalizeBubbleStyle(userStyle) ||
    normalizeBubbleStyle(DEFAULT_MOUSE_HOVER_BUBBLE_STYLE)
  );
}

function createApisMap(apis = []) {
  return new Map((apis || []).map((api) => [api.apiSlug, api]));
}

export class Translator {
  // 块级判定缓存，避免对同一节点高频调用 window.getComputedStyle(el) 造成浏览器回流（Reflow）
  static displayCache = new WeakMap();

  // HTML 元素标签分类
  static TAGS = {
    // 强制换行标签
    BREAK_LINE: new Set(["BR", "WBR"]),
    // 块级标签
    BLOCK: new Set([
      "ADDRESS",
      "ARTICLE",
      "ASIDE",
      "BLOCKQUOTE",
      "CANVAS",
      "DD",
      "DIV",
      "DL",
      "DT",
      "FIELDSET",
      "FIGCAPTION",
      "FIGURE",
      "FOOTER",
      "FORM",
      "H1",
      "H2",
      "H3",
      "H4",
      "H5",
      "H6",
      "HEADER",
      "HR",
      "LI",
      "MAIN",
      "NAV",
      "NOSCRIPT",
      "OL",
      "P",
      "PRE",
      "SECTION",
      "TABLE",
      "TFOOT",
      "UL",
      "VIDEO",
    ]),
    // 行级标签
    INLINE: new Set([
      // "A",
      "ABBR",
      "ACRONYM",
      "B",
      "BDO",
      "BIG",
      "BR",
      "BUTTON",
      "CITE",
      "CODE",
      "DFN",
      "DEL",
      "FONT",
      "EM",
      "I",
      "IMG",
      "INPUT",
      "INS",
      "KBD",
      "LABEL",
      "MAP",
      "MARK",
      "OBJECT",
      "OUTPUT",
      "Q",
      "RUBY",
      "SAMP",
      "SCRIPT",
      "SELECT",
      "SMALL",
      // "SPAN",
      "STRONG",
      "SUB",
      "SUP",
      "TEXTAREA",
      "TIME",
      "TT",
      "U",
      "VAR",
    ]),
    // 需要被作为占位符替换以保持原文格式不被机器翻译破坏的复杂标签
    REPLACE: new Set([
      "ABBR",
      "CODE",
      "DFN",
      "IMG",
      "KBD",
      "OUTPUT",
      "RP",
      "RT",
      "SAMP",
      "SUB",
      "SUP",
      "SVG",
      "TIME",
      "VAR",
    ]),
    // 需要被包装翻译的行内样式或逻辑标签
    WARP: new Set([
      "A",
      "B",
      "BDO",
      "BDI",
      "BIG",
      "CITE",
      "DEL",
      "EM",
      "FONT",
      "I",
      "INS",
      "MARK",
      "Q",
      "RUBY",
      "S",
      "SMALL",
      "SPAN",
      "STRONG",
      "U",
    ]),
  };

  // 译文相关 CSS 类名配置
  static KISS_CLASS = {
    warpper: `${APP_LCNAME}-wrapper`,
    inner: `${APP_LCNAME}-inner`,
    term: `${APP_LCNAME}-term`,
    br: `${APP_LCNAME}-br`,
    space: `${APP_LCNAME}-space`,
    retry: `${APP_LCNAME}-retry`,
    error: `${APP_LCNAME}-error`,
    openOptions: `${APP_LCNAME}-open-options`,
    backup: `${APP_LCNAME}-backup`,
    original: `${APP_LCNAME}-original`,
    hoverBubble: `${APP_LCNAME}-hover-bubble`,
  };

  // 内置过滤与跳过翻译的正则表达式规则（URL、邮箱、路径、数字、日期、模板等）
  static BUILTIN_SKIP_PATTERNS = [
    // 1. URL (覆盖 http, https, ftp, file 协议，显式兼容大小写以保留在合并正则中的不敏感匹配)
    /^(?:(?:[hH][tT][tT][pP][sS]?|[fF][tT][pP]|[fF][iI][lL][eE]):\/\/|[wW]{3}\.)[^\s/$.?#].[^\s]*$/,

    // 2. 邮箱地址
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,

    // 3. 文件路径 (为 Unix 和 Windows 做了简化，消除尾部重复通配回溯)
    /^(?:[a-zA-Z]:\\|\/|\\)(?:[\w\-. ]+\/|[\w\-. ]+\\)*[\w\-. ]*$/,

    // 4. UUID (通用唯一标识符)
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,

    // 5. 纯数字字符串 (整数, 浮点数, 包含常见分隔符)
    // 同时也处理单位 (如 px, %, em, rem 等) 和货币符号。
    /^[$\u00A2-\u00A5\u20A0-\u20CF]?\s?-?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\s?(?:px|%|em|rem|pt|vw|vh|deg|s|ms)?$/,

    // 6. 版本号 (例如 v1.2.3, 10.0.1)
    /^v?\d+(\.\d+){1,3}$/,

    // 7. ISO 8601 日期/时间格式
    /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/,

    // 8. 模板占位符 (例如 {{var}}, ${var}, __VAR__)
    /^({{[^}]+}}|\${[^}]+}|__\w+__|%\w+)$/,

    // 9. CSS 选择器 (简单的 class/ID) 和十六进制颜色值
    /^(?:\.|#)[\w-]+$|^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/,

    // 10. 用户名 (例如 @username, @user.name, @user-name)
    /^@[\w.-]+$/,

    // 11. HTML 实体
    /^&\w+;$/,

    // 12. 中括号包裹的序号 (例如 [1], [99])
    /^\[\d+\]$/,

    // 13. 简单时间格式 (例如 12:30, 9:45:30)
    /^\d{1,2}:\d{2}(:\d{2})?$/,

    // 14. 包含常见扩展名的文件名 (例如: document.pdf, image.jpeg)
    /^[^\s\\/:]+?\.[a-zA-Z0-9]{2,5}$/,
  ];

  static DEFAULT_OPTIONS = DEFAULT_SETTING; // 默认配置选项
  static DEFAULT_RULE = GLOBLA_RULE; // 默认匹配规则

  // 判断是否为普通的 DOM 元素节点
  static isElement(el) {
    return el instanceof Element;
  }

  // 判断是否为 DOM 元素节点或文档片段
  static isElementOrFragment(el) {
    return el instanceof Element || el instanceof DocumentFragment;
  }

  /**
   * 判断目标元素是否为块级（Block）节点
   * // REVIEW: 缓存失效风险。使用 WeakMap 缓存了元素的 block 判定结果，如果在页面运行期间，
   * // 某个元素的 display 样式被动态修改（如从 none 变更为 block，或者从 inline 变更为 block），
   * // displayCache 中缓存的旧状态不会被失效或刷新，这可能导致后续的扫描和翻译无法准确处理该节点。
   * @param {Node} el - 待检测的 DOM 节点
   * @returns {boolean}
   */
  static isBlockNode(el) {
    if (!Translator.isElementOrFragment(el)) return false;

    // 若有显式的 inline 属性设置，直接判定非块级
    if (el.attributes?.display?.value?.includes("inline")) return false;
    // 若有显式的 block 属性设置，直接判定为块级
    if (el.attributes?.display?.value?.includes("block")) return true;

    // 若标签在内联标签集合中，直接判定非块级
    if (Translator.TAGS.INLINE.has(el.nodeName?.toUpperCase())) return false;
    // 若标签在块级标签集合中，直接判定为块级
    if (Translator.TAGS.BLOCK.has(el.nodeName?.toUpperCase())) return true;

    // 优先读取 WeakMap 缓存
    if (Translator.displayCache.has(el)) {
      return Translator.displayCache.get(el);
    }

    // 降级回滚：调用 getComputedStyle 进行高开销的布局样式计算
    const display = window.getComputedStyle(el).display;
    if (!display || display === "none" || display === "contents") {
      // 隐藏态/无盒态不写入缓存，避免把 display: none 误判并锁死为块级
      return false;
    }
    const isBlock = !display.startsWith("inline");
    Translator.displayCache.set(el, isBlock);
    return isBlock;
  }

  // 判断是否直接包含非空文本节点
  static hasTextNode(el) {
    if (!Translator.isElementOrFragment(el)) return false;
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && /\S/.test(child.nodeValue)) {
        return true;
      }
    }
    return false;
  }

  // 特殊字符转义
  static escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // 内置忽略元素
  static KISS_IGNORE_SELECTOR = `.${Translator.KISS_CLASS.warpper}, .${Translator.KISS_CLASS.hoverBubble}, .kiss-caption-container, .kiss-subtitle-controls,
  #${APP_CONSTS.fabID}, #${APP_CONSTS.boxID}, #kiss-rule-editor, #kiss-rule-highlights`;

  static BUILTIN_IGNORE_SELECTOR = `address, area, audio, br, canvas,
  data, datalist, embed, head, iframe, input, noscript, map,
  object, option, param, picture, progress,
  select, script, style, svg, track, textarea, template,
  video, wbr, .notranslate, [contenteditable='true'], [translate='no']`;

  #setting; // 设置选项
  #rule; // 规则
  #isInitialized = false; // 初始化状态
  #editorPaused = false;
  #pagePaused = false; // 黑名单暂停：只停本页网页翻译，不清共享请求池
  #isJsInjected = false; // 注入用户JS
  #isShadowRootJsInjected = false; //
  #mouseHoverEnabled = false; // 鼠标悬停翻译
  #enabled = false; // 全局默认状态
  #reportsToolbarIcon = true;
  #runId = 0; // 用于中止过期的异步请求
  #requestAbortController = new AbortController(); // 只取消本实例发出的翻译请求

  #transOnlyRevertTimer = null;
  #transOnlyRevertTarget = null;
  #transOnlyRevertEnabled = false;
  #boundTransOnlyMouseOver = null;
  #boundTransOnlyMouseOut = null;
  #termEntries = []; // 排序后的术语条目（parseTerms 输出，供 applyTermReplace 使用）
  #termMatcher = null; // 术语扫描 matcher（buildTermsMatcher 一次物化，热路径零编译）
  #combinedSkipsRegex; // 跳过文本正则表达式

  #placeholderCache = null; // 缓存正则对象
  #ignoreSelectorCache = null; // 缓存忽略元素选择器字符串
  #translationTagName = APP_LCNAME; // 翻译容器的标签名
  #docInfo = {}; // 网页信息
  #glossary = {}; // AI词典
  #blockSelectorInvalid = false; // 自定义块级选择器是否已确认无效
  #textClass = {}; // 译文样式class
  #lastActiveTextStyle = null; // 上次选中的有效译文样式
  #textSheet = null;
  #shadowRoots = new Set(); // 已注入 #textSheet 的 ShadowRoot 集合，用于设置热更新同步
  #apisMap = new Map(); // 用于接口快速查找

  #observedNodes = new WeakSet(); // 存储所有被识别出的、可翻译的 DOM 节点单元
  #translationNodes = new WeakMap(); // 存储所有插入到页面的译文节点
  #viewNodes = new Set(); // 当前在可视范围内的单元
  #processedNodes = new WeakMap(); // 已处理（已执行翻译DOM操作）的单元
  #rootNodes = new Set(); // 已监控的根节点
  #skipMoNodes = new WeakSet(); // 忽略变化的节点
  #ignoredMutationTargets = new WeakMap(); // 引用计数：临时忽略扩展自身 DOM 调整产生的变化
  #plainTextPreprocessingNodes = new WeakSet(); // 正在流式预处理的纯文本 pre
  #plainTextPreStates = new Map(); // 正在流式预处理的 pre -> 分批状态，用于中断回填
  #activeErrorPanelCleanups = new Set(); // 活动错误浮层的清理回调集合
  #wrapperErrorCleanups = new WeakMap(); // wrapper -> 对应错误浮层的清理回调
  #pageErrorStats = new Map(); // failureKey -> { count, message, retries: Array<Function> }
  #pageErrorBannerHost = null; // 页级批量错误聚合通知条 Shadow DOM 宿主
  #pageErrorBannerDismissedKeys = new Set();
  #hoverBubbleHideTimer = null; // 安全走廊：移出译文后短暂宽限以便滑入气泡复制
  #savedRuleStyles = new WeakMap(); // 节点 -> 注入规则样式前的原始 style.cssText 与引用计数
  #styledElements = new Set(); // 当前持有注入规则样式的节点集合
  #boundDomReadyHandler = null; // DOMContentLoaded 监听引用，stop 时解绑
  #translatedTitle = null; // 最近一次由扩展写入的译文标题，防 SPA 标题变更误覆盖

  #removeKeydownHandler; // 快捷键清理函数
  #removeKeydownHandler2; // 备用快捷键清理函数
  #removeMouseHoldHandlers; // 按住鼠标左键触发方式的清理函数

  #mouseHoldTimer = null; // 按住左键等待触发翻译的定时器
  #mouseHoldActive = false; // 是否处于按住左键状态
  #mouseHoldTriggered = false; // 本次按住是否已经触发过翻译
  #mouseHoldStartX = 0; // 按住左键时的起始 X 坐标
  #mouseHoldStartY = 0; // 按住左键时的起始 Y 坐标
  #mouseHoldDownTarget = null; // 按住左键按下时的事件目标（坐标定位失败时兜底）
  #boundMouseDownHandler = null; // 鼠标左键按下事件
  #boundMouseUpHandler = null; // 鼠标左键松开事件
  #boundMouseHoldMoveHandler = null; // 按住期间移动取消事件
  #boundMouseHoldClickHandler = null; // 按住翻译后拦截点击的事件
  #boundCancelMouseHold = null; // 取消按住状态的绑定函数
  #mouseHoldSuppressClick = false; // 本次按住翻译成功后是否阻止松开时的点击
  #mouseHoldPreventClickEnabled = false; // 本次按住是否启用“阻止点击跳转”
  #mouseHoldInteractive = false; // 按住起点是否位于链接/按钮等可交互元素上
  #holdRequestConcurrency = 0; // 按住触发翻译的在途 API 请求数
  #holdRequestWaiters = []; // 等待并发名额的翻译请求
  #holdRequestLimit = 5; // 按住触发翻译的最大并发请求数
  #holdUnitsCache = new WeakMap(); // 区域容器 -> 已收集的翻译单元（DOM 变更/重扫描时失效）
  #holdGeneration = 0; // 按住操作代次：语言检测期间还原/重触发后用于废弃过期任务
  #hoveredNode = null; // 存储当前悬停的可翻译节点
  #hoverPointer = { x: 0, y: 0 }; // 最近一次鼠标位置，用于定位气泡
  #hoverPointerValid = false; // 是否已经收到过有效的 mousemove 坐标
  #hoverDeepElement = null; // 最近一次 mousemove 在 Shadow DOM 内的实际目标（composedPath[0]）
  #hoverBubbleNode = null; // 鼠标悬停气泡容器
  #hoverBubbleTarget = null; // 当前气泡绑定的原文节点
  #hoverBubbleRunId = 0; // 用于丢弃过期的气泡翻译请求
  #hoverBubblePositionRaf = null; // 节流气泡定位的 RAF 句柄
  #hoverBubbleSize = null; // 缓存的气泡尺寸，避免 mousemove 反复触发布局测量
  #hoverOriginalTimer = null; // 延迟显示隐藏原文的定时器
  #hoverOriginalTimerTarget = null; // 当前等待显示原文的译文容器
  #boundMouseMoveHandler; // 鼠标事件
  #boundKeyDownHandler; // 键盘事件
  #windowMessageHandler = null;

  #debouncedFindShadowRoot = null;

  #io; // IntersectionObserver
  #ioFlush = null; // IntersectionObserver 节流刷新的取消句柄
  #ioPending = null; // IntersectionObserver 待同步节点集合
  #mo; // MutationObserver
  #dmm; // DebounceMouseMover

  #rescanQueue = new Set(); // “脏容器”队列
  #isQueueProcessing = false; // 队列处理状态标志

  #translationUpdates = [];
  #cancelTranslationUpdateFlush = null;

  // Batch writes across paragraphs before measuring layout again. Keep each
  // promise tied to its node's processing state so cleanup can cancel it.
  #queueTranslationUpdate(hostNode, callback, excludedElements = []) {
    return new Promise((resolve, reject) => {
      this.#translationUpdates.push({
        hostNode,
        callback,
        excludedElements,
        appliedRule: this.#processedNodes.get(hostNode),
        runId: this.#runId,
        resolve,
        reject,
      });
      if (this.#cancelTranslationUpdateFlush === null) {
        const flushUpdates = () => {
          this.#cancelTranslationUpdateFlush = null;
          const updates = this.#translationUpdates;
          this.#translationUpdates = [];
          const excluded = new Set(
            updates.flatMap((update) => update.excludedElements)
          );
          this.#withViewportAnchor(() => {
            for (const update of updates) {
              if (
                update.runId !== this.#runId ||
                !update.hostNode.isConnected ||
                this.#processedNodes.get(update.hostNode) !== update.appliedRule
              ) {
                if (
                  this.#processedNodes.get(update.hostNode) ===
                  update.appliedRule
                ) {
                  this.#processedNodes.delete(update.hostNode);
                }
                update.resolve(false);
                continue;
              }
              try {
                update.resolve(update.callback());
              } catch (err) {
                update.reject(err);
              }
            }
          }, excluded);
        };
        if (document.hidden) {
          const timeoutId = setTimeout(flushUpdates, 0);
          this.#cancelTranslationUpdateFlush = () => clearTimeout(timeoutId);
        } else {
          const frameId = requestAnimationFrame(flushUpdates);
          this.#cancelTranslationUpdateFlush = () =>
            cancelAnimationFrame(frameId);
        }
      }
    });
  }

  #cancelTranslationUpdates(shouldCancel = () => true) {
    this.#translationUpdates = this.#translationUpdates.filter((update) => {
      if (!shouldCancel(update.hostNode)) return true;
      if (this.#processedNodes.get(update.hostNode) === update.appliedRule) {
        this.#processedNodes.delete(update.hostNode);
      }
      update.resolve(false);
      return false;
    });
    if (
      !this.#translationUpdates.length &&
      this.#cancelTranslationUpdateFlush !== null
    ) {
      this.#cancelTranslationUpdateFlush();
      this.#cancelTranslationUpdateFlush = null;
    }
  }

  // 获取当前视口中的稳定锚点，用于 DOM 高度/结构发生改变（如插入译文）后保持滚动条位置，防止页面视觉闪烁或滚动位置发生偏移
  #captureViewportAnchor(excludedElements) {
    if (!document.elementFromPoint || !window.scrollBy) return null;

    // 测试视口中部的三个不同纵坐标点（50%, 33%, 66%），确保抓取到一个有效的可视 DOM 节点
    const points = [0.5, 0.33, 0.66];
    for (const ratio of points) {
      const x = Math.max(0, Math.floor(window.innerWidth / 2));
      const y = Math.max(
        0,
        Math.min(window.innerHeight - 1, Math.floor(window.innerHeight * ratio))
      );
      const element = document.elementFromPoint(x, y);
      let anchor = this.#normalizeViewportAnchor(element);
      // Descendants of removed or hidden originals are unstable anchors too.
      for (let node = anchor; node; ) {
        const parent = node.parentElement || node.getRootNode?.()?.host || null;
        if (excludedElements?.has(node)) anchor = parent;
        node = parent;
      }
      if (!anchor?.isConnected) continue;

      const rect = anchor.getBoundingClientRect();
      if (rect.width || rect.height) {
        return {
          element: anchor,
          top: rect.top,
          scrollContainer: this.#findScrollContainer(anchor),
        };
      }
    }

    return null;
  }

  // 规范化视口锚点，如果是译文容器节点，则向上归纳为对应的原文节点，以保证高度恢复的稳定性
  #normalizeViewportAnchor(element) {
    if (!element) return null;

    const wrapper = element.closest?.(`.${Translator.KISS_CLASS.warpper}`);
    if (!wrapper) return element;

    const { nodes } = this.#translationNodes.get(wrapper) || {};
    const originalNode = nodes?.find((node) => node.isConnected);
    if (originalNode?.nodeType === Node.ELEMENT_NODE) return originalNode;
    if (originalNode?.parentElement?.isConnected)
      return originalNode.parentElement;

    return wrapper.previousElementSibling || wrapper.parentElement;
  }

  // 向上查找最近的纵向可滚动祖先容器，兼容 Notion/Slack/Gmail 等内嵌滚动区域
  #findScrollContainer(element) {
    let node = element?.parentElement || null;
    while (
      node &&
      node !== document.body &&
      node !== document.documentElement
    ) {
      const overflowY = window.getComputedStyle(node).overflowY;
      const canScroll =
        (overflowY === "auto" ||
          overflowY === "scroll" ||
          overflowY === "overlay") &&
        node.scrollHeight > node.clientHeight;
      if (canScroll) return node;
      node = node.parentElement;
    }
    return null;
  }

  // 恢复滚动视口的锚点位置，通过计算锚点元素的位移差进行补偿滚动
  #restoreViewportAnchor(anchor) {
    if (!anchor?.element?.isConnected) return;

    const currentTop = anchor.element.getBoundingClientRect().top;
    const offset = currentTop - anchor.top;
    if (Math.abs(offset) <= 0.5) return;

    const scrollContainer = anchor.scrollContainer?.isConnected
      ? anchor.scrollContainer
      : this.#findScrollContainer(anchor.element);
    if (scrollContainer) {
      scrollContainer.scrollTop += offset;
      return;
    }

    const scrollingElement =
      document.scrollingElement || document.documentElement;
    if (!scrollingElement) return;

    const overflowY = window.getComputedStyle(scrollingElement).overflowY;
    const canScrollDocument =
      scrollingElement.scrollHeight > scrollingElement.clientHeight &&
      overflowY !== "hidden" &&
      overflowY !== "clip";
    if (!canScrollDocument) return;

    window.scrollBy(0, offset);
  }

  // 包装执行 DOM 修改的回调函数，并在前后自动完成视口滚动稳定保护
  #withViewportAnchor(callback, excludedElements) {
    const anchor = this.#captureViewportAnchor(excludedElements);
    try {
      return callback();
    } finally {
      this.#restoreViewportAnchor(anchor);
    }
  }

  // 忽略元素（按当前规则缓存，updateRule 修改相关字段时失效）
  get #ignoreSelector() {
    if (this.#ignoreSelectorCache === null) {
      this.#ignoreSelectorCache = this.#getIgnoreSelector(this.#rule);
    }
    return this.#ignoreSelectorCache;
  }

  #getIgnoreSelector(rule) {
    if (rule.scanAll === "true" || rule.isPlainText === "true") {
      return Translator.KISS_IGNORE_SELECTOR;
    }

    // 安全类 BUILTIN_IGNORE_SELECTOR 在 autoScan === "false" 时依然无条件生效
    const selectors = [
      Translator.KISS_IGNORE_SELECTOR,
      Translator.BUILTIN_IGNORE_SELECTOR,
    ];

    const userSelector = rule.ignoreSelector?.trim();
    if (userSelector) {
      selectors.push(userSelector);
    }

    return selectors.join(", ");
  }

  #safeMatches(node, selector) {
    if (!selector || typeof node?.matches !== "function") return false;
    try {
      return node.matches(selector);
    } catch {
      return false;
    }
  }

  #safeClosest(node, selector) {
    if (!selector || typeof node?.closest !== "function") return null;
    try {
      return node.closest(selector);
    } catch {
      return null;
    }
  }

  #safeQuerySelectorAll(root, selector) {
    if (!selector || typeof root?.querySelectorAll !== "function") return [];
    try {
      return root.querySelectorAll(selector);
    } catch {
      return [];
    }
  }

  #isIgnoredElement(node) {
    return (
      node?.nodeType === Node.ELEMENT_NODE &&
      this.#safeMatches(node, this.#ignoreSelector)
    );
  }

  #matchesBlockSelector(node) {
    const selector = this.#rule.blockSelector?.trim();
    if (
      !selector ||
      this.#blockSelectorInvalid ||
      !Translator.isElement(node)
    ) {
      return false;
    }

    try {
      return node.matches(selector);
    } catch (err) {
      this.#blockSelectorInvalid = true;
      kissLog("invalid blockSelector", err);
      return false;
    }
  }

  #appendCssText(node, cssText, label) {
    if (typeof cssText !== "string" || !cssText.trim()) return false;

    try {
      const style = node?.style;
      if (
        !style ||
        typeof style !== "object" ||
        typeof style.cssText !== "string"
      ) {
        return false;
      }

      const trimmedCss = cssText.trim();
      let record = this.#savedRuleStyles.get(node);
      if (!record) {
        record = {
          originalCssText: style.cssText,
          hadStyleAttr: node.hasAttribute?.("style") ?? Boolean(style.cssText),
          refCount: 0,
          appliedCssTexts: new Set(),
        };
        this.#savedRuleStyles.set(node, record);
        this.#styledElements.add(node);
      }

      record.refCount += 1;
      if (!record.appliedCssTexts.has(trimmedCss)) {
        const currentCss = (style.cssText || "").trim();
        const separator =
          currentCss && !currentCss.endsWith(";")
            ? "; "
            : currentCss
              ? " "
              : "";
        style.cssText = `${currentCss}${separator}${trimmedCss}`;
        record.appliedCssTexts.add(trimmedCss);
      }
      return true;
    } catch (err) {
      kissLog("append rule style error", label, err);
      return false;
    }
  }

  #restoreRuleStyle(node, record) {
    if (!node || !record) return;
    try {
      if (record.hadStyleAttr) {
        node.style.cssText = record.originalCssText;
      } else {
        node.removeAttribute?.("style");
      }
    } catch (err) {
      kissLog("restore rule style error", err);
    }
    this.#savedRuleStyles.delete(node);
    this.#styledElements.delete(node);
  }

  #releaseRuleStyle(node) {
    const record = this.#savedRuleStyles.get(node);
    if (!record) return;
    record.refCount -= 1;
    if (record.refCount <= 0) {
      this.#restoreRuleStyle(node, record);
    }
  }

  #restoreAllRuleStyles() {
    const elements = Array.from(this.#styledElements);
    elements.forEach((node) => {
      const record = this.#savedRuleStyles.get(node);
      if (record) {
        this.#restoreRuleStyle(node, record);
      } else {
        this.#styledElements.delete(node);
      }
    });
  }

  #pruneDisconnectedNodes() {
    if (this.#styledElements.size > 0) {
      this.#styledElements.forEach((node) => {
        if (!node?.isConnected) {
          this.#styledElements.delete(node);
          this.#savedRuleStyles.delete(node);
        }
      });
    }
    if (this.#shadowRoots.size > 0) {
      this.#shadowRoots.forEach((shadowRoot) => {
        if (!shadowRoot?.host?.isConnected) {
          this.#shadowRoots.delete(shadowRoot);
          this.#rootNodes.delete(shadowRoot);
        }
      });
    }
  }

  #isBlockNode(node) {
    if (this.#matchesBlockSelector(node)) return true;
    return Translator.isBlockNode(node);
  }

  #hasBlockNode(node) {
    if (!Translator.isElementOrFragment(node)) return false;
    for (const child of node.childNodes) {
      if (this.#isBlockNode(child)) {
        return true;
      }
    }
    return false;
  }

  #getPlainTextChunkLimit() {
    // 单个纯文本块必须小于段落长度上限，避免后续 #isInvalidText 直接过滤。
    const hardLimit = Math.max(1, TRANS_MAX_LENGTH - 1);

    // 控制默认块大小，避免纯文本页面一次请求过长文本。
    return Math.min(3000, hardLimit);
  }

  #findPlainTextBreakIndex(text, limit) {
    const slice = text.slice(0, limit + 1);
    let breakIndex = -1;
    // 优先在句尾或换行处切分，减少把一句话截断的概率。
    const naturalBreakRegex = /(?:[。！？]+|[.?!]+(?=\s+|$)|\n+)/g;
    let match;

    while ((match = naturalBreakRegex.exec(slice)) !== null) {
      const candidate = match.index + match[0].length;
      if (candidate > 0 && candidate <= limit) {
        breakIndex = candidate;
      }
    }

    if (breakIndex > Math.floor(limit * 0.4)) {
      return breakIndex;
    }

    for (let i = limit; i > Math.floor(limit * 0.4); i--) {
      if (/\s/.test(text[i - 1])) {
        return i;
      }
    }

    return limit;
  }

  #readPlainTextNewline(source, offset) {
    let count = 0;
    let nextOffset = offset;

    while (nextOffset < source.length) {
      const char = source[nextOffset];
      if (char === "\r") {
        count++;
        nextOffset += source[nextOffset + 1] === "\n" ? 2 : 1;
      } else if (char === "\n") {
        count++;
        nextOffset++;
      } else {
        break;
      }
    }

    return count ? { count, nextOffset } : null;
  }

  #findPlainTextLineEnd(source, offset) {
    let cursor = offset;

    while (cursor < source.length) {
      const char = source[cursor];
      if (char === "\r" || char === "\n") break;
      cursor++;
    }

    return cursor;
  }

  #readNextPlainTextChunk(source, offset, limit) {
    if (offset >= source.length) return null;

    const newline = this.#readPlainTextNewline(source, offset);
    if (newline) {
      return {
        type: "break",
        count: Math.max(0, newline.count - 1),
        nextOffset: newline.nextOffset,
      };
    }

    const lineEnd = this.#findPlainTextLineEnd(source, offset);
    const lineLength = lineEnd - offset;

    if (lineLength <= limit) {
      return {
        type: "text",
        value: source.slice(offset, lineEnd),
        nextOffset: lineEnd,
      };
    }

    // 超长单行继续按自然边界或硬上限拆分，保证每个 span 可单独翻译；仅切取 limit+1 窗口避免 O(N^2) 复制。
    const splitIndex = this.#findPlainTextBreakIndex(
      source.slice(offset, Math.min(lineEnd, offset + limit + 1)),
      limit
    );

    return {
      type: "text",
      value: source.slice(offset, offset + splitIndex),
      nextOffset: offset + splitIndex,
    };
  }

  #createPlainTextChunkNode(chunk) {
    if (chunk.type !== "text" || !chunk.value) return null;

    const span = document.createElement("span");
    span.style.cssText = "display: block; white-space: pre-wrap;";
    span.textContent = chunk.value;

    return span;
  }

  #restoreInterruptedPlainTextPre(pre, state) {
    if (!state) return;
    const remaining =
      (state.pendingBreaks > 0 ? "\n".repeat(state.pendingBreaks) : "") +
      (state.offset < state.source.length
        ? state.source.slice(state.offset)
        : "");
    if (remaining && pre?.isConnected) {
      pre.appendChild(document.createTextNode(remaining));
    }
    if (pre?.dataset) {
      delete pre.dataset.kissPreprocessed;
    }
    state.offset = state.source.length;
    state.pendingBreaks = 0;
    this.#plainTextPreprocessingNodes.delete(pre);
    this.#plainTextPreStates.delete(pre);
  }

  #restoreAllInterruptedPlainTextPres() {
    const entries = Array.from(this.#plainTextPreStates.entries());
    entries.forEach(([pre, state]) => {
      this.#restoreInterruptedPlainTextPre(pre, state);
    });
  }

  #appendPlainTextPreBatch(pre, state, isInitialBatch = false) {
    if (
      state.runId !== this.#runId ||
      !pre.isConnected ||
      this.#rule.isPlainText !== "true"
    ) {
      this.#restoreInterruptedPlainTextPre(pre, state);
      return;
    }

    const limit = this.#getPlainTextChunkLimit();
    const maxNodes = isInitialBatch ? 20 : 100;
    const maxDuration = isInitialBatch ? Infinity : 10;
    const startedAt = performance.now?.() || Date.now();
    const fragment = document.createDocumentFragment();
    const textNodes = [];
    let nodeCount = 0;

    while (
      (state.offset < state.source.length || state.pendingBreaks > 0) &&
      nodeCount < maxNodes
    ) {
      if (state.pendingBreaks > 0) {
        fragment.appendChild(document.createElement("br"));
        state.pendingBreaks--;
        nodeCount++;
        continue;
      }

      const chunk = this.#readNextPlainTextChunk(
        state.source,
        state.offset,
        limit
      );
      if (!chunk) break;

      state.offset = chunk.nextOffset;

      if (chunk.type === "break") {
        // 一个换行只结束当前 span；连续换行额外生成 br 来保留空白行。
        state.pendingBreaks += chunk.count;
      } else {
        const node = this.#createPlainTextChunkNode(chunk);
        if (node) {
          fragment.appendChild(node);
          textNodes.push(node);
          nodeCount++;
        }
      }

      if (
        !isInitialBatch &&
        nodeCount > 0 &&
        (performance.now?.() || Date.now()) - startedAt >= maxDuration
      ) {
        break;
      }
    }

    if (fragment.childNodes.length) {
      pre.appendChild(fragment);
      textNodes.forEach((node) => this.#startObserveNode(node));
    }

    if (state.offset < state.source.length || state.pendingBreaks > 0) {
      scheduleIdle(() => this.#appendPlainTextPreBatch(pre, state), 100);
    } else {
      pre.dataset.kissPreprocessed = "true";
      this.#plainTextPreprocessingNodes.delete(pre);
      this.#plainTextPreStates.delete(pre);
    }
  }

  #initPlainTextPre(pre) {
    if (
      pre.dataset.kissPreprocessed === "true" ||
      this.#plainTextPreprocessingNodes.has(pre)
    ) {
      return;
    }

    // 使用 textContent 读取纯文本，避免把 <tag> 这类内容重新解析成 HTML。
    const state = {
      source: pre.textContent || "",
      offset: 0,
      runId: this.#runId,
      pendingBreaks: 0,
    };

    this.#plainTextPreprocessingNodes.add(pre);
    this.#plainTextPreStates.set(pre, state);
    pre.replaceChildren();
    this.#appendPlainTextPreBatch(pre, state, true);
  }

  // 接口参数
  // todo: 不用频繁查找计算
  get #apiSetting() {
    return this.#apisMap.get(this.#rule.apiSlug) || DEFAULT_API_SETTING;
  }

  // 气泡模式可使用独立接口；配置失效时继续跟随当前网页规则。
  get #hoverBubbleApiSetting() {
    const apiSlug = this.#setting.mouseHoverSetting?.apiSlug;
    if (!apiSlug || apiSlug === GLOBAL_KEY) {
      return this.#apiSetting;
    }

    const apiSetting = this.#apisMap.get(apiSlug);
    return apiSetting && !apiSetting.isDisabled ? apiSetting : this.#apiSetting;
  }

  get #transAllnow() {
    const apiValue = this.#apisMap.get(this.#rule.apiSlug)?.transAllnow;
    return apiValue === true || apiValue === "true";
  }

  get #rootMargin() {
    const apiValue = this.#apisMap.get(this.#rule.apiSlug)?.rootMargin;
    const rootMargin = Number(
      apiValue !== undefined && apiValue !== "" ? apiValue : 500
    );

    return Number.isFinite(rootMargin) ? rootMargin : 500;
  }

  // 占位符配置（包含正则）
  get #placeholderConfig() {
    if (this.#placeholderCache) {
      return this.#placeholderCache;
    }

    const parts = String(this.#apiSetting.placeholder || "{{ }}").split(" ");
    const startDelimiter = parts[0] || "{{";
    const endDelimiter = parts[1] ?? "";

    const tagName =
      typeof this.#apiSetting.placetag === "string" && this.#apiSetting.placetag
        ? this.#apiSetting.placetag
        : "i";

    const format = this.#apiSetting.placetagFormat || "compact"; // 占位符格式
    const safeTag = "span";

    // 1. 缓存常用还原正则（转义 tagName，attribute 模式兼容带引号与无引号属性）
    const escapedTagName = Translator.escapeRegex(tagName);
    let openRegex, closeRegex;
    if (format === "attribute") {
      openRegex = new RegExp(
        `<${escapedTagName}\\s+i=["']?(\\d+)["']?\\s*>`,
        "gi"
      );
      closeRegex = new RegExp(`<\\/${escapedTagName}>`, "gi");
    } else {
      openRegex = new RegExp(`<${escapedTagName}(\\d+)>`, "gi");
      closeRegex = new RegExp(`<\\/${escapedTagName}(\\d+)>`, "gi");
    }

    // 2. 创建普通占位符正则（标签占位符在restoreFromTranslation中单独处理）
    // 只匹配普通占位符 {{1}}, {{2}} 等
    const escapedStart = Translator.escapeRegex(startDelimiter);
    const escapedEnd = Translator.escapeRegex(endDelimiter);
    const placeholderPattern = `${escapedStart}\\d+${escapedEnd}`;
    const placeholderRegex = new RegExp(placeholderPattern, "g");

    const result = {
      startDelimiter,
      endDelimiter,
      tagName,
      format,
      safeTag,
      openRegex,
      closeRegex,
      placeholderRegex,
    };

    this.#placeholderCache = result;
    return result;
  }

  constructor({ rule = {}, setting = {}, isIframe = false }) {
    this.#setting = { ...Translator.DEFAULT_OPTIONS, ...setting };
    this.#rule = { ...Translator.DEFAULT_RULE, ...rule };
    this.#reportsToolbarIcon = !isIframe;
    if (this.#rule.textStyle && this.#rule.textStyle !== OPT_STYLE_NONE) {
      this.#lastActiveTextStyle = this.#rule.textStyle;
    }
    this.#apisMap = createApisMap(this.#setting.transApis);

    this.#combinedSkipsRegex = new RegExp(
      Translator.BUILTIN_SKIP_PATTERNS.map((r) => `(${r.source})`).join("|")
    );

    this.#parseTerms(this.#rule.terms);
    // this.#parseAITerms(this.#rule.aiTerms);
    this.#glossary = parseAITerms(this.#rule.aiTerms);
    this.#createTextStyles();

    this.#boundMouseMoveHandler = this.#handleMouseMove.bind(this);
    this.#boundKeyDownHandler = this.#handleKeyDown.bind(this);

    this.#io = this.#createIntersectionObserver();
    this.#mo = this.#createMutationObserver();
    this.#dmm = this.#createDebounceMouseMover();

    this.#windowMessageHandler = this.#handleWindowMessage.bind(this);
    this.#debouncedFindShadowRoot = debounce(
      this.#findAndObserveShadowRoot.bind(this),
      300
    );

    // 鼠标悬停翻译
    if (this.#setting.mouseHoverSetting.useMouseHover) {
      this.#enableMouseHover();
    }

    // 仅显示译文模式下悬浮恢复原文
    if (
      this.#rule.transOnly === "true" &&
      this.#rule.transOnlyRevert === "true"
    ) {
      this.#enableTransOnlyRevert();
    }

    if (document.readyState === "loading") {
      this.#boundDomReadyHandler = () => {
        this.#boundDomReadyHandler = null;
        this.#run();
      };
      document.addEventListener(
        "DOMContentLoaded",
        this.#boundDomReadyHandler,
        { once: true }
      );
    } else {
      this.#run();
    }
  }

  // 启动
  #run() {
    if (this.#editorPaused) return;
    if (this.#rule.transOpen === "true") {
      this.enable();
    } else {
      this.#init();
    }
  }

  // 初始化
  #init() {
    this.#isInitialized = true;
    // 重新初始化意味着规则/DOM 都可能变化，按住翻译的区域单元缓存全部失效
    this.#holdUnitsCache = new WeakMap();

    // 注入JS/CSS
    this.#initInjector();

    // 纯文本预处理
    if (this.#rule.isPlainText === "true") {
      document.querySelectorAll("pre").forEach((pre) => {
        this.#initPlainTextPre(pre);
      });
    }

    // 查找根节点并扫描（仅语法非法时回退至 body，合法但暂无节点时不误译全页）
    const rootsSelector = this.#rule.rootsSelector || "body";
    let roots;
    try {
      roots = document.querySelectorAll(rootsSelector);
    } catch {
      roots = document.querySelectorAll("body");
    }
    roots.forEach((root) => {
      this.#startObserveRoot(root);
    });

    if (this.#rule.scanAll === "true" || this.#rule.hasShadowroot === "true") {
      this.#attachShadowRootListener();
      this.#findAndObserveShadowRoot();
    }
  }

  #handleWindowMessage(event) {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    if (event.data?.type === MSG_SHADOW_ROOT_CREATED) {
      this.#debouncedFindShadowRoot();
    }
  }

  #attachShadowRootListener() {
    if (!this.#isShadowRootJsInjected) {
      const id = `${APP_LCNAME}-inject-shadowroot-js`;
      injectJs(INJECTOR.shadowroot, id);

      this.#isShadowRootJsInjected = true;
    }

    window.addEventListener("message", this.#windowMessageHandler);
  }

  #removeShadowRootListener() {
    window.removeEventListener("message", this.#windowMessageHandler);
  }

  // 查找现有的所有shadowroot
  #findAndObserveShadowRoot() {
    if (!this.#isInitialized) return;
    this.#pruneDisconnectedNodes();
    try {
      this.#findAllShadowRoots().forEach((shadowRoot) => {
        this.#startObserveShadowRoot(shadowRoot);
      });
    } catch (err) {
      kissLog("findAllShadowRoots", err);
    }
  }

  // 创建样式
  #textStyleCode(textStyle) {
    if (Object.prototype.hasOwnProperty.call(builtinStylesMap, textStyle)) {
      return builtinStylesMap[textStyle] || "";
    }
    const custom = (this.#setting.customStyles || []).find(
      (item) => item?.styleSlug === textStyle
    );
    return typeof custom?.styleCode === "string" ? custom.styleCode : "";
  }

  #createTextStyles() {
    const [textClass, textStyles] = genTextClass(this.#setting.customStyles);
    this.#textClass = textClass;
    const cssText = `${textStyles}\n${PAGE_TRANSLATION_CHROME_CSS}`;
    ensurePageTranslationChromeStyle();

    const oldSheet = this.#textSheet;
    const textSheet = new CSSStyleSheet();
    textSheet.replaceSync(cssText);
    this.#textSheet = textSheet;
    if (document?.adoptedStyleSheets) {
      const filtered = document.adoptedStyleSheets.filter(
        (sheet) => sheet !== oldSheet && sheet !== textSheet
      );
      document.adoptedStyleSheets = [...filtered, textSheet];
    } else {
      const styleId = `${APP_LCNAME}-text-styles`;
      let styleEl = document.getElementById(styleId);
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = styleId;
        (document.head || document.documentElement)?.appendChild(styleEl);
      }
      styleEl.textContent = cssText;
    }
  }

  #injectSheet(shadowRoot) {
    if (!shadowRoot?.adoptedStyleSheets) return;
    this.#shadowRoots.add(shadowRoot);
    if (!shadowRoot.adoptedStyleSheets.includes(this.#textSheet)) {
      shadowRoot.adoptedStyleSheets = [
        ...shadowRoot.adoptedStyleSheets,
        this.#textSheet,
      ];
    }
  }

  #syncShadowRootStyleSheets(oldSheet, newSheet) {
    this.#shadowRoots.forEach((shadowRoot) => {
      if (!shadowRoot?.host?.isConnected) {
        this.#shadowRoots.delete(shadowRoot);
        this.#rootNodes.delete(shadowRoot);
        return;
      }
      try {
        const sheets = shadowRoot.adoptedStyleSheets.filter(
          (sheet) => sheet !== oldSheet && sheet !== newSheet
        );
        shadowRoot.adoptedStyleSheets = [...sheets, newSheet];
      } catch (err) {
        kissLog("sync shadowRoot stylesheet error", err);
      }
    });
  }

  // 同步单个译文节点的样式类、继承排版与附加 CSS（复用于 #syncRenderedStyleClasses 与 #updateStyle）
  #applyInnerStyleState(
    wrapper,
    inner,
    hostNode,
    {
      oldTokens = [],
      newTokens = [],
      newStyleCode,
      ownsBackground,
      oldExtStyle = "",
    }
  ) {
    if (oldTokens.length) inner.classList.remove(...oldTokens);
    if (newTokens.length) inner.classList.add(...newTokens);

    if (oldExtStyle?.trim()) {
      clearInlineCss(inner, oldExtStyle);
    }

    BILINGUAL_TYPOGRAPHY_PROPERTIES.forEach((property) => {
      if (styleOwnsProperty(newStyleCode, property)) {
        inner.style.removeProperty(property);
      }
    });
    if (
      styleOwnsProperty(newStyleCode, "color") ||
      styleOwnsProperty(newStyleCode, "-webkit-text-fill-color")
    ) {
      inner.style.removeProperty("-webkit-text-fill-color");
    }

    if (hostNode) {
      applySourceTypography(wrapper, hostNode);
      applySourceTypography(inner, hostNode, newStyleCode);
    }

    clearPageTranslationChrome(wrapper, { surface: true });
    if (ownsBackground) {
      inner.style.removeProperty("background");
      inner.style.removeProperty("background-color");
      inner.style.removeProperty("background-image");
      clearPageTranslationChrome(inner, { surface: false });
    } else {
      inner.style.removeProperty("background");
      clearPageTranslationChrome(inner, { surface: true });
    }

    if (this.#rule?.textExtStyle?.trim()) {
      applyInlineCss(inner, this.#rule.textExtStyle);
    }
  }

  #syncRenderedStyleClasses(oldTextClass, newTextClass) {
    const activeStyle = this.#rule.textStyle;
    const oldTokens = (oldTextClass?.[activeStyle] || "")
      .split(/\s+/)
      .filter(Boolean);
    const newTokens = (newTextClass?.[activeStyle] || "")
      .split(/\s+/)
      .filter(Boolean);
    const styleChanged =
      oldTokens.join(" ") !== newTokens.join(" ") &&
      (oldTokens.length > 0 || newTokens.length > 0);
    const newStyleCode = this.#textStyleCode(activeStyle);
    const ownsBackground = [
      "background",
      "background-color",
      "background-image",
    ].some((property) => styleOwnsProperty(newStyleCode, property));

    const origStyle = this.#rule.originalTextStyle;
    const oldOrigTokens = (oldTextClass?.[origStyle] || "")
      .split(/\s+/)
      .filter(Boolean);
    const newOrigTokens = (newTextClass?.[origStyle] || "")
      .split(/\s+/)
      .filter(Boolean);
    const origChanged =
      oldOrigTokens.join(" ") !== newOrigTokens.join(" ") &&
      (oldOrigTokens.length > 0 || newOrigTokens.length > 0);

    if (!styleChanged && !origChanged) return;

    this.#rootNodes.forEach((root) => {
      if (styleChanged) {
        root
          .querySelectorAll(`.${Translator.KISS_CLASS.warpper}`)
          .forEach((wrapper) => {
            const inner = wrapper.querySelector?.(
              `:scope > .${Translator.KISS_CLASS.inner}`
            );
            if (!inner) return;
            this.#applyInnerStyleState(wrapper, inner, wrapper.parentElement, {
              oldTokens,
              newTokens,
              newStyleCode,
              ownsBackground,
            });
          });
      }
      if (origChanged) {
        root
          .querySelectorAll(`.${Translator.KISS_CLASS.original}`)
          .forEach((orig) => {
            if (oldOrigTokens.length) orig.classList.remove(...oldOrigTokens);
            if (newOrigTokens.length) orig.classList.add(...newOrigTokens);
          });
      }
    });
  }

  // 解析专业术语字符串
  #parseTerms(termsString) {
    this.#termEntries = [];
    this.#termMatcher = null;

    if (!termsString || typeof termsString !== "string") return;

    // 纯函数解析：按 key.length 降序、同 key 去重、非法正则收集。
    const { terms, invalid, diagnostics, hasErrors } = parseTerms(termsString);

    if (invalid.length > 0) {
      invalid.forEach(({ key, error }) =>
        kissLog(`Invalid RegExp for term: "${key}"`, error)
      );
    }

    // 保留诊断与 hasErrors 日志，但不再因任一非法段
    // 禁用整份术语：parseTerms 已逐条排除非法项，返回的 terms 是可安全应用的合法集合。
    if (hasErrors) {
      kissLog("Term parse errors (legal terms still applied): ", diagnostics);
    }

    this.#termEntries = terms;
    // matcher 一次物化槽位表与 phase 正则，逐文本节点扫描零编译；
    // 规则更新走 #parseTerms 整体重建，热更新自然失效。
    this.#termMatcher = buildTermsMatcher(terms);
  }

  // 监控翻译单元的可见性
  #createIntersectionObserver() {
    const rootMargin = this.#rootMargin;

    const pending = new Set();
    const flush = debounce(() => {
      if (!pending.size) return;
      this.#pruneDisconnectedNodes();
      const batch = Array.from(pending);
      pending.clear();
      this.#withViewportAnchor(() => {
        batch.forEach((node) => this.#performSyncNode(node, { anchor: false }));
      });
    }, TRANS_INTERVAL);

    this.#ioPending = pending;
    this.#ioFlush = flush;

    return new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            this.#viewNodes.add(entry.target);
            pending.add(entry.target);
            flush();
          } else {
            this.#viewNodes.delete(entry.target);
            pending.delete(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: `${rootMargin}px 0px ${rootMargin}px 0px` }
    );
  }

  #handleMutations(mutations) {
    for (const mutation of mutations) {
      if (
        (this.#ignoredMutationTargets.get(mutation.target) || 0) > 0 ||
        this.#skipMoNodes.has(mutation.target) ||
        this.#plainTextPreprocessingNodes.has(mutation.target)
      ) {
        continue;
      }

      if (mutation.type === "characterData") {
        if (
          mutation.oldValue !== mutation.target.nodeValue &&
          !this.#combinedSkipsRegex.test(mutation.target.nodeValue)
        ) {
          this.#queueForRescan(mutation.target.parentElement);
        }
      } else if (mutation.type === "childList") {
        let nodes = new Set();
        let hasText = false;
        mutation.addedNodes.forEach((node) => {
          if (
            this.#skipMoNodes.has(node) ||
            node.nodeName?.toLowerCase() === this.#translationTagName
          ) {
            return;
          }

          if (node.nodeType === Node.TEXT_NODE) {
            hasText = true;
          } else if (Translator.isElementOrFragment(node)) {
            nodes.add(node);
          }
        });
        if (hasText) {
          this.#queueForRescan(mutation.target);
        } else {
          nodes.forEach((node) => this.#queueForRescan(node));
        }
      }
    }
  }

  // 监控页面动态变化
  #createMutationObserver() {
    return new MutationObserver((mutations) => {
      this.#handleMutations(mutations);
    });
  }

  #withIgnoredMutations(targets, callback) {
    const validTargets = targets.filter((target) => target instanceof Node);
    // 先把回调前已经排队的页面变更冲刷处理，避免被误忽略。
    const pendingBefore = this.#mo?.takeRecords?.() || [];
    if (pendingBefore.length) {
      this.#handleMutations(pendingBefore);
    }
    validTargets.forEach((target) => {
      this.#ignoredMutationTargets.set(
        target,
        (this.#ignoredMutationTargets.get(target) || 0) + 1
      );
    });
    try {
      return callback();
    } finally {
      // 同步拉取并处理回调期间的记录：目标节点处于引用计数内会被精确屏蔽，其他节点不受影响。
      const during = this.#mo?.takeRecords?.() || [];
      if (during.length) {
        this.#handleMutations(during);
      }
      validTargets.forEach((target) => {
        const next = (this.#ignoredMutationTargets.get(target) || 1) - 1;
        if (next <= 0) {
          this.#ignoredMutationTargets.delete(target);
        } else {
          this.#ignoredMutationTargets.set(target, next);
        }
      });
    }
  }

  // 节流的鼠标悬停事件
  #createDebounceMouseMover() {
    return debounce((targetNode) => {
      if (!this.#mouseHoverEnabled) return;
      const startNode = targetNode;

      // 仅译文模式下，真实鼠标目标是扩展生成的译文容器；必须先于普通页面节点识别。
      const translationWrapper = startNode.closest?.(
        `.${Translator.KISS_CLASS.warpper}`
      );
      const {
        mouseHoverKey = [],
        mouseHoverKey2 = [],
        mouseHoverKeyHold = false,
        mouseHoverKey2Hold = false,
      } = this.#setting.mouseHoverSetting;
      const hasMouseHoverTrigger =
        mouseHoverKey.length > 0 ||
        mouseHoverKey2.length > 0 ||
        mouseHoverKeyHold ||
        mouseHoverKey2Hold;

      if (translationWrapper) {
        this.#hoveredNode = translationWrapper;
        if (this.#canShowOriginalInHoverBubble(translationWrapper)) {
          if (hasMouseHoverTrigger) {
            // 配置了快捷键时只记录目标，等待快捷键回调立即显示原文。
            this.#clearHoverOriginalTimer();
            if (this.#hoverBubbleTarget !== translationWrapper) {
              this.#hideHoverBubble();
            }
          } else {
            this.#scheduleOriginalHoverBubble(translationWrapper);
          }
        } else {
          this.#hideHoverBubble();
        }
        return;
      }

      if (
        this.#hoverOriginalTimerTarget ||
        this.#hoverBubbleTarget?.classList?.contains(
          Translator.KISS_CLASS.warpper
        )
      ) {
        // 鼠标已离开译文，取消待显示任务并清除现有原文气泡。
        this.#hideHoverBubble();
      }

      let foundNode = null;
      while (targetNode && targetNode !== document.body) {
        if (this.#observedNodes.has(targetNode)) {
          foundNode = targetNode;
          break;
        }
        targetNode = targetNode.parentElement;
      }
      this.#hoveredNode = foundNode || startNode;

      if (!hasMouseHoverTrigger && !this.#isInitialized) {
        this.#init();
      }
      if (!hasMouseHoverTrigger && foundNode) {
        this.#toggleTargetNode(foundNode);
      } else if (!foundNode && this.#isMouseHoverBubbleMode()) {
        this.#hideHoverBubble();
      }
    }, 100);
  }

  // 跟踪鼠标下的可翻译节点
  #handleMouseMove(event) {
    this.#hoverPointer = { x: event.clientX, y: event.clientY };
    this.#hoverPointerValid = true;
    if (
      this.#isMouseHoverBubbleMode() &&
      this.#hoverBubbleNode &&
      !this.#hoverBubbleNode.hidden &&
      this.#hoverBubblePositionRaf === null
    ) {
      this.#hoverBubblePositionRaf = requestAnimationFrame(() => {
        this.#hoverBubblePositionRaf = null;
        if (this.#hoverBubbleNode && !this.#hoverBubbleNode.hidden) {
          this.#positionHoverBubble();
        }
      });
    }
    let targetNode = event.composedPath()[0];
    // 记录 Shadow DOM 内的实际目标：elementFromPoint 对 Shadow DOM 只返回宿主元素
    this.#hoverDeepElement =
      targetNode?.nodeType === Node.ELEMENT_NODE
        ? targetNode
        : targetNode?.parentElement || targetNode;
    this.#dmm(targetNode);
  }

  // 快捷键按下时的处理器
  #handleKeyDown() {
    if (!this.#isInitialized) {
      this.#init();
    }
    let targetNode = this.#hoveredNode;
    // 译文容器不属于 observedNodes，快捷键路径需要在普通可翻译节点校验之前处理。
    if (this.#canShowOriginalInHoverBubble(targetNode)) {
      this.#showOriginalHoverBubble(targetNode);
      return;
    }
    if (!targetNode || !this.#observedNodes.has(targetNode)) return;

    this.#toggleTargetNode(targetNode);
  }

  // 触发段落翻译
  toggleHoverNode() {
    this.#handleKeyDown();
  }

  // 获取按住左键触发翻译需要等待的毫秒数
  #getMouseHoldDelay() {
    const delay = Number(this.#setting.mouseHoverSetting?.mouseHoverHoldDelay);
    return Number.isFinite(delay) && delay > 0
      ? delay
      : DEFAULT_MOUSE_HOVER_HOLD_DELAY;
  }

  // 按住左键译文是否独立成块显示（默认独立成块，便于长文对照阅读）
  #getMouseHoldBlockDisplay() {
    const display =
      this.#setting.mouseHoverSetting?.mouseHoverTransDisplay ||
      OPT_MOUSE_HOVER_TRANS_DISPLAY_BLOCK;
    return display !== OPT_MOUSE_HOVER_TRANS_DISPLAY_INLINE;
  }

  // 注册“按住鼠标左键不放”触发翻译/还原的监听
  #registerMouseHoldHandler() {
    if (this.#removeMouseHoldHandlers) return;

    this.#boundMouseDownHandler = (event) => this.#handleMouseHoldDown(event);
    this.#boundMouseUpHandler = (event) => this.#handleMouseHoldUp(event);
    this.#boundMouseHoldMoveHandler = (event) =>
      this.#handleMouseHoldMove(event);
    this.#boundMouseHoldClickHandler = (event) =>
      this.#handleMouseHoldClick(event);
    this.#boundCancelMouseHold = () => this.#cancelMouseHold();

    document.addEventListener("mousedown", this.#boundMouseDownHandler, true);
    document.addEventListener("mouseup", this.#boundMouseUpHandler, true);
    document.addEventListener("mousemove", this.#boundMouseHoldMoveHandler, {
      capture: true,
      passive: true,
    });
    document.addEventListener("click", this.#boundMouseHoldClickHandler, true);
    window.addEventListener("blur", this.#boundCancelMouseHold);
    document.addEventListener("visibilitychange", this.#boundCancelMouseHold);
    // 浏览器接管指针（如开始原生拖拽）时取消，避免残留状态触发翻译
    document.addEventListener(
      "pointercancel",
      this.#boundCancelMouseHold,
      true
    );
    // 按住期间弹出右键菜单时取消
    document.addEventListener("contextmenu", this.#boundCancelMouseHold, true);

    this.#removeMouseHoldHandlers = () => {
      document.removeEventListener(
        "mousedown",
        this.#boundMouseDownHandler,
        true
      );
      document.removeEventListener("mouseup", this.#boundMouseUpHandler, true);
      document.removeEventListener(
        "mousemove",
        this.#boundMouseHoldMoveHandler,
        true
      );
      document.removeEventListener(
        "click",
        this.#boundMouseHoldClickHandler,
        true
      );
      window.removeEventListener("blur", this.#boundCancelMouseHold);
      document.removeEventListener(
        "visibilitychange",
        this.#boundCancelMouseHold
      );
      document.removeEventListener(
        "pointercancel",
        this.#boundCancelMouseHold,
        true
      );
      document.removeEventListener(
        "contextmenu",
        this.#boundCancelMouseHold,
        true
      );
      this.#removeMouseHoldHandlers = null;
      this.#boundCancelMouseHold = null;
    };
  }

  // 鼠标左键按下：等待设定的延迟后触发翻译/还原
  #handleMouseHoldDown(event) {
    if (event.button !== 0) return;
    const target = event.target;
    if (
      target?.closest?.(
        "input, textarea, select, [contenteditable='true'], [contenteditable='']"
      )
    ) {
      return;
    }

    this.#cancelMouseHold();
    this.#mouseHoldActive = true;
    this.#mouseHoldTriggered = false;
    this.#mouseHoldSuppressClick = false;
    this.#mouseHoldPreventClickEnabled = Boolean(
      this.#setting.mouseHoverSetting?.mouseHoverPreventClick
    );
    this.#mouseHoldInteractive = Boolean(
      target?.closest?.("button, a, [role='button'], [role='link'], summary")
    );
    this.#mouseHoldStartX = event.clientX;
    this.#mouseHoldStartY = event.clientY;
    this.#mouseHoldDownTarget = target;

    this.#mouseHoldTimer = setTimeout(() => {
      this.#mouseHoldTimer = null;
      if (!this.#mouseHoldActive) return;
      // 按住过程中如果已经产生了文字选区（正在拖选），不触发翻译
      const selectionText = window.getSelection?.()?.toString()?.trim();
      if (selectionText) return;
      this.#mouseHoldTriggered = true;
      // 先为本次按住生成候选代次，只有目标解析和规则校验实际接受后
      // 才推进全局代次，避免“按在无效目标上”误伤其他正在检测的任务。
      const generation = this.#holdGeneration + 1;
      const accepted = this.#handleMouseHoldToggle(generation);
      if (accepted) {
        this.#holdGeneration = generation;
      }
      // 只有实际接受（翻译或还原）了目标时才启用点击抑制：
      // 被规则排除或未命中任何目标的按住不应吞掉后续的导航/按钮点击
      if (
        accepted &&
        this.#mouseHoldPreventClickEnabled &&
        this.#mouseHoldInteractive
      ) {
        this.#mouseHoldSuppressClick = true;
      }
    }, this.#getMouseHoldDelay());
  }

  // 鼠标左键松开：取消本次按住状态
  #handleMouseHoldUp(event) {
    if (event.button !== 0) return;
    this.#cancelMouseHold();
  }

  // 按住期间鼠标明显移动（拖选/拖动）时取消触发
  #handleMouseHoldMove(event) {
    if (!this.#mouseHoldActive || this.#mouseHoldTriggered) return;
    const moved =
      Math.abs(event.clientX - this.#mouseHoldStartX) > 6 ||
      Math.abs(event.clientY - this.#mouseHoldStartY) > 6;
    if (moved) this.#cancelMouseHold();
  }

  // 按住链接/按钮翻译成功后，松开时的点击不再触发跳转或按钮点击
  #handleMouseHoldClick(event) {
    if (!this.#mouseHoldSuppressClick) return;
    this.#mouseHoldSuppressClick = false;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
  }

  // 取消按住左键触发的等待状态
  #cancelMouseHold() {
    this.#mouseHoldActive = false;
    this.#mouseHoldTriggered = false;
    this.#mouseHoldPreventClickEnabled = false;
    this.#mouseHoldInteractive = false;
    this.#mouseHoldDownTarget = null;
    if (this.#mouseHoldSuppressClick) {
      // click 事件在 mouseup 之后同步触发，这里仅作为兜底清理，
      // 避免窗口失焦等场景下标志残留导致下一次点击被误拦截。
      setTimeout(() => {
        this.#mouseHoldSuppressClick = false;
      }, 0);
    }
    if (this.#mouseHoldTimer) {
      clearTimeout(this.#mouseHoldTimer);
      this.#mouseHoldTimer = null;
    }
  }

  // 按住左键到点后执行：优先翻译/还原光标所在的整块文字区域
  #handleMouseHoldToggle(generation) {
    if (!this.#isInitialized) {
      this.#init();
    }
    let targetNode = this.#hoveredNode;
    // 触发瞬间重新用鼠标坐标定位，避免滚动/动态渲染后悬停节点过期
    // （Outlook 邮件正文等页面容易出现只命中第一行的问题）。
    // 页面刚加载、尚未收到 mousemove 时，退回 mousedown 时的坐标。
    const pointerX = this.#hoverPointerValid
      ? this.#hoverPointer.x
      : this.#mouseHoldStartX;
    const pointerY = this.#hoverPointerValid
      ? this.#hoverPointer.y
      : this.#mouseHoldStartY;
    try {
      const el = document.elementFromPoint?.(pointerX, pointerY);
      if (el) {
        // Shadow DOM 命中时 elementFromPoint 只返回宿主元素；
        // 若最近一次 mousemove 的实际目标位于该宿主的 Shadow Root 内，改用实际目标
        let hit = el;
        const deep = this.#hoverDeepElement;
        if (deep && el.shadowRoot?.contains?.(deep)) {
          hit = deep;
        }
        // 链接/按钮等可交互文字元素优先作为独立翻译目标，
        // 避免跳转到其外层容器后翻译范围过大。
        const atomic = this.#findAtomicHoldTarget(hit);
        if (atomic) {
          targetNode = atomic;
        } else {
          let resolved = null;
          let node = hit;
          while (node && node !== document.body) {
            if (this.#observedNodes.has(node)) {
              resolved = node;
              break;
            }
            node = node.parentElement;
          }
          // 鼠标下的节点尚未被扫描/登记时，优先采用本次命中元素，
          // 避免 DOM 被动态替换后过期的悬停节点胜出。
          if (
            !resolved &&
            Translator.isElement(hit) &&
            hit !== document.body &&
            hit !== document.documentElement
          ) {
            resolved = hit;
          }
          if (resolved) {
            targetNode = resolved;
          }
        }
      }
    } catch (err) {
      kissLog("mouse hold resolve target", err);
    }
    // 坐标定位失败时退回 mousedown 按下时的目标元素
    if (!targetNode) {
      targetNode = this.#mouseHoldDownTarget;
    }
    if (this.#canShowOriginalInHoverBubble(targetNode)) {
      this.#showOriginalHoverBubble(targetNode);
      return true;
    }
    if (!targetNode) return false;
    // 鼠标悬停在译文容器上时，还原其所属的原始翻译单元
    if (targetNode.classList?.contains(Translator.KISS_CLASS.warpper)) {
      targetNode = targetNode.parentElement || targetNode;
    }

    // 链接、按钮等短文本元素作为独立翻译单元处理；
    // 这些元素通常位于导航/按钮等紧凑布局中，译文始终使用行内显示，
    // 避免块级译文把单行导航撑成两行甚至被容器裁剪。
    // 是否翻译仍遵循规则设置（不翻译节点选择器、根节点选择器、目标元素选择器等）。
    const atomicTarget = this.#findAtomicHoldTarget(targetNode);
    if (atomicTarget) {
      if (this.#isHoldTargetAllowed(atomicTarget)) {
        this.#toggleTargetNode(atomicTarget, true, false, generation);
        return true;
      }
      // 原子目标被规则排除时，回退到悬停时登记的容器/原文单元
      targetNode = this.#hoveredNode;
      if (targetNode?.classList?.contains(Translator.KISS_CLASS.warpper)) {
        targetNode = targetNode.parentElement || targetNode;
      }
    }

    // 规则设置优先：不满足不翻译节点选择器/根节点/目标选择器时直接跳过
    if (!this.#isHoldTargetAllowed(targetNode)) return false;

    // 容器内的文本全部位于块级子节点中时（如链接包裹 h1/span），
    // 直接翻译容器会因块级子节点被分段规则切断而落空，
    // 应下钻到最深层的文本容器（Yahoo 新闻标题等结构）。
    if (!Translator.hasTextNode(targetNode)) {
      const leaf = this.#findDeepestTextLeaf(targetNode);
      if (leaf && leaf !== targetNode && this.#isHoldTargetAllowed(leaf)) {
        targetNode = leaf;
      }
    }

    const transMode =
      this.#setting.mouseHoverSetting?.mouseHoverTransMode ||
      OPT_MOUSE_HOVER_TRANS_AREA;
    if (transMode === OPT_MOUSE_HOVER_TRANS_PARAGRAPH) {
      // 只翻译当前段：与旧版鼠标悬停翻译行为一致
      this.#toggleTargetNode(
        targetNode,
        true,
        this.#getMouseHoldBlockDisplay(),
        generation
      );
      return true;
    }

    const area = this.#findMouseHoverAreaNode(targetNode, transMode);
    if (!area || area === targetNode) {
      this.#toggleTargetNode(
        targetNode,
        true,
        this.#getMouseHoldBlockDisplay(),
        generation
      );
      return true;
    }
    return this.#toggleHoverBlock(area, generation);
  }

  // 查找可作为独立翻译目标的链接/按钮等可交互文字元素。
  // 按钮、链接、summary 等元素即使不在常规扫描范围内，
  // 也允许通过按住左键单独翻译，便于处理图标旁文字、按钮文案等短文本。
  #findAtomicHoldTarget(node) {
    let current = node;
    while (current && current !== document.body) {
      if (Translator.isElement(current)) {
        try {
          if (
            current.matches?.(
              "button, a, [role='button'], [role='link'], summary"
            ) &&
            (current.textContent || "").trim()
          ) {
            // 链接/按钮内部没有直接文本时，优先定位最深层的文本容器，
            // 让译文与解除截断的样式直接作用在真正的文本元素上
            // （如 <a><span>标题</span></a>，Yahoo 新闻标题即此类结构）。
            if (!Translator.hasTextNode(current)) {
              const leaf = this.#findSingleTextLeaf(current);
              if (leaf) return leaf;
            }
            // 链接/按钮内部只有块级内容时（如链接直接包裹 h2/p 等），
            // 把它当作原子目标会导致内部块被分段规则跳过而翻译失败，
            // 应退回由悬停登记的标题/段落节点处理。
            if (this.#hasBlockNode(current)) {
              break;
            }
            return current;
          }
        } catch (err) {
          // 忽略无效选择器
        }
      }
      current = current.parentElement;
    }
    return null;
  }

  // 查找可交互元素内唯一的非空文本叶子元素（行内文本容器）。
  // 若内部已经存在译文容器，则返回译文宿主，保证再次按住时能正确还原。
  #findSingleTextLeaf(node) {
    if (!Translator.isElement(node)) return null;
    const wrapper = node.querySelector?.(`.${Translator.KISS_CLASS.warpper}`);
    if (wrapper?.parentElement && wrapper.parentElement !== node) {
      return wrapper.parentElement;
    }
    let leaf = null;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let current;
    while ((current = walker.nextNode())) {
      if (!current.nodeValue?.trim()) continue;
      if (leaf) return null; // 存在多个非空文本节点时不下钻
      leaf = current.parentElement;
    }
    if (!leaf || leaf === node) return null;
    if (leaf.matches?.("button, a, [role='button'], [role='link'], summary")) {
      return null;
    }
    return leaf;
  }

  // 查找容器内文本最长的深层文本叶子元素。
  // 用于按住翻译的目标是外层容器、而真实文本在块级子节点内的情况。
  #findDeepestTextLeaf(node) {
    if (!Translator.isElement(node)) return null;
    let best = null;
    let bestLength = 0;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let current;
    while ((current = walker.nextNode())) {
      const text = current.nodeValue?.trim() || "";
      if (!text) continue;
      if (
        current.parentElement?.closest?.(`.${Translator.KISS_CLASS.warpper}`)
      ) {
        continue;
      }
      if (text.length > bestLength) {
        bestLength = text.length;
        best = current.parentElement;
      }
    }
    if (!best || best === node) return null;
    if (best.matches?.("button, a, [role='button'], [role='link'], summary")) {
      return null;
    }
    return best;
  }

  // 目标是否位于规则设置的根节点内（rootsSelector）
  #isWithinRuleRoots(node) {
    if (this.#rootNodes.size === 0) return true;
    let el = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (el) {
      for (const root of this.#rootNodes) {
        if (root === el || root.contains?.(el)) return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  // autoScan=false 时，目标必须匹配规则设置的目标元素选择器（selector）
  #matchesRuleTargetSelector(node) {
    if (this.#rule.autoScan !== "false") return true;
    const selector = this.#rule.selector?.trim();
    if (!selector) return true;
    const el = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!Translator.isElement(el)) return false;
    try {
      return Boolean(el.matches(selector));
    } catch (err) {
      return false;
    }
  }

  // 按住左键翻译的目标是否允许翻译（遵循个人/订阅/全局规则设置）
  #isHoldTargetAllowed(node) {
    if (!node) return false;
    if (this.#safeClosest(node, this.#ignoreSelector)) return false;
    if (!this.#isWithinRuleRoots(node)) return false;
    if (!this.#matchesRuleTargetSelector(node)) return false;
    return true;
  }

  // 查找“翻译整个区域”模式下的区域容器。
  // 使用两层限制：
  // 按住左键区域翻译的目标容器定位：
  // - 翻译整篇文章（area）：优先最近的 article/main/[role=main] 等文章框架；
  // - 翻译最近区域（region）：优先“最近的、包含多个文字块”的容器，
  //   在 Outlook 中即邮件正文容器本身，不会把上方标题栏圈进来；
  // 两种模式下未命中时都退回鼠标上方最外层块级容器。
  #findMouseHoverAreaNode(node, scopeMode = OPT_MOUSE_HOVER_TRANS_AREA) {
    let el = node;
    if (el?.nodeType === Node.TEXT_NODE) {
      el = el.parentElement;
    }
    if (!Translator.isElementOrFragment(el)) return null;
    if (el.classList?.contains(Translator.KISS_CLASS.warpper)) return el;

    let current = el;
    let topmostBlock = el;
    let strong = null;
    let multi = null;
    while (current && current !== document.body) {
      const parent = current.parentElement;
      if (
        !parent ||
        parent === document.body ||
        parent === document.documentElement ||
        this.#safeClosest(parent, this.#ignoreSelector) ||
        !this.#isWithinRuleRoots(parent)
      ) {
        break;
      }
      if (!this.#isBlockNode(parent)) break;
      if (!strong && this.#isHoverAreaContainer(parent)) {
        strong = parent;
      }
      if (!multi && this.#countTextBlockChildren(parent) >= 2) {
        multi = parent;
      }
      topmostBlock = parent;
      current = parent;
    }
    if (scopeMode === OPT_MOUSE_HOVER_TRANS_REGION) {
      // 最近区域优先
      return multi || strong || topmostBlock;
    }
    // 整篇文章优先
    return strong || multi || topmostBlock;
  }

  // 判断节点是否为语义化的内容容器（整篇文章/主区域）
  #isHoverAreaContainer(node) {
    if (!Translator.isElement(node)) return false;
    try {
      return Boolean(
        node.matches?.("article, main, [role='main'], [role='article']")
      );
    } catch (err) {
      return false;
    }
  }

  // 统计容器内可直接翻译的文字块数量（含容器自身的直接文本）
  #countTextBlockChildren(node) {
    let count = Translator.hasTextNode(node) ? 1 : 0;
    for (const child of node.children || []) {
      if (!Translator.isElement(child)) continue;
      if (!this.#isBlockNode(child)) continue;
      if (this.#safeClosest(child, this.#ignoreSelector)) continue;
      if (child.textContent?.trim()) count += 1;
    }
    return count;
  }

  // 整块翻译/还原区域内的所有翻译单元。
  // 返回是否实际接受（翻译或还原）了目标，供点击抑制判断使用。
  // generation 为按住操作代次，透传给各单元用于废弃过期任务。
  #toggleHoverBlock(container, generation) {
    if (!this.#isInitialized) {
      this.#init();
    }
    // 区域容器必须在规则设置的根节点内，避免越界翻译
    if (!this.#isWithinRuleRoots(container)) {
      return false;
    }
    let units = this.#holdUnitsCache.get(container);
    if (!units) {
      this.#scanNode(container);
      units = this.#collectHoverBlockUnits(container);
      // 空结果不缓存：区域可能尚未扫描完成，下次按住再尝试
      if (units.length > 0) {
        this.#holdUnitsCache.set(container, units);
      }
    }
    // 缓存与新鲜收集的单元统一执行完整规则校验（ignore/roots/selector）：
    // updateRule 收紧范围规则后，旧的已观察单元不会被继续翻译
    units = units.filter((unit) => this.#isHoldTargetAllowed(unit));
    if (units.length === 0) {
      this.#toggleTargetNode(
        this.#hoveredNode,
        true,
        this.#getMouseHoldBlockDisplay(),
        generation
      );
      return true;
    }

    const allProcessed = units.every((unit) => this.#processedNodes.has(unit));
    if (allProcessed) {
      this.#restoreHoverBlock(container);
      return true;
    }

    units.forEach((unit) => {
      if (!this.#processedNodes.has(unit)) {
        this.#processNode(unit, {
          blockDisplay: this.#getMouseHoldBlockDisplay(),
          limitConcurrency: true,
          generation,
        });
      }
    });
    return true;
  }

  // 并发限流：区域模式按住触发可能一次翻译几十个单元，
  // 限制同时在途的 API 请求数，避免瞬间打满服务端限流配额。
  #acquireHoldRequestSlot() {
    if (this.#holdRequestConcurrency < this.#holdRequestLimit) {
      this.#holdRequestConcurrency += 1;
      // 快速路径直接返回 undefined，调用方同步继续，不引入额外微任务
      return undefined;
    }
    return new Promise((resolve) => {
      this.#holdRequestWaiters.push(resolve);
    });
  }

  #releaseHoldRequestSlot() {
    const next = this.#holdRequestWaiters.shift();
    if (next) {
      next(); // 名额直接转给下一个等待者，在途总数保持不变
    } else {
      this.#holdRequestConcurrency -= 1;
    }
  }

  // 收集区域内最外层（互不包含）的已观察翻译单元
  #collectHoverBlockUnits(container) {
    const units = [];
    const maxLength = TRANS_MAX_LENGTH;
    const visit = (node, isRoot) => {
      if (!Translator.isElementOrFragment(node)) return;
      // 根节点需检查整条祖先链；递归进入的子节点其祖先已在上一层验证过，
      // 只需 matches 检查自身，避免每个节点都重复遍历祖先链。
      const isIgnored = isRoot
        ? Boolean(this.#safeClosest(node, this.#ignoreSelector))
        : this.#safeMatches(node, this.#ignoreSelector);
      if (isIgnored) return;
      if (this.#observedNodes.has(node)) {
        // 超大容器不适合作为单一翻译单元（会超过接口长度限制），继续下钻到子单元
        const isOversized = (node.textContent || "").trim().length > maxLength;
        if (!isOversized) {
          units.push(node);
        }
      }
      // 即使节点自身被观察也继续下钻：混合容器（自身含直接文本 + 块级子节点）
      // 需要同时翻译其直接文本与子单元，避免只翻译第一行/跳过块级子节点。
      for (const child of node.children || []) {
        visit(child, false);
      }
    };
    visit(container, true);
    return units;
  }

  // 还原整块区域：移除区域内所有译文并清除相关处理状态
  #restoreHoverBlock(container) {
    this.#cleanupAllTranslations(container);
    const clearState = (node) => {
      if (!Translator.isElementOrFragment(node)) return;
      if (this.#observedNodes.has(node) || node === container) {
        this.#processedNodes.delete(node);
      }
      for (const child of node.children || []) {
        clearState(child);
      }
    };
    clearState(container);
  }

  // 切换节点翻译状态
  // forceInline 为 true 时（如按住鼠标左键触发），忽略气泡展示模式，
  // 始终使用双语行内翻译并保留译文，方便下一次按住还原。
  // generation 为按住操作代次：语言检测期间还原/重触发后，过期任务据此废弃。
  #toggleTargetNode(
    targetNode,
    forceInline = false,
    blockDisplay = false,
    generation
  ) {
    if (!forceInline && this.#isMouseHoverBubbleMode()) {
      this.#translateHoverBubbleNode(targetNode);
      return;
    }

    if (this.#processedNodes.has(targetNode)) {
      const hasPendingTranslation =
        this.#translationUpdates.some(
          ({ hostNode }) => hostNode === targetNode
        ) ||
        Array.from(this.#findTranslationWrappers(targetNode)).some(
          (wrapper) => !this.#translationNodes.has(wrapper)
        );
      if (hasPendingTranslation) {
        // 按住路径需要“再次按住还原”：移除仍处于 loading 的 wrapper，
        // 后续请求会通过 wrapper.isConnected 防护丢弃过期结果。
        if (!forceInline) return;
        this.#cleanupDirectTranslations(targetNode);
        return;
      }
      this.#cleanupDirectTranslations(targetNode);
    } else {
      this.#processNode(targetNode, { blockDisplay, generation });
    }
  }

  // 判断当前鼠标悬停翻译是否处于气泡展示模式
  #isMouseHoverBubbleMode() {
    return (
      this.#setting.mouseHoverSetting?.displayMode ===
      OPT_MOUSE_HOVER_DISPLAY_BUBBLE
    );
  }

  // 仅译文开启悬停回看原文或悬停气泡模式时，统一使用无布局抖动的原文悬浮气泡。
  #shouldUseOriginalHoverBubble() {
    if (this.#rule.transOnly !== "true") return false;
    return (
      this.#rule.transOnlyRevert === "true" ||
      (this.#mouseHoverEnabled && this.#isMouseHoverBubbleMode())
    );
  }

  // 确认译文容器仍保存着本次翻译对应的隐藏原文节点。
  #canShowOriginalInHoverBubble(wrapper) {
    if (
      !this.#shouldUseOriginalHoverBubble() ||
      !wrapper?.classList?.contains(Translator.KISS_CLASS.warpper)
    ) {
      return false;
    }

    const data = this.#translationNodes.get(wrapper);
    return Boolean(data?.isHide && data.nodes?.length);
  }

  // 原文节点已被移入 wrapper 内的 template 备份，读取 textContent 不会改变页面布局。
  #getOriginalText(wrapper) {
    const { nodes = [] } = this.#translationNodes.get(wrapper) || {};
    return nodes
      .map((node) => node.textContent || "")
      .join("")
      .trim();
  }

  // 取消直接悬停模式下尚未到期的原文气泡任务。
  #clearHoverOriginalTimer() {
    if (this.#hoverOriginalTimer) {
      clearTimeout(this.#hoverOriginalTimer);
      this.#hoverOriginalTimer = null;
    }
    this.#hoverOriginalTimerTarget = null;
  }

  // 快捷键为空时，使用“悬浮显示原文延迟”的时长后再展示气泡。
  #scheduleOriginalHoverBubble(wrapper) {
    if (
      this.#hoverBubbleTarget === wrapper &&
      this.#hoverBubbleNode?.isConnected
    ) {
      return;
    }
    if (this.#hoverOriginalTimerTarget === wrapper) return;

    this.#hideHoverBubble();
    const parsedDelay = parseFloat(this.#rule.transOnlyRevertDelay);
    const delay = Number.isFinite(parsedDelay) ? Math.max(0, parsedDelay) : 0.5;
    this.#hoverOriginalTimerTarget = wrapper;
    this.#hoverOriginalTimer = setTimeout(() => {
      this.#hoverOriginalTimer = null;
      this.#hoverOriginalTimerTarget = null;
      if (
        // 定时器到期时再次校验，避免鼠标移动或规则切换后显示过期内容。
        this.#hoveredNode === wrapper &&
        this.#canShowOriginalInHoverBubble(wrapper)
      ) {
        this.#showOriginalHoverBubble(wrapper);
      }
    }, delay * 1000);
  }

  // 直接复用气泡容器显示缓存原文，不发起反向翻译请求。
  #showOriginalHoverBubble(wrapper) {
    this.#clearHoverOriginalTimer();
    const text = this.#getOriginalText(wrapper);
    if (!text) {
      this.#hideHoverBubble();
      return;
    }

    this.#hideHoverBubble();
    this.#hoverBubbleTarget = wrapper;
    this.#showHoverBubble(text);
  }

  // 获取元素的 shadowRoot（支持 closed 模式）
  #getShadowRoot(element) {
    if (
      typeof globalThis !== "undefined" &&
      globalThis.chrome?.dom?.openOrClosedShadowRoot &&
      element instanceof HTMLElement
    ) {
      return globalThis.chrome.dom.openOrClosedShadowRoot(element);
    }
    // 标准 API（只能获取 open 模式）
    return element.shadowRoot;
  }

  #isKissIgnoredNode(node) {
    return (
      node?.nodeType === Node.ELEMENT_NODE &&
      (node.matches?.(Translator.KISS_IGNORE_SELECTOR) ||
        node.closest?.(Translator.KISS_IGNORE_SELECTOR))
    );
  }

  // 找页面所有 ShadowRoot
  #findAllShadowRoots(root = document.body, results = new Set()) {
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
        acceptNode: (node) =>
          this.#isKissIgnoredNode(node)
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      });
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const shadowRoot = this.#getShadowRoot(node);
        if (shadowRoot) {
          results.add(shadowRoot);
          this.#findAllShadowRoots(shadowRoot, results);
        }
      }
    } catch (err) {
      kissLog("无法访问某个 shadowRoot", err);
    }
    return results;
  }

  // 向上查找发生变化的块级元素
  #findChangeContainer(startNode) {
    if (
      !Translator.isElementOrFragment(startNode) ||
      this.#safeClosest(startNode, this.#ignoreSelector)
    ) {
      return null;
    }

    let current = startNode;
    while (current && current !== document.body) {
      if (current.classList?.contains(Translator.KISS_CLASS.original)) {
        current = current.parentElement;
        continue;
      }
      if (this.#isBlockNode(current) || this.#observedNodes.has(current)) {
        // 确保找到的容器在我们监控的根节点内
        for (const root of this.#rootNodes) {
          if (root.contains(current)) {
            return current;
          }
        }
      }
      current = current.parentElement;
    }

    return null;
  }

  // “脏容器”队列
  #queueForRescan(target) {
    this.#rescanQueue.add(target);
    if (!this.#isQueueProcessing) {
      this.#isQueueProcessing = true;
      // 开关翻译不取消 DOM 扫描；仅重建扫描状态时废弃旧队列。
      const queue = this.#rescanQueue;
      scheduleIdle(() => {
        if (queue !== this.#rescanQueue || this.#editorPaused) {
          if (queue === this.#rescanQueue) {
            this.#isQueueProcessing = false;
          }
          return;
        }
        try {
          this.#pruneDisconnectedNodes();
          queue.forEach((t) => this.#rescanContainer(t));
        } finally {
          queue.clear();
          this.#isQueueProcessing = false;
        }
      }, 100);
    }
  }

  // 处理“脏容器”
  #rescanContainer(changedNode) {
    // DOM 发生变化，按住翻译的区域单元缓存不再可靠，全部失效
    this.#holdUnitsCache = new WeakMap();

    const container = this.#findChangeContainer(changedNode);
    if (!container) return;

    this.#processedNodes.delete(container); // 删除处理状态，允许重新翻译
    this.#cleanupAllTranslations(container);
    this.#scanNode(container);
  }

  // 重新观察
  #reIO(node) {
    this.#io.unobserve(node);
    this.#io.observe(node);
  }

  // 重新观察可视范围内全部节点
  #reIOViewNodes() {
    this.#viewNodes.forEach((n) => this.#reIO(n));
  }

  // 监控shadowroot
  #startObserveShadowRoot(shadowRoot) {
    try {
      if (
        shadowRoot.host.matches(`#${APP_CONSTS.fabID}, #${APP_CONSTS.boxID}`)
      ) {
        return;
      }
      this.#startObserveRoot(shadowRoot);
      this.#injectSheet(shadowRoot);
    } catch (err) {
      kissLog("startObserveShadowRoot", err);
    }
  }

  // 监控根节点
  #startObserveRoot(root) {
    if (this.#rootNodes.has(root)) return;
    this.#rootNodes.add(root);
    this.#mo.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      characterDataOldValue: true,
    });
    this.#scanNode(root);
  }

  // 开始/重新监控节点
  #startObserveNode(node) {
    // todo: DocumentFragment 无法被 this.#io.observe
    if (!Translator.isElement(node)) return;
    if (this.#tryAdoptExistingTranslationHost(node)) {
      if (!this.#observedNodes.has(node)) {
        this.#observedNodes.add(node);
        this.#io.observe(node);
      }
      return;
    }

    if (!this.#observedNodes.has(node) && this.#enabled && this.#transAllnow) {
      this.#observedNodes.add(node);
      this.#processNode(node);
      return;
    }

    // 未监控
    if (!this.#observedNodes.has(node)) {
      this.#observedNodes.add(node);
      this.#io.observe(node);
      return;
    }

    // 已监控，但未处理状态，且在可视范围
    if (!this.#processedNodes.has(node) && this.#viewNodes.has(node)) {
      this.#reIO(node);
    }
  }

  #targetOptions(rule = this.#rule) {
    return {
      ...rule,
      ignoreSelector: this.#getIgnoreSelector(rule),
      isBlock: (node) => {
        try {
          if (rule.blockSelector && node.matches?.(rule.blockSelector))
            return true;
        } catch {
          /* Invalid legacy block selectors fall back to tag/display. */
        }
        return Translator.isBlockNode(node);
      },
      hasText: Translator.hasTextNode,
      wrapperClass: Translator.KISS_CLASS.warpper,
    };
  }

  #scanNode(rootNode) {
    if (this.#editorPaused) return;
    visitTranslationTargets(rootNode, this.#targetOptions(), (node) =>
      this.#startObserveNode(node)
    );
  }

  // Read-only structural candidates, before language and request filtering.
  previewRule(rule = this.#rule) {
    const options = this.#targetOptions(rule);
    const targets = new Set();
    const roots = Array.from(
      this.#safeQuerySelectorAll(document, rule.rootsSelector || "body")
    );
    roots.forEach((root) =>
      visitTranslationTargets(root, options, (node) => {
        if (node.nodeType === 1 && /\S/.test(node.textContent || ""))
          targets.add(node);
      })
    );
    return {
      targets: Array.from(targets),
      roots,
      ignoreSelector: options.ignoreSelector,
    };
  }

  ruleRangeContext(rule = this.#rule) {
    return {
      roots: Array.from(
        this.#safeQuerySelectorAll(document, rule.rootsSelector || "body")
      ),
      ignoreSelector: this.#getIgnoreSelector(rule),
    };
  }

  beginRuleEditing() {
    const state = {
      enabled: this.#enabled,
      mouseHover: this.#mouseHoverEnabled,
    };
    this.setRuleEditingPreview(false);
    return state;
  }

  setRuleEditingPreview(show) {
    if (show) {
      this.#editorPaused = false;
      this.enable();
    } else {
      this.stop({ preserveInjector: true });
      this.#runId++;
      this.#editorPaused = true;
    }
  }

  endRuleEditing(state, restore = true) {
    this.stop({ preserveInjector: restore });
    this.#editorPaused = false;
    this.#rule.transOpen = state.enabled ? "true" : "false";
    this.#setting.mouseHoverSetting.useMouseHover = state.mouseHover;
    if (!restore) return;
    if (state.mouseHover) this.#enableMouseHover();
    this.#syncTransOnlyRevert();
    this.#run();
  }

  // 处理一个待翻译的节点
  async #processNode(node, options = {}) {
    if (
      this.#processedNodes.has(node) ||
      !Translator.isElementOrFragment(node)
    ) {
      return;
    }

    const appliedRule = { ...this.#rule };
    this.#processedNodes.set(node, appliedRule);
    // 按住操作代次与 runId：语言检测等异步环节完成后据此判断任务是否已过期
    const generation = options.generation;
    const runId = this.#runId;

    // 提前检测文本
    if (this.#isInvalidText(node.textContent)) {
      return;
    }

    // 提前进行语言检测
    let deLang = "";
    const {
      fromLang = "auto",
      toLang,
      splitParagraph = OPT_SPLIT_PARAGRAPH_DISABLE,
      splitLength = 100,
    } = this.#rule;
    const {
      langDetector,
      skipLangs = [],
      translateVariants = true,
    } = this.#setting;
    if (fromLang === "auto") {
      // revert 529
      deLang = await tryDetectLang(node.textContent, langDetector);
      // 语言检测期间可能发生了还原、重新触发或停止/重扫：
      // 任务已失效，不再创建译文容器或发起翻译请求。
      // 只撤销本任务的标记，不能清除重扫后新任务的状态。
      if (
        runId !== this.#runId ||
        this.#editorPaused ||
        (generation !== undefined && generation !== this.#holdGeneration)
      ) {
        if (this.#processedNodes.get(node) === appliedRule) {
          this.#processedNodes.delete(node);
          // 重新开启时，视口同步可能已被旧标记跳过；此时补发当前任务。
          // 按住操作不能自动重试，关闭或离开视口的节点等待下次触发。
          if (
            generation === undefined &&
            this.#enabled &&
            !this.#editorPaused &&
            node.isConnected &&
            this.#viewNodes.has(node)
          ) {
            return this.#processNode(node);
          }
        }
        return;
      }
      if (
        deLang &&
        (isSameTranslationLanguage(deLang, toLang, translateVariants) ||
          skipLangs.includes(deLang))
      ) {
        // 保留处理状态，不做删除
        // this.#processedNodes.delete(node);
        return;
      }
    }

    // 切分长段落
    if (splitParagraph !== OPT_SPLIT_PARAGRAPH_DISABLE) {
      this.#splitTextNodesBySentence(node, splitParagraph, splitLength);
    }

    let nodeGroup = [];
    [...node.childNodes].forEach((child) => {
      const shouldBreak = this.#shouldBreak(child);
      const shouldGroup =
        child.nodeType === Node.ELEMENT_NODE ||
        child.nodeType === Node.TEXT_NODE;
      if (!shouldBreak && shouldGroup) {
        nodeGroup.push(child);
      } else if (shouldBreak && nodeGroup.length) {
        this.#translateNodeGroup(nodeGroup, node, deLang, options);
        nodeGroup = [];
      }
    });

    if (nodeGroup.length) {
      this.#translateNodeGroup(nodeGroup, node, deLang, options);
    }
  }

  // 切分文本段落
  #splitTextNodesBySentence(parentNode, splitParagraph, splitLength) {
    const sentenceEndRegexForSplit = /[。！？]+|[.?!]+(?=\s+|$)/g;

    [...parentNode.childNodes].forEach((node) => {
      if (node.nodeType !== Node.TEXT_NODE || node.textContent.trim() === "") {
        return;
      }

      const text = node.textContent;
      const parts = [];
      let lastIndex = 0;
      let match;

      while ((match = sentenceEndRegexForSplit.exec(text)) !== null) {
        let realEndIndex = match.index + match[0].length;
        while (realEndIndex < text.length && /\s/.test(text[realEndIndex])) {
          realEndIndex++;
        }
        parts.push(text.substring(lastIndex, realEndIndex));
        lastIndex = realEndIndex;
        sentenceEndRegexForSplit.lastIndex = realEndIndex;
      }
      if (lastIndex < text.length) {
        parts.push(text.substring(lastIndex));
      }

      const validParts = parts.filter((part) => part.trim().length > 0);
      if (validParts.length <= 1) {
        return;
      }

      const newNodes = validParts.map((part) => {
        const newNode = document.createTextNode(part);
        this.#skipMoNodes.add(newNode);
        return newNode;
      });

      node.replaceWith(...newNodes);
    });

    const sentenceEndRegexForTest = /(?:[。！？?!]+|(?<!\d)\.)\s*$/;
    let textLength = 0;

    [...parentNode.childNodes].forEach((node) => {
      textLength += node.textContent.length;

      const isSentenceEnd = sentenceEndRegexForTest.test(node.textContent);
      if (
        !isSentenceEnd ||
        node.nextSibling?.nodeName?.toUpperCase() === "BR"
      ) {
        return;
      }

      if (
        splitParagraph === OPT_SPLIT_PARAGRAPH_PUNCTUATION ||
        (splitParagraph === OPT_SPLIT_PARAGRAPH_TEXTLENGTH &&
          textLength >= splitLength)
      ) {
        textLength = 0;

        const br = document.createElement("br");
        br.className = Translator.KISS_CLASS.br;
        this.#skipMoNodes.add(br);

        node.after(br);
      }
    });
  }

  // 移除br
  #removeBrTags(parentNode) {
    if (!parentNode) return;

    parentNode
      .querySelectorAll(`.${Translator.KISS_CLASS.br}`)
      .forEach((br) => br.remove());

    parentNode.normalize();
  }

  // 判断是否需要换行
  #shouldBreak(node) {
    if (!Translator.isElementOrFragment(node)) return false;

    let matchesKeepSelector = false;
    try {
      matchesKeepSelector = node.matches(this.#rule.keepSelector);
    } catch (err) {
      kissLog(
        "keepSelector match error in shouldBreak",
        this.#rule.keepSelector,
        err
      );
    }
    if (matchesKeepSelector) return false;

    if (
      Translator.TAGS.BREAK_LINE.has(node.nodeName?.toUpperCase()) ||
      this.#safeMatches(node, this.#ignoreSelector) ||
      node.nodeName?.toLowerCase() === this.#translationTagName
    ) {
      return true;
    }

    if (this.#rule.autoScan === "true" && this.#isBlockNode(node)) {
      return true;
    }

    if (this.#rule.autoScan === "false" && this.#rule.selector?.trim()) {
      try {
        if (
          node.matches(this.#rule.selector) ||
          node.querySelector(this.#rule.selector)
        ) {
          return true;
        }
      } catch {
        return false;
      }
    }

    return false;
  }

  // 过滤文本
  #isInvalidText(text) {
    if (typeof text !== "string") {
      return true;
    }

    const trimmedText = text.trim();

    if (!trimmedText) {
      return true;
    }

    // 文本长度
    if (
      trimmedText.length < TRANS_MIN_LENGTH ||
      trimmedText.length > TRANS_MAX_LENGTH
    ) {
      return true;
    }

    // 只是一个数字
    if (!isNaN(parseFloat(trimmedText)) && isFinite(trimmedText)) {
      return true;
    }

    // 正则匹配
    if (this.#combinedSkipsRegex.test(trimmedText)) {
      return true;
    }

    return false;
  }

  // 将不同来源的异常统一转成可展示、可复制的纯文本错误信息
  #formatTranslateError(error) {
    if (error instanceof Error) {
      const tag = error.name ? `[${error.name}]` : "[UnknownError]";
      const msg = error.message ? ` ${error.message}` : "";
      return `${tag}${msg}\n${error.stack || ""}`;
    }

    if (typeof error === "string") {
      return error;
    }

    try {
      const jsonText = JSON.stringify(error);
      return jsonText || String(error);
    } catch (_) {
      return String(error);
    }
  }

  // 将文本写入剪贴板；当 Clipboard API 不可用时，回退到临时文本框复制
  async #copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.cssText =
      "position: fixed; left: -9999px; top: 0; opacity: 0;";

    document.body.appendChild(textarea);
    try {
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
    } finally {
      textarea.remove();
    }
  }

  #cleanupAllErrorPanels() {
    const cleanups = Array.from(this.#activeErrorPanelCleanups);
    this.#activeErrorPanelCleanups.clear();
    cleanups.forEach((cleanup) => {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors on detached nodes.
      }
    });
    this.#clearPageErrorBanner();
  }

  #clearPageErrorBanner() {
    this.#pageErrorStats.clear();
    this.#pageErrorBannerDismissedKeys.clear();
    if (this.#pageErrorBannerHost) {
      this.#pageErrorBannerHost.remove();
      this.#pageErrorBannerHost = null;
    }
  }

  #recordPageError(failureKey, message, retryFn) {
    if (!failureKey) return false;
    const entry = this.#pageErrorStats.get(failureKey) || {
      count: 0,
      message,
      retries: [],
    };
    entry.count += 1;
    entry.message = message;
    entry.retries.push(retryFn);
    this.#pageErrorStats.set(failureKey, entry);

    if (
      entry.count >= 2 &&
      !this.#pageErrorBannerDismissedKeys.has(failureKey)
    ) {
      this.#renderPageErrorBanner(failureKey, entry);
      return true;
    }
    return false;
  }

  #renderPageErrorBanner(failureKey, entry) {
    const i18n = newI18n(this.#setting.uiLang || "zh");
    const isDark = this.#isDarkMode();
    const colors = isDark
      ? {
          bg: "#171B22",
          border: "#531B18",
          fg: "#EDF1F7",
          muted: "#9AA6B8",
          err: "#F8A39D",
          pri: "#72BEF8",
          hover: "rgba(237, 241, 247, 0.08)",
          shadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
        }
      : {
          bg: "#FFFFFF",
          border: "#FECDCA",
          fg: "#14181F",
          muted: "#525B69",
          err: "#B42318",
          pri: "#0F5C9E",
          hover: "rgba(20, 24, 31, 0.06)",
          shadow: "0 10px 28px rgba(20, 24, 31, 0.14)",
        };

    const serviceName =
      this.#apiSetting?.apiName || this.#apiSetting?.apiSlug || "";
    const summaryText = i18n("page_error_summary")
      .replace("{service}", serviceName)
      .replace("{reason}", entry.message)
      .replace("{count}", String(entry.count));

    if (!this.#pageErrorBannerHost?.isConnected) {
      const host = document.createElement("div");
      host.className = "notranslate";
      host.setAttribute("translate", "no");
      Object.assign(host.style, {
        all: "initial",
        position: "fixed",
        right: "16px",
        bottom: "16px",
        zIndex: "2147483646",
        pointerEvents: "none",
      });
      host.attachShadow({ mode: "open" });
      (document.documentElement || document.body).appendChild(host);
      this.#pageErrorBannerHost = host;
    }

    const shadow = this.#pageErrorBannerHost.shadowRoot;
    const style = document.createElement("style");
    style.textContent = `
      .bar {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        max-width: min(440px, calc(100vw - 32px));
        padding: 10px 12px;
        border-radius: 12px;
        border: 1px solid ${colors.border};
        background: ${colors.bg};
        color: ${colors.fg};
        box-shadow: ${colors.shadow};
        font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
        pointer-events: auto;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: ${colors.err};
        flex: none;
      }
      .msg {
        flex: 1 1 160px;
        min-width: 0;
        word-break: break-word;
      }
      .actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      button {
        border: 1px solid transparent;
        border-radius: 7px;
        padding: 4px 8px;
        font: 500 12px/1.3 inherit;
        background: transparent;
        color: ${colors.pri};
        cursor: pointer;
      }
      button:hover {
        background: ${colors.hover};
      }
      button.close {
        color: ${colors.muted};
        padding: 2px 6px;
        font-size: 15px;
      }
    `;

    const bar = document.createElement("div");
    bar.className = "bar";
    bar.setAttribute("role", "status");

    const dot = document.createElement("span");
    dot.className = "dot";
    dot.setAttribute("aria-hidden", "true");

    const msg = document.createElement("span");
    msg.className = "msg";
    msg.textContent = summaryText;

    const actions = document.createElement("span");
    actions.className = "actions";

    const settingsBtn = document.createElement("button");
    settingsBtn.type = "button";
    settingsBtn.textContent = i18n("open_setting", "Settings");
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openOptionsApisPage();
    });

    const retryAllBtn = document.createElement("button");
    retryAllBtn.type = "button";
    retryAllBtn.textContent = i18n("retry_all", "Retry all");
    retryAllBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const tasks = entry.retries.slice();
      this.#pageErrorStats.delete(failureKey);
      if (this.#pageErrorBannerHost) {
        this.#pageErrorBannerHost.remove();
        this.#pageErrorBannerHost = null;
      }
      tasks.forEach((fn) => fn());
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "close";
    closeBtn.setAttribute("aria-label", i18n("close_label", "Close"));
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.#pageErrorBannerDismissedKeys.add(failureKey);
      if (this.#pageErrorBannerHost) {
        this.#pageErrorBannerHost.remove();
        this.#pageErrorBannerHost = null;
      }
    });

    actions.append(settingsBtn, retryAllBtn, closeBtn);
    bar.append(dot, msg, actions);
    shadow.replaceChildren(style, bar);
  }

  #isDarkMode() {
    return (
      this.#setting.darkMode === "dark" ||
      (this.#setting.darkMode === "auto" &&
        window.matchMedia?.("(prefers-color-scheme: dark)")?.matches)
    );
  }

  // 创建极简重试微标 + Shadow DOM 隔离的错误详情浮层（消除段内红字刷屏与重复按钮）。
  #createRetryErrorNode(errorText, onRetry, wrapper = null) {
    const i18n = newI18n(this.#setting.uiLang || "zh");
    const copyText = i18n("copy", "Copy");
    const copiedText = i18n("copied_status", "Copied");
    const isDarkMode = this.#isDarkMode();
    const colors = isDarkMode
      ? {
          bg: "#171B22",
          fg: "#EDF1F7",
          border: "#2A313E",
          err: "#F8A39D",
          pri: "#72BEF8",
          priBg: "rgba(114, 190, 248, 0.14)",
          priHover: "rgba(114, 190, 248, 0.24)",
          shadow: "0 10px 28px rgba(0, 0, 0, 0.48)",
        }
      : {
          bg: "#FFFFFF",
          fg: "#14181F",
          border: "#DCE2EA",
          err: "#B42318",
          pri: "#0F5C9E",
          priBg: "rgba(15, 92, 158, 0.08)",
          priHover: "rgba(15, 92, 158, 0.15)",
          shadow: "0 10px 28px rgba(20, 24, 31, 0.14)",
        };

    const container = document.createElement("span");
    container.style.cssText =
      "position: relative; display: inline-flex; align-items: center; vertical-align: baseline; margin-inline-start: 4px;";

    const retryIcon = createRetrySVG();
    retryIcon.classList.add(Translator.KISS_CLASS.retry);
    retryIcon.setAttribute("role", "button");
    retryIcon.setAttribute("tabindex", "0");
    retryIcon.setAttribute("aria-label", errorText);
    retryIcon.style.color = colors.err;

    const panelHost = document.createElement("div");
    panelHost.className = "notranslate";
    panelHost.setAttribute("translate", "no");
    Object.assign(panelHost.style, {
      all: "initial",
      position: "fixed",
      left: "0",
      top: "0",
      zIndex: "2147483647",
      display: "none",
      visibility: "hidden",
    });
    const shadow = panelHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      .card {
        box-sizing: border-box;
        width: max-content;
        max-width: min(360px, calc(100vw - 16px));
        max-height: 220px;
        overflow: auto;
        padding: 10px 12px;
        border: 1px solid ${colors.border};
        border-radius: 12px;
        background: ${colors.bg};
        color: ${colors.fg};
        box-shadow: ${colors.shadow};
        font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        user-select: text;
      }
      .err {
        color: ${colors.err};
        margin-bottom: 8px;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      button {
        padding: 4px 9px;
        border: 1px solid color-mix(in srgb, ${colors.pri} 30%, transparent);
        border-radius: 7px;
        background: ${colors.priBg};
        color: ${colors.pri};
        font: 500 12px/1.3 inherit;
        cursor: pointer;
        transition: background-color 140ms ease-out;
      }
      button:hover {
        background: ${colors.priHover};
      }
    `;

    const card = document.createElement("div");
    card.className = "card";
    const msgEl = document.createElement("div");
    msgEl.className = "err";
    msgEl.textContent = errorText;

    const actions = document.createElement("div");
    actions.className = "actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = Translator.KISS_CLASS.openOptions;
    openBtn.textContent = i18n("open_setting", "Settings");
    openBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      openOptionsApisPage();
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.textContent = copyText;
    copyBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      e.preventDefault();
      try {
        await this.#copyText(errorText);
        copyBtn.textContent = copiedText;
        setTimeout(() => {
          copyBtn.textContent = copyText;
        }, 1500);
      } catch (copyErr) {
        kissLog("copy translate error: ", this.#formatTranslateError(copyErr));
      }
    });

    actions.append(openBtn, copyBtn);
    card.append(msgEl, actions);
    shadow.append(style, card);

    let hideTimer = null;
    let isPanelBound = false;

    const clearHideTimer = () => {
      if (!hideTimer) return;
      clearTimeout(hideTimer);
      hideTimer = null;
    };

    const updatePanelPosition = () => {
      if (!container.isConnected) {
        cleanupPanel();
        return;
      }
      const anchorRect = container.getBoundingClientRect();
      const viewportGap = 8;
      const panelGap = 6;
      const panelRect = card.getBoundingClientRect();
      const maxLeft = window.innerWidth - panelRect.width - viewportGap;
      const maxTop = window.innerHeight - panelRect.height - viewportGap;
      let top = anchorRect.bottom + panelGap;
      if (top > maxTop) top = anchorRect.top - panelRect.height - panelGap;
      panelHost.style.left = `${Math.max(viewportGap, Math.min(anchorRect.left, maxLeft))}px`;
      panelHost.style.top = `${Math.max(viewportGap, Math.min(top, maxTop))}px`;
      panelHost.style.visibility = "visible";
    };

    const showPanel = () => {
      if (!container.isConnected) {
        cleanupPanel();
        return;
      }
      clearHideTimer();
      if (!panelHost.isConnected) {
        (document.documentElement || document.body).appendChild(panelHost);
      }
      panelHost.style.display = "block";
      panelHost.style.visibility = "hidden";
      updatePanelPosition();
      if (!isPanelBound) {
        window.addEventListener("scroll", updatePanelPosition, true);
        window.addEventListener("resize", updatePanelPosition);
        isPanelBound = true;
      }
    };

    const hidePanel = () => {
      clearHideTimer();
      if (isPanelBound) {
        window.removeEventListener("scroll", updatePanelPosition, true);
        window.removeEventListener("resize", updatePanelPosition);
        isPanelBound = false;
      }
      panelHost.style.display = "none";
      panelHost.style.visibility = "hidden";
      panelHost.remove();
    };

    const cleanupPanel = () => {
      hidePanel();
      this.#activeErrorPanelCleanups.delete(cleanupPanel);
      if (wrapper && this.#wrapperErrorCleanups.get(wrapper) === cleanupPanel) {
        this.#wrapperErrorCleanups.delete(wrapper);
      }
    };

    if (wrapper) {
      this.#wrapperErrorCleanups.get(wrapper)?.();
      this.#wrapperErrorCleanups.set(wrapper, cleanupPanel);
    }
    this.#activeErrorPanelCleanups.add(cleanupPanel);

    const hidePanelSoon = () => {
      clearHideTimer();
      hideTimer = setTimeout(() => {
        if (
          container.matches(":hover") ||
          panelHost.matches(":hover") ||
          container.contains(document.activeElement)
        ) {
          return;
        }
        hidePanel();
      }, 140);
    };

    container.addEventListener("mouseenter", showPanel);
    container.addEventListener("mouseleave", hidePanelSoon);
    container.addEventListener("focusin", showPanel);
    container.addEventListener("focusout", hidePanelSoon);
    panelHost.addEventListener("mouseenter", showPanel);
    panelHost.addEventListener("mouseleave", hidePanelSoon);

    retryIcon.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      cleanupPanel();
      onRetry();
    });
    retryIcon.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.stopPropagation();
      e.preventDefault();
      cleanupPanel();
      onRetry();
    });

    container.appendChild(retryIcon);
    return container;
  }

  // 翻译内联节点
  // options.blockDisplay 为 true 时（按住鼠标左键触发），译文以独立块的形式
  // 显示在原文下方，并留出上下间距（margin: 8px 0），便于对照阅读。
  async #translateNodeGroup(nodes, hostNode, deLang, options = {}) {
    const apiSetting = this.#apiSetting;
    // A blank key must not insert a translation that looks finished.
    if (isMissingRequiredApiKey(apiSetting)) return;
    const currentRunId = this.#runId;
    const {
      transTag,
      textStyle,
      transOnly,
      termsStyle,
      textExtStyle,
      toLang,
      transOrder = "original-first",
    } = this.#rule;
    const parentNode = hostNode.parentElement;
    const hideOrigin = transOnly === "true";
    // 在 try 外声明，供 catch 分支判断本译文容器是否已被还原移除
    let wrapper = null;

    try {
      const [processedString, placeholderMap] = this.#serializeForTranslation(
        nodes,
        termsStyle
      );
      if (this.#isInvalidText(processedString)) return;
      if (
        deLang &&
        isSameTranslationLanguage(
          deLang,
          toLang,
          this.#setting.translateVariants
        )
      ) {
        return;
      }

      wrapper = document.createElement(this.#translationTagName);
      wrapper.className = `${Translator.KISS_CLASS.warpper} notranslate`;

      const inner = document.createElement(transTag);
      inner.lang = toLang;
      inner.className = `${Translator.KISS_CLASS.inner} ${this.#textClass[textStyle] || ""}`;
      const styleCode = this.#textStyleCode(textStyle);
      // 译文优先继承原文宿主样式，避免静态 RGB 锁死暗色/hover；译文样式自带属性留给对应 class。
      applySourceTypography(wrapper, hostNode);
      applySourceTypography(inner, hostNode, styleCode);
      const ownsBackground = [
        "background",
        "background-color",
        "background-image",
      ].some((property) => styleOwnsProperty(styleCode, property));
      // 先去掉非样式自带的底色，再让规则附加样式覆盖字号/颜色。
      clearPageTranslationChrome(wrapper, { surface: true });
      clearPageTranslationChrome(inner, { surface: !ownsBackground });
      if (textExtStyle?.trim()) {
        // 规则附加样式晚于原文继承样式，并且使用 important，避免被宿主样式盖掉。
        applyInlineCss(inner, textExtStyle);
      }
      inner.appendChild(createLoadingSVG());

      // 将 <br> 或空格作为 wrapper 的子节点，以便 toggleTranslationOnly 统一管理；
      // 同时适配宿主横向 flex / grid 布局，避免破坏列排布。
      const { useNewline, isBlockWrapper } = applyWrapperLayout(
        wrapper,
        hostNode,
        {
          blockDisplay: Boolean(options.blockDisplay),
          preferNewline: processedString.length > TRANS_NEWLINE_LENGTH,
        }
      );
      if (isBlockWrapper) {
        if (hideOrigin && wrapper.dataset.ktPairedBlock === "true") {
          wrapper.style.marginTop = "0";
          wrapper.style.marginBottom = "0";
        }
        wrapper.appendChild(inner);
      } else if (useNewline) {
        const br = document.createElement("br");
        br.hidden = hideOrigin;
        if (transOrder === "translation-first") {
          wrapper.appendChild(inner);
          wrapper.appendChild(br);
        } else {
          wrapper.appendChild(br);
          wrapper.appendChild(inner);
        }
      } else {
        const space = document.createElement("span");
        space.textContent = "";
        space.className = Translator.KISS_CLASS.space;
        space.hidden = hideOrigin;
        if (transOrder === "translation-first") {
          wrapper.appendChild(inner);
          wrapper.appendChild(space);
        } else {
          wrapper.appendChild(space);
          wrapper.appendChild(inner);
        }
      }

      // 附加样式之后仍禁止毛玻璃，避免页面译文带上扩展壳的霜化效果。
      clearPageTranslationChrome(wrapper);
      clearPageTranslationChrome(inner);

      const inserted = await this.#queueTranslationUpdate(hostNode, () => {
        if (nodes.some((node) => node.parentNode !== hostNode)) return false;
        // 根据 transOrder 选项决定译文显示位置
        if (transOrder === "translation-first") {
          nodes[0].before(wrapper); // 译文在上
        } else {
          nodes[nodes.length - 1].after(wrapper); // 原文在上（默认）
        }
        return true;
      });
      if (!inserted || currentRunId !== this.#runId || !wrapper.isConnected)
        return;

      // 1. 确定流式渲染模式状态
      const streamRenderMode = this.#apiSetting.streamRenderMode || "disabled";
      const isStreamRender =
        streamRenderMode !== "disabled" &&
        this.#apiSetting.useStream &&
        API_SPE_TYPES.stream.has(this.#apiSetting.apiType);

      // REVIEW: 极佳的性能优化设计 (RequestAnimationFrame 缓冲刷新)！
      // 大模型流式输出（onStreamChunk）返回速率极快（每秒可达几十次）。
      // 若每次收到数据都直接操作 DOM 修改 innerText 刷新页面，极易导致浏览器主线程阻塞和严重的 Layout Thrashing (布局抖动)。
      // 此处引入了 RAF (requestAnimationFrame) 刷新缓冲区，限制每秒最多渲染 60 次（FPS 锁帧），
      // 并只在空闲时间执行 flushPendingText() 修改 textNode 节点，大幅度节约了 DOM 回流重绘的开销，用户体验丝滑。
      let rafId = null;
      let pendingText = "";
      let hasFirstChunk = false;
      const innerRef = inner;

      // 异步刷新临时文本缓冲区到 DOM 中，并在视口上方增高时补偿滚动锚点
      const flushPendingText = () => {
        this.#withViewportAnchor(() => {
          if (!hasFirstChunk) {
            innerRef.textContent = "";
            innerRef.appendChild(document.createTextNode(pendingText));
            innerRef.dataset.ktReady = "true";
            hasFirstChunk = true;
          } else {
            const textNode = innerRef.firstChild;
            if (textNode) {
              textNode.nodeValue = pendingText;
            }
          }
        }, [wrapper]);
        rafId = null;
      };

      // 流式 Chunk 回调函数
      const onStreamChunk = isStreamRender
        ? (chunk) => {
            // 防过期控制，若本轮翻译请求已因用户点击关闭或被新请求覆盖，则立刻抛弃
            if (this.#runId !== currentRunId) return;
            // 容器已被还原移除时同样停止流式写入，避免向脱离文档的节点空转渲染
            if (!wrapper.isConnected) return;
            const { text, isComplete } = chunk;
            if (!text) return;

            if (isComplete) {
              pendingText = Array.isArray(text) ? text[0] : text;
              if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
              }
              flushPendingText();
            } else {
              pendingText = text;
              if (!rafId) {
                // 开启 RAF 排队渲染
                rafId = requestAnimationFrame(flushPendingText);
              }
            }
          }
        : null;

      // 2. 发起真实的翻译网络请求
      // 区域模式按住触发可能一次翻译几十个单元，先获取并发名额再发请求，
      // 把同时在途的请求数限制在 #holdRequestLimit 内，避免打满服务端限流配额。
      if (options.limitConcurrency) {
        const wait = this.#acquireHoldRequestSlot();
        if (wait) await wait;
        // 等待并发名额期间，容器可能已被第二次按住还原移除；
        // 重新检查后丢弃任务并释放名额，避免把已还原的文本外发给翻译服务
        if (!wrapper.isConnected) {
          this.#releaseHoldRequestSlot();
          return;
        }
      }
      let translatedText;
      let isSameLang;
      try {
        const result = await this.#translateFetch(
          processedString,
          deLang,
          onStreamChunk
        );
        translatedText = result.trText;
        isSameLang = result.isSame;
      } finally {
        if (options.limitConcurrency) {
          this.#releaseHoldRequestSlot();
        }
      }

      // 请求完成后，立刻注销多余的 RAF 定时监听器，防止内存泄漏
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }

      if (this.#runId !== currentRunId) {
        throw new Error("Request terminated");
      }

      // 还原/清理（如区域模式按住第二次）可能已把本译文容器从文档移除，
      // 此时丢弃过期结果：继续执行会把包裹/隐藏原文等 DOM 变更作用到已还原的
      // 原文上（仅译文模式下原文会被搬走消失），并把脱离文档的 wrapper 重新
      // 登记进 #translationNodes 造成状态泄漏。
      if (!wrapper.isConnected) return;

      // 如果翻译文本为空，或者识别出来的源语言与目标语言一致，则移除临时的翻译 Loading 容器
      if (!translatedText || isSameLang) {
        await this.#queueTranslationUpdate(hostNode, () => wrapper.remove(), [
          wrapper,
        ]);
        return;
      }

      // 3. 无占位符时直接写入 textContent，避免 <T> 等泛型文本被 HTML 解析吞掉；
      // 有占位符时还原对应的 DOM 节点与富文本结构并通过 Trusted Types 安全写入。
      const hasPlaceholders = placeholderMap.size > 0;
      const plainText = hasPlaceholders
        ? ""
        : decodeHTMLEntities(translatedText);
      const trustedHTML = hasPlaceholders
        ? trustedTypesHelper.createHTML(
            this.#restoreFromTranslation(translatedText, placeholderMap)
          )
        : null;

      await this.#queueTranslationUpdate(
        hostNode,
        () => {
          if (!wrapper.isConnected) return;
          // 请求在途期间展示模式或规则可能已变更，写回 DOM 前统一读取最新规则。
          const {
            transOnly: currentTransOnly,
            wrapOriginal: currentWrapOriginal,
            originalTextStyle: currentOriginalTextStyle,
            transOrder: currentTransOrder = "original-first",
            selectStyle: currentSelectStyle,
            parentStyle: currentParentStyle,
            grandStyle: currentGrandStyle,
          } = this.#rule;
          const hideOrigin = currentTransOnly === "true";
          const separator = wrapper.querySelector(
            `:scope > br, :scope > .${Translator.KISS_CLASS.space}`
          );
          if (separator) separator.hidden = hideOrigin;
          if (hasPlaceholders) {
            inner.innerHTML = trustedHTML;
          } else {
            inner.textContent = plainText;
          }
          inner.dataset.ktReady = "true";

          let originalWrapper = null;
          if (currentWrapOriginal === "true") {
            originalWrapper = this.#wrapOriginalNodes(
              nodes,
              currentOriginalTextStyle
            );
          }

          // 附加样式并记录受影响节点，清理时还原原 style.cssText
          const styledNodes = [];
          if (
            this.#appendCssText(hostNode, currentSelectStyle, "selectStyle")
          ) {
            styledNodes.push(hostNode);
          }
          if (
            this.#appendCssText(parentNode, currentParentStyle, "parentStyle")
          ) {
            styledNodes.push(parentNode);
          }
          const grandNode = parentNode?.parentElement;
          if (this.#appendCssText(grandNode, currentGrandStyle, "grandStyle")) {
            styledNodes.push(grandNode);
          }

          const translationData = {
            nodes,
            originalWrapper,
            styledNodes,
            isHide: hideOrigin,
          };
          this.#translationNodes.set(wrapper, translationData);
          if (currentTransOrder !== transOrder) {
            this.#adjustWrapperPosition(wrapper, nodes, currentTransOrder);
          }
          if (hideOrigin) {
            this.#removeOriginal(translationData, wrapper);
          }
        },
        nodes
      );
    } catch (err) {
      // 容器已被还原移除时丢弃过期失败结果，避免误删宿主上随后产生的新译文，
      // 也避免在已脱离文档的容器里渲染重试按钮。
      if (wrapper && !wrapper.isConnected) return;

      // 清空任务池或调用方取消只会中止这一轮，不能写成页面上的失败重试。
      if (err?.name === "AbortError") {
        if (wrapper?.isConnected) {
          this.#wrapperErrorCleanups.get(wrapper)?.();
          wrapper.remove();
        }
        return;
      }

      const errorText = this.#formatTranslateError(err);
      kissLog("translate group error: ", errorText);
      if (err?.message === "Request terminated") {
        if (wrapper?.isConnected) {
          this.#removeTranslationElement(wrapper);
        }
        return;
      }

      // 页面上显示可行动文案；原始异常只留在日志里，避免把堆栈或密钥摊开。
      const i18n = newI18n(this.#setting.uiLang || "zh");
      const failureKey = pageTranslateFailureKey(err, apiSetting);
      const userMessage = i18n(failureKey);
      const retryGroup = () => {
        this.#withViewportAnchor(() => {
          this.#wrapperErrorCleanups.get(wrapper)?.();
          wrapper.remove();
        });
        this.#translateNodeGroup(nodes, hostNode, deLang, options);
      };

      // 同源系统错误连续出现 >= 2 次时聚合到页角单条通知，避免满屏红标
      const aggregated = this.#recordPageError(
        failureKey,
        userMessage,
        retryGroup
      );

      try {
        if (wrapper?.isConnected) {
          const inner = wrapper.querySelector(
            `:scope > .${Translator.KISS_CLASS.inner}`
          );
          if (inner) {
            inner.textContent = "";
            if (!aggregated) {
              const retryNode = this.#createRetryErrorNode(
                userMessage,
                retryGroup,
                wrapper
              );
              inner.appendChild(retryNode);
            } else {
              // 已聚合到页级错误条时隐藏空容器，避免段落间留出多余空白
              wrapper.style.display = "none";
            }
          }
        }
      } catch (retryErr) {
        kissLog("retry icon error: ", retryErr.message);
        if (wrapper?.isConnected) {
          this.#wrapperErrorCleanups.get(wrapper)?.();
          wrapper.remove();
        }
      }
    }
  }

  // 获取悬停气泡的样式，自动跟随明暗主题并允许指针滑入复制文本
  #getHoverBubbleStyle() {
    const userStyle = this.#setting.mouseHoverSetting?.bubbleStyle || "";
    const normalizedUserStyle = resolveHoverBubbleStyle(userStyle);
    const isDark = this.#isDarkMode();
    const vars = isDark
      ? `--kt-hb-bg: #171B22; --kt-hb-fg: #EDF1F7; --kt-hb-border: rgba(237, 241, 247, 0.14); --kt-hb-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 12px 32px rgba(0, 0, 0, 0.5);`
      : `--kt-hb-bg: #FFFFFF; --kt-hb-fg: #14181F; --kt-hb-border: rgba(20, 24, 31, 0.12); --kt-hb-shadow: 0 4px 12px rgba(20, 24, 31, 0.08), 0 12px 32px rgba(20, 24, 31, 0.14);`;
    return `${vars};
${normalizedUserStyle};
position: fixed !important;
z-index: 2147483647 !important;
box-sizing: border-box !important;
pointer-events: auto !important;
user-select: text !important;
white-space: pre-wrap !important;
overflow-wrap: anywhere !important;
transition: opacity 120ms cubic-bezier(0.22, 1, 0.36, 1) !important;`;
  }

  // 确保悬停气泡的 DOM 元素存在并已挂载到 body，支持安全走廊滑入复制
  #ensureHoverBubble() {
    if (this.#hoverBubbleNode?.isConnected) {
      return this.#hoverBubbleNode;
    }

    const bubble = document.createElement("div");
    bubble.className = `${Translator.KISS_CLASS.hoverBubble} notranslate`;
    bubble.setAttribute("role", "tooltip");
    bubble.setAttribute("aria-live", "polite");
    bubble.addEventListener("mouseenter", () => {
      if (this.#hoverBubbleHideTimer) {
        clearTimeout(this.#hoverBubbleHideTimer);
        this.#hoverBubbleHideTimer = null;
      }
    });
    bubble.addEventListener("mouseleave", () => {
      this.#scheduleHideHoverBubble();
    });
    document.body.appendChild(bubble);
    this.#hoverBubbleNode = bubble;

    return bubble;
  }

  #scheduleHideHoverBubble() {
    if (this.#hoverBubbleHideTimer) {
      clearTimeout(this.#hoverBubbleHideTimer);
    }
    this.#hoverBubbleHideTimer = setTimeout(() => {
      this.#hoverBubbleHideTimer = null;
      if (this.#hoverBubbleNode?.matches?.(":hover")) return;
      this.#hideHoverBubble();
    }, 180);
  }

  // 四象限自动翻转定位悬停气泡，尽量避开目标句本身与视口边界
  #positionHoverBubble(measure = false) {
    const bubble = this.#hoverBubbleNode;
    if (!bubble) return;

    const gap = 8;
    const viewportGap = 8;
    const targetRect = this.#hoverBubbleTarget?.getBoundingClientRect?.();

    const viewportChanged =
      this.#hoverBubbleSize &&
      (this.#hoverBubbleSize.viewportWidth !== window.innerWidth ||
        this.#hoverBubbleSize.viewportHeight !== window.innerHeight);

    if (measure || !this.#hoverBubbleSize || viewportChanged) {
      bubble.style.left = "0px";
      bubble.style.top = "0px";
      const rect = bubble.getBoundingClientRect();
      this.#hoverBubbleSize = {
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    }

    const { width, height } = this.#hoverBubbleSize;
    const maxLeft = Math.max(
      viewportGap,
      window.innerWidth - width - viewportGap
    );
    const maxTop = Math.max(
      viewportGap,
      window.innerHeight - height - viewportGap
    );

    let left = this.#hoverPointer.x + 12;
    let top = this.#hoverPointer.y + 12;

    if (targetRect && (targetRect.width > 0 || targetRect.height > 0)) {
      const spaceBelow =
        window.innerHeight - targetRect.bottom - gap - viewportGap;
      const spaceAbove = targetRect.top - gap - viewportGap;
      left = targetRect.left;
      if (spaceBelow >= height || spaceBelow >= spaceAbove) {
        top = targetRect.bottom + gap;
      } else {
        top = targetRect.top - height - gap;
      }
      if (left + width > window.innerWidth - viewportGap) {
        left = targetRect.right - width;
      }
    } else {
      if (top + height > window.innerHeight - viewportGap) {
        top = this.#hoverPointer.y - height - 12;
      }
      if (left + width > window.innerWidth - viewportGap) {
        left = this.#hoverPointer.x - width - 12;
      }
    }

    left = Math.max(viewportGap, Math.min(left, maxLeft));
    top = Math.max(viewportGap, Math.min(top, maxTop));

    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
  }

  #labelHoverBubble(bubble, state) {
    const i18n = newI18n(this.#setting.uiLang || "zh");
    const name = i18n("mousehover_bubble_label", "Hover translation");
    const text = bubble.textContent?.replace(/\s+/g, " ").trim() || "";
    if (state === "loading" && !text) {
      bubble.setAttribute(
        "aria-label",
        i18n("popup_translating", "Translating…")
      );
      return;
    }
    bubble.setAttribute("aria-label", text ? `${name}: ${text}` : name);
  }

  // 显示悬停气泡内容并更新其状态与位置
  #showHoverBubble(content, state = "ready") {
    const bubble = this.#ensureHoverBubble();
    bubble.style.cssText = this.#getHoverBubbleStyle();
    bubble.dataset.state = state;
    bubble.replaceChildren(
      content instanceof Node ? content : document.createTextNode(content)
    );
    this.#labelHoverBubble(bubble, state);
    bubble.hidden = false;
    this.#hoverBubbleSize = null;
    this.#positionHoverBubble(true);
  }

  // 隐藏并移除悬停气泡，同时通过递增 RunId 废弃正在进行的翻译请求
  #hideHoverBubble() {
    this.#clearHoverOriginalTimer();
    if (this.#hoverBubbleHideTimer) {
      clearTimeout(this.#hoverBubbleHideTimer);
      this.#hoverBubbleHideTimer = null;
    }
    if (this.#hoverBubblePositionRaf !== null) {
      cancelAnimationFrame(this.#hoverBubblePositionRaf);
      this.#hoverBubblePositionRaf = null;
    }
    this.#hoverBubbleSize = null;
    this.#hoverBubbleRunId++;
    this.#hoverBubbleTarget = null;
    if (this.#hoverBubbleNode) {
      this.#hoverBubbleNode.remove();
      this.#hoverBubbleNode = null;
    }
  }

  // 气泡模式下翻译目标节点，处理请求竞态与错误边界
  async #translateHoverBubbleNode(node) {
    this.#clearHoverOriginalTimer();
    if (!Translator.isElementOrFragment(node)) return;
    if (this.#hoverBubbleTarget === node && this.#hoverBubbleNode) return;

    const text = node.textContent || "";
    if (this.#isInvalidText(text)) {
      this.#hideHoverBubble();
      return;
    }

    const currentRunId = ++this.#hoverBubbleRunId;
    this.#hoverBubbleTarget = node;
    this.#showHoverBubble(createLoadingSVG(), "loading");

    try {
      let deLang = "";
      const { fromLang = "auto", toLang } = this.#rule;
      const {
        langDetector,
        skipLangs = [],
        translateVariants = true,
      } = this.#setting;
      if (fromLang === "auto") {
        deLang = await tryDetectLang(text, langDetector);
        if (
          deLang &&
          (isSameTranslationLanguage(deLang, toLang, translateVariants) ||
            skipLangs.includes(deLang))
        ) {
          if (this.#hoverBubbleRunId === currentRunId) {
            this.#hideHoverBubble();
          }
          return;
        }
      }

      const { trText, isSame } = await this.#translateFetch(
        text,
        deLang,
        null,
        this.#hoverBubbleApiSetting
      );
      if (
        this.#hoverBubbleRunId !== currentRunId ||
        this.#hoverBubbleTarget !== node
      ) {
        return;
      }

      if (!trText || isSame) {
        this.#hideHoverBubble();
        return;
      }

      // 气泡以纯文本渲染，开启后将模型输出的行内 LaTeX 转成可读的 Unicode
      const bubbleText = Array.isArray(trText) ? trText[0] : trText;
      this.#showHoverBubble(
        this.#setting.parseLatex ? parseMathInText(bubbleText) : bubbleText
      );
    } catch (err) {
      if (
        this.#hoverBubbleRunId !== currentRunId ||
        this.#hoverBubbleTarget !== node
      ) {
        return;
      }
      if (err?.name === "AbortError") {
        this.#hideHoverBubble();
        return;
      }
      // 气泡只显示可行动文案；原始异常留在日志里，避免把堆栈摊开。
      kissLog(
        "hover bubble translate error: ",
        this.#formatTranslateError(err)
      );
      const i18n = newI18n(this.#setting.uiLang || "zh");
      this.#showHoverBubble(
        i18n(hoverTranslateFailureKey(err, this.#hoverBubbleApiSetting)),
        "error"
      );
    }
  }

  // 处理节点转为翻译字符串
  #serializeForTranslation(nodes, termsStyle) {
    let replaceCounter = 0; // {{n}}
    let wrapCounter = 0; // <tagn>
    const placeholderMap = new Map();
    const { startDelimiter, endDelimiter } = this.#placeholderConfig;
    const rawJoinedText = nodes.map((node) => node.textContent || "").join("");

    const pushReplace = (html) => {
      let placeholder;
      do {
        replaceCounter++;
        placeholder = `${startDelimiter}${replaceCounter}${endDelimiter}`;
      } while (rawJoinedText.includes(placeholder));
      placeholderMap.set(placeholder, html);
      return placeholder;
    };

    const traverse = (node) => {
      if (
        node.nodeType !== Node.ELEMENT_NODE &&
        node.nodeType !== Node.TEXT_NODE
      ) {
        return "";
      }

      // 文本节点
      if (node.nodeType === Node.TEXT_NODE) {
        let text = node.textContent;
        // 保留行内元素之间的空白分隔，但不把源码排版换行变成 &#10; 占位符；整体首尾由外层 trim 清理。
        if (!text.trim()) return " ";

        // 专业术语替换：先用不含 HTML 特殊字符的唯一哨兵占位，再对非占位正文执行 escapeHTML，
        // 避免自定义定界符包含 < / & 时被误转义。
        if (this.#termEntries.length > 0 && this.#termMatcher) {
          let sentinelPrefix = "__KPH";
          while (text.includes(sentinelPrefix)) {
            sentinelPrefix += "_";
          }
          const tokens = [];
          const { output } = applyTermReplace(
            text,
            this.#termEntries,
            (termEntry, fullMatch) => {
              const termValue = termEntry.value;
              const safeTermsStyle = String(termsStyle || "").replace(
                /"/g,
                "&quot;"
              );
              const safeTermText = escapeHTML(termValue || fullMatch);
              const placeholder = pushReplace(
                `<span class="${Translator.KISS_CLASS.term}" style="${safeTermsStyle}">${safeTermText}</span>`
              );
              const token = `${sentinelPrefix}_${tokens.length}__`;
              tokens.push([token, placeholder]);
              return token;
            },
            this.#termMatcher
          );
          let escaped = escapeHTML(output);
          for (const [token, placeholder] of tokens) {
            escaped = escaped.replace(token, () => placeholder);
          }
          return escaped;
        }

        return escapeHTML(text);
      }

      // 元素节点
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (this.#isIgnoredElement(node)) {
          return "";
        }

        let matchesKeepSelector = false;
        try {
          matchesKeepSelector = node.matches(this.#rule.keepSelector);
        } catch (err) {
          kissLog("keepSelector match error", this.#rule.keepSelector, err);
        }

        if (
          (this.#rule.hasRichText === "true" &&
            Translator.TAGS.REPLACE.has(node.tagName)) ||
          matchesKeepSelector ||
          // node.matches(this.#ignoreSelector) ||
          !node.textContent.trim()
        ) {
          const tagName = node.tagName?.toUpperCase();
          if (tagName === "IMG" || tagName === "SVG") {
            const clone = node.cloneNode(true);
            const rect = node.getBoundingClientRect?.();
            if (rect && rect.width > 0) {
              clone.style.width = `${rect.width}px`;
            }
            if (rect && rect.height > 0) {
              clone.style.height = `${rect.height}px`;
            }
            return pushReplace(clone.outerHTML);
          }
          return pushReplace(node.outerHTML);
        }

        let innerContent = "";
        node.childNodes.forEach((child) => {
          try {
            innerContent += traverse(child);
          } catch (err) {
            kissLog("traverse child error", child.nodeName, err);
          }
        });

        if (
          this.#rule.hasRichText === "true" &&
          Translator.TAGS.WARP.has(node.tagName?.toUpperCase())
        ) {
          wrapCounter++;
          const { tagName, format } = this.#placeholderConfig;

          // 存储序号对应的原始标签对（使用TAG_前缀避免与普通占位符{{1}}冲突）
          placeholderMap.set(`TAG_${wrapCounter}`, {
            openTag: buildOpeningTag(node),
            closeTag: `</${node.localName}>`,
          });

          // 生成占位符
          let startPlaceholder, endPlaceholder;
          if (format === "attribute") {
            // 属性格式：<a i=1>content</a>
            startPlaceholder = `<${tagName} i=${wrapCounter}>`;
            endPlaceholder = `</${tagName}>`;
          } else {
            // 简洁格式：<a1>content</a1>
            startPlaceholder = `<${tagName}${wrapCounter}>`;
            endPlaceholder = `</${tagName}${wrapCounter}>`;
          }

          return `${startPlaceholder}${innerContent}${endPlaceholder}`;
        }

        return innerContent;
      }

      return "";
    };

    function buildOpeningTag(node) {
      const escapeAttr = (str) => str.replace(/"/g, "&quot;");
      let tag = `<${node.tagName.toLowerCase()}`;
      for (const attr of node.attributes) {
        tag += ` ${attr.name}="${escapeAttr(attr.value)}"`;
      }
      tag += ">";
      return tag;
    }

    let processedString = nodes.map(traverse).join("").trim();

    // 先清理整个翻译片段两端的源码排版空白，再保护正文内部的换行和 Tab。
    // 不能逐个 trim 文本节点，否则会破坏行内元素之间的必要空格。
    processedString = processedString.replace(/\r?\n|\t/g, (whitespace) =>
      pushReplace(whitespace === "\t" ? "&#9;" : "&#10;")
    );

    return [processedString, placeholderMap];
  }

  // 将翻译后的文本与之前序列化时抽离的 HTML 占位符、标签和术语映射进行合并还原，恢复原网页的富文本格式与 DOM 结构
  #restoreFromTranslation(translatedText, placeholderMap) {
    if (!placeholderMap.size) {
      return escapeHTML(translatedText || "");
    }

    if (!translatedText) return "";

    const { safeTag, openRegex, closeRegex } = this.#placeholderConfig;
    const restoreAttr = "data-kiss-restore";
    let textToParse = translatedText;
    let result = translatedText;

    try {
      // 1. 规范化占位符：将不同翻译源返回的不同占位标签（如 <a1>... </a1> 或 <span i=1>...）统一替换为统一的临时标记格式 `<span data-kiss-restore="序号">`
      textToParse = textToParse.replace(
        openRegex,
        `<${safeTag} ${restoreAttr}="$1">`
      );
      textToParse = textToParse.replace(closeRegex, `</${safeTag}>`);

      // 2. DOM 静态解析：使用 DOMParser 将规范后的 HTML 字符串解析成一个虚拟 DOM 树，以便精确操作和避免正则嵌套标签还原出错的问题
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        trustedTypesHelper.createHTML(textToParse),
        "text/html"
      );

      // 3. 查找所有临时标记节点
      const selector = `${safeTag}[${restoreAttr}]`;
      const placeholders = Array.from(doc.querySelectorAll(selector));

      // 4. 自底向上倒序还原：为了保证嵌套标签的父子包含层级不被破坏，必须从最深处的子节点开始依次向外层父节点还原。
      // 这里的 placeholders.reverse() 正是实现了自底向上（倒序）替换 DOM 节点，逻辑非常严密！
      placeholders.reverse().forEach((node) => {
        const index = node.getAttribute(restoreAttr);
        if (index) {
          const tagPair = placeholderMap.get(`TAG_${index}`);
          if (tagPair) {
            // 使用原本的 HTML 标签对 (如 <a href="...">...</a>) 完整包裹当前节点的内容，并使用 outerHTML 替换整个临时 span 节点
            node.outerHTML = trustedTypesHelper.createHTML(
              `${tagPair.openTag}${node.innerHTML}${tagPair.closeTag}`
            );
          }
        }
      });

      // 获取还原完毕后的富文本 HTML 字符串
      result = doc.body.innerHTML;
    } catch (e) {
      kissLog("DOMParser restore failed, fallback to raw", e);
      // 如果 DOMParser 解析出错（比如翻译源返回了破碎的 HTML 片段），则回退，继续尝试用正则直接替换普通占位符
    }

    // 5. 还原普通无语义占位符（如术语、换行符、行内图片或不可翻译标记 {{1}}、{{2}} 等）
    result = result.replace(
      this.#placeholderConfig.placeholderRegex,
      (match) => placeholderMap.get(match) || match
    );

    return result;
  }

  // 发起翻译请求
  #translateFetch(
    text,
    deLang = "",
    onStreamChunk = null,
    apiSettingOverride = null
  ) {
    const { toLang } = this.#rule;
    const rawApiSetting = { ...(apiSettingOverride || this.#apiSetting) };
    // 微软在源语言为自动时按段检测。短标题经常没有本地检测结果，
    // 若把已检出的段落语言写进批量键，标题会多占一次请求。
    // 这里把普通文本收成 auto，只为少发请求。简繁变体仍保留检出的源语言。
    const fromLang =
      this.#rule.fromLang === "auto" &&
      rawApiSetting.apiType === OPT_TRANS_MICROSOFT
        ? microsoftAutoBatchFromLang(
            deLang,
            toLang,
            this.#setting.translateVariants
          )
        : deLang || this.#rule.fromLang;

    const apiSetting = resolveApiPromptSettings(
      rawApiSetting,
      this.#setting.prompts,
      this.#setting.subtitleSetting
    );

    const glossary = { ...this.#glossary };

    const args = {
      text,
      fromLang,
      toLang,
      apiSetting,
      glossary,
      onStreamChunk,
      textFormat: "html",
      translateVariants: this.#setting.translateVariants,
      signal: this.#requestAbortController.signal,
    };

    return apiTranslate(args);
  }

  // 查找指定节点下所有译文节点
  #findTranslationWrappers(parentNode) {
    return parentNode.querySelectorAll(
      `:scope > .${Translator.KISS_CLASS.warpper}`
    );
  }

  // 清理所有插入的译文dom
  #cleanupAllNodes() {
    this.#cancelTranslationUpdates();
    this.#rootNodes.forEach((root) => this.#cleanupAllTranslations(root));
    this.#cleanupAllErrorPanels();
    this.#restoreAllRuleStyles();
  }

  #cleanupTranslationElements(elements) {
    const wrappers = Array.from(elements);
    if (!wrappers.length) return;

    // 这些节点会在清理期间被移除或解包，不能作为最终的视口锚点
    const excludedAnchors = new Set(wrappers);
    wrappers.forEach((wrapper) => {
      const originalWrapper =
        this.#translationNodes.get(wrapper)?.originalWrapper;
      if (originalWrapper) excludedAnchors.add(originalWrapper);
    });

    this.#withViewportAnchor(() => {
      wrappers.forEach((el) => this.#removeTranslationElement(el));
    }, excludedAnchors);
  }

  // 清理节点下面所有译文dom（含孤立的分段 br）
  #cleanupAllTranslations(root) {
    this.#cancelTranslationUpdates((node) => root.contains(node));
    this.#cleanupTranslationElements(
      root.querySelectorAll(`.${Translator.KISS_CLASS.warpper}`)
    );
    const orphanBrs = root.querySelectorAll(`.${Translator.KISS_CLASS.br}`);
    if (orphanBrs.length) {
      const parents = new Set();
      const ignoredTargets = new Set();
      orphanBrs.forEach((br) => {
        const parent = br.parentElement;
        if (parent) {
          parents.add(parent);
          ignoredTargets.add(parent);
        }
      });
      parents.forEach((parent) => {
        for (const child of parent.childNodes) {
          if (child.nodeType === Node.TEXT_NODE) {
            ignoredTargets.add(child);
          }
        }
      });
      this.#withIgnoredMutations(Array.from(ignoredTargets), () => {
        orphanBrs.forEach((br) => br.remove());
        parents.forEach((parent) => parent.normalize());
      });
    }
  }

  // 清理子节点译文dom
  #cleanupDirectTranslations(node) {
    this.#cancelTranslationUpdates((hostNode) => hostNode === node);
    this.#cleanupTranslationElements(this.#findTranslationWrappers(node));
  }

  #collectExistingTranslationNodes(wrapper) {
    const { transOrder = "original-first" } = this.#rule;
    const nodes = [];
    const isOriginalBefore = transOrder !== "translation-first";
    let current = isOriginalBefore
      ? wrapper.previousSibling
      : wrapper.nextSibling;

    if (current?.classList?.contains(Translator.KISS_CLASS.original)) {
      return [current];
    }

    while (current) {
      if (
        this.#shouldBreak(current) &&
        !Translator.TAGS.WARP.has(current.nodeName?.toUpperCase())
      ) {
        break;
      }

      if (
        current.nodeType === Node.ELEMENT_NODE ||
        current.nodeType === Node.TEXT_NODE
      ) {
        if (isOriginalBefore) {
          nodes.unshift(current);
        } else {
          nodes.push(current);
        }
      }

      current = isOriginalBefore
        ? current.previousSibling
        : current.nextSibling;
    }

    return nodes;
  }

  #getTranslationBackup(wrapper) {
    return wrapper.querySelector(
      `:scope > template.${Translator.KISS_CLASS.backup}`
    );
  }

  #getOrCreateTranslationBackup(wrapper) {
    let backup = this.#getTranslationBackup(wrapper);
    if (!backup) {
      backup = document.createElement("template");
      backup.className = Translator.KISS_CLASS.backup;
      wrapper.appendChild(backup);
    }
    return backup;
  }

  #getOriginalStyleClass(style) {
    return this.#textClass[style] || this.#textClass[OPT_STYLE_NONE] || "";
  }

  #wrapOriginalNodes(nodes, style) {
    if (!nodes?.length) return null;

    const parent = nodes[0].parentNode;
    if (!parent || nodes.some((node) => node.parentNode !== parent)) {
      return null;
    }

    const originalWrapper = document.createElement("span");
    originalWrapper.className = [
      Translator.KISS_CLASS.original,
      this.#getOriginalStyleClass(style),
    ]
      .filter(Boolean)
      .join(" ");

    this.#withIgnoredMutations([parent, originalWrapper], () => {
      nodes[0].before(originalWrapper);
      nodes.forEach((node) => originalWrapper.appendChild(node));
    });

    return originalWrapper;
  }

  #unwrapOriginal(originalWrapper) {
    if (!originalWrapper?.parentNode) return;

    const parent = originalWrapper.parentNode;
    this.#withIgnoredMutations([parent, originalWrapper], () => {
      originalWrapper.replaceWith(...originalWrapper.childNodes);
    });
  }

  #getOriginalUnits({ nodes = [], originalWrapper } = {}) {
    return originalWrapper ? [originalWrapper] : nodes;
  }

  #setOriginalStyle(originalWrapper, oldStyle, newStyle) {
    if (!originalWrapper) return;

    const oldClass = this.#getOriginalStyleClass(oldStyle);
    const newClass = this.#getOriginalStyleClass(newStyle);
    if (oldClass) originalWrapper.classList.remove(oldClass);
    if (newClass) originalWrapper.classList.add(newClass);
  }

  #tryAdoptExistingTranslationHost(hostNode) {
    if (!Translator.isElementOrFragment(hostNode)) return false;

    const wrappers = Array.from(hostNode.children || []).filter((child) =>
      child.classList?.contains(Translator.KISS_CLASS.warpper)
    );
    if (!wrappers.length) return false;

    wrappers.forEach((wrapper) => {
      const backup = this.#getTranslationBackup(wrapper);
      const backupNodes = backup ? Array.from(backup.content.childNodes) : [];
      const hasBackupNodes = backupNodes.length > 0;
      const collectedNodes = hasBackupNodes
        ? backupNodes
        : this.#collectExistingTranslationNodes(wrapper);
      const originalWrapper = collectedNodes.find((node) =>
        node.classList?.contains(Translator.KISS_CLASS.original)
      );
      const nodes = originalWrapper
        ? Array.from(originalWrapper.childNodes)
        : collectedNodes;
      this.#translationNodes.set(wrapper, {
        nodes,
        originalWrapper,
        isHide: hasBackupNodes,
      });
      nodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          this.#processedNodes.set(node, { ...this.#rule });
        }
      });
    });

    this.#processedNodes.set(hostNode, { ...this.#rule });
    this.#observedNodes.add(hostNode);
    this.#viewNodes.add(hostNode);
    return true;
  }

  // 清理译文；视口锚点由批量清理方法统一维护
  #removeTranslationElement(el) {
    this.#wrapperErrorCleanups.get(el)?.();
    if (this.#transOnlyRevertTarget === el) {
      this.#clearTransOnlyRevertTimer();
      this.#transOnlyRevertTarget = null;
    }

    const parentElement = el.parentElement;
    this.#processedNodes.delete(parentElement);

    // 如果是仅显示译文模式，先恢复原文
    const data = this.#translationNodes.get(el);
    if (data?.isHide) {
      this.#restoreOriginal(el, data);
    }
    if (data?.originalWrapper) {
      this.#unwrapOriginal(data.originalWrapper);
    }
    if (data?.styledNodes?.length) {
      data.styledNodes.forEach((styledNode) =>
        this.#releaseRuleStyle(styledNode)
      );
    }

    this.#translationNodes.delete(el);
    el.remove();

    this.#removeBrTags(parentElement);
  }

  // 恢复原文
  #restoreOriginal(el, data) {
    const originalUnits = this.#getOriginalUnits(data);
    if (originalUnits.length) {
      const parent = el.parentElement;
      if (parent) {
        const sourceParents = originalUnits.map((node) => node.parentNode);
        this.#withIgnoredMutations([...sourceParents, parent], () => {
          const frag = document.createDocumentFragment();
          originalUnits.forEach((node) => frag.appendChild(node));
          if (this.#rule.transOrder === "translation-first") {
            el.after(frag);
          } else {
            el.before(frag);
          }
        });
      }
    }
  }

  // 隐藏原文显示单元
  #removeOriginal(data, wrapper) {
    const originalUnits = this.#getOriginalUnits(data);
    if (originalUnits.length && wrapper) {
      const backup = this.#getOrCreateTranslationBackup(wrapper);
      const parent = originalUnits[0].parentNode;
      this.#withIgnoredMutations([parent], () => {
        originalUnits.forEach((node) => backup.content.appendChild(node));
      });
    }
  }

  // 切换译文和双语显示
  #toggleTranslationOnly(node, transOnly, { anchor = true } = {}) {
    const runWithAnchor = (fn) =>
      anchor ? this.#withViewportAnchor(fn) : fn();
    this.#findTranslationWrappers(node).forEach((el) => {
      const br = el.querySelector(":scope > br");
      const space = el.querySelector(
        `:scope > span.${Translator.KISS_CLASS.space}`
      );
      const data = this.#translationNodes.get(el);
      if (!data) return;
      if (transOnly === "true") {
        // 双语变为仅译文
        runWithAnchor(() => {
          if (br) br.hidden = true;
          if (space) space.hidden = true;
          if (el.dataset.ktPairedBlock === "true") {
            el.style.marginTop = "0";
            el.style.marginBottom = "0";
          }
          this.#removeOriginal(data, el);
        });
        this.#translationNodes.set(el, { ...data, isHide: true });
      } else {
        // 仅译文变为双语
        if (this.#transOnlyRevertTarget === el) {
          this.#clearTransOnlyRevertTimer();
          this.#transOnlyRevertTarget = null;
        }
        const inner = el.querySelector(
          `:scope > .${Translator.KISS_CLASS.inner}`
        );
        if (inner) inner.style.display = "";
        runWithAnchor(() => {
          if (br) br.hidden = false;
          if (space) space.hidden = false;
          if (el.dataset.ktPairedBlock === "true") {
            el.style.marginTop = "0.28em";
            el.style.marginBottom = "0.08em";
          }
          this.#restoreOriginal(el, data);
        });
        this.#translationNodes.set(el, { ...data, isHide: false });
      }
    });
  }

  // 根据 transOrder 调整 wrapper 位置以及内部 br/space 与 inner 的先后顺序
  #adjustWrapperPosition(wrapper, nodes, transOrder) {
    const inner = wrapper.querySelector(
      `:scope > .${Translator.KISS_CLASS.inner}`
    );
    const separator = wrapper.querySelector(
      `:scope > br, :scope > .${Translator.KISS_CLASS.space}`
    );
    if (inner && separator) {
      this.#withIgnoredMutations([wrapper], () => {
        if (transOrder === "translation-first") {
          // 译文在上：inner → br/space
          inner.after(separator);
        } else {
          // 原文在上：br/space → inner
          inner.before(separator);
        }
      });
    }

    if (!nodes || !nodes.length) return;

    const { originalWrapper } = this.#translationNodes.get(wrapper) || {};
    const positionNodes = originalWrapper ? [originalWrapper] : nodes;

    // 获取第一个和最后一个原文节点的位置
    const firstNode = positionNodes[0];
    const lastNode = positionNodes[positionNodes.length - 1];

    // 获取 wrapper 和原文节点的父容器
    const wrapperParent = wrapper.parentElement;
    const firstNodeParent = firstNode?.parentElement;
    const lastNodeParent = lastNode?.parentElement;

    // 仅在同一父容器下才需要调整位置
    if (wrapperParent !== firstNodeParent || wrapperParent !== lastNodeParent) {
      return;
    }

    this.#withIgnoredMutations([wrapperParent, wrapper], () => {
      if (transOrder === "translation-first") {
        // 译文在上：wrapper 应在原文节点前面
        if (firstNode.previousElementSibling !== wrapper) {
          firstNode.before(wrapper);
        }
      } else {
        // 原文在上（默认）：wrapper 应在原文节点后面
        if (lastNode.nextElementSibling !== wrapper) {
          lastNode.after(wrapper);
        }
      }
    });
  }

  // 更新样式
  #updateStyle(node, oldStyle, newStyle, oldExtStyle = "") {
    if (!node || typeof node.querySelectorAll !== "function") return;
    const newStyleCode = this.#textStyleCode(newStyle);
    const ownsBackground = [
      "background",
      "background-color",
      "background-image",
    ].some((property) => styleOwnsProperty(newStyleCode, property));
    const oldTokens = (this.#textClass?.[oldStyle] || "")
      .split(/\s+/)
      .filter(Boolean);
    const newTokens = (this.#textClass?.[newStyle] || "")
      .split(/\s+/)
      .filter(Boolean);

    this.#findTranslationWrappers(node).forEach((wrapper) => {
      const inner = wrapper.querySelector?.(
        `:scope > .${Translator.KISS_CLASS.inner}`
      );
      if (!inner) return;
      const hostNode = node !== wrapper ? node : wrapper.parentElement;
      this.#applyInnerStyleState(wrapper, inner, hostNode, {
        oldTokens,
        newTokens,
        newStyleCode,
        ownsBackground,
        oldExtStyle,
      });
    });
  }

  #updateOriginalWrapping(node, wrapOriginal, originalTextStyle) {
    this.#findTranslationWrappers(node).forEach((wrapper) => {
      const data = this.#translationNodes.get(wrapper);
      if (!data) return;

      if (wrapOriginal === "true" && !data.originalWrapper) {
        const originalWrapper = this.#wrapOriginalNodes(
          data.nodes,
          originalTextStyle
        );
        if (originalWrapper) {
          this.#translationNodes.set(wrapper, {
            ...data,
            originalWrapper,
          });
        }
      } else if (wrapOriginal !== "true" && data.originalWrapper) {
        this.#unwrapOriginal(data.originalWrapper);
        this.#translationNodes.set(wrapper, {
          ...data,
          originalWrapper: null,
        });
      }
    });
  }

  #updateOriginalStyle(node, oldStyle, newStyle) {
    this.#findTranslationWrappers(node).forEach((wrapper) => {
      const { originalWrapper } = this.#translationNodes.get(wrapper) || {};
      this.#setOriginalStyle(originalWrapper, oldStyle, newStyle);
    });
  }

  // 更新文本顺序
  #updateTransOrder(node, transOrder, { anchor = true } = {}) {
    this.#findTranslationWrappers(node).forEach((el) => {
      const { nodes } = this.#translationNodes.get(el) || {};
      if (nodes && nodes.length) {
        if (anchor) {
          this.#withViewportAnchor(() => {
            this.#adjustWrapperPosition(el, nodes, transOrder);
          });
        } else {
          this.#adjustWrapperPosition(el, nodes, transOrder);
        }
      }
    });
  }

  // 刷新节点翻译
  #refreshNode(node) {
    this.#cleanupDirectTranslations(node);
    this.#processedNodes.delete(node);
    this.#processNode(node);
  }

  // 使指定节点的状态与当前的全局同步
  #performSyncNode(node, { anchor = true } = {}) {
    const appliedRule = this.#processedNodes.get(node);
    if (!appliedRule) {
      this.#enabled && this.#processNode(node);
      return;
    }

    const {
      apiSlug,
      fromLang,
      toLang,
      hasRichText,
      terms,
      aiTerms,
      termsStyle,
      splitParagraph,
      splitLength,
      textStyle,
      textExtStyle,
      transOnly,
      transOrder = "original-first",
      wrapOriginal,
      originalTextStyle,
    } = this.#rule;

    const needsRefresh =
      appliedRule.apiSlug !== apiSlug ||
      appliedRule.fromLang !== fromLang ||
      appliedRule.toLang !== toLang ||
      appliedRule.hasRichText !== hasRichText ||
      appliedRule.terms !== terms ||
      appliedRule.aiTerms !== aiTerms ||
      (this.#termEntries.length > 0 && appliedRule.termsStyle !== termsStyle) ||
      appliedRule.splitParagraph !== splitParagraph ||
      (splitParagraph === OPT_SPLIT_PARAGRAPH_TEXTLENGTH &&
        appliedRule.splitLength !== splitLength);

    // 需要重新翻译
    if (needsRefresh) {
      Object.assign(appliedRule, {
        apiSlug,
        fromLang,
        toLang,
        hasRichText,
        terms,
        aiTerms,
        termsStyle,
        splitParagraph,
        splitLength,
        textStyle,
        textExtStyle,
        transOnly,
        transOrder,
        wrapOriginal,
        originalTextStyle,
      });
      this.#refreshNode(node); // 会自动应用新样式
      return;
    }

    // 样式规则或附加样式过时
    if (
      appliedRule.textStyle !== textStyle ||
      appliedRule.textExtStyle !== textExtStyle
    ) {
      const oldStyle = appliedRule.textStyle;
      const oldExtStyle = appliedRule.textExtStyle;
      appliedRule.textStyle = textStyle;
      appliedRule.textExtStyle = textExtStyle;
      this.#updateStyle(node, oldStyle, textStyle, oldExtStyle);
    }

    if (appliedRule.wrapOriginal !== wrapOriginal) {
      appliedRule.wrapOriginal = wrapOriginal;
      if (anchor) {
        this.#withViewportAnchor(() => {
          this.#updateOriginalWrapping(node, wrapOriginal, originalTextStyle);
        });
      } else {
        this.#updateOriginalWrapping(node, wrapOriginal, originalTextStyle);
      }
    }

    if (appliedRule.originalTextStyle !== originalTextStyle) {
      const oldStyle = appliedRule.originalTextStyle;
      appliedRule.originalTextStyle = originalTextStyle;
      this.#updateOriginalStyle(node, oldStyle, originalTextStyle);
    }

    // 文本顺序规则过时
    if (appliedRule.transOrder !== transOrder) {
      appliedRule.transOrder = transOrder;
      this.#updateTransOrder(node, transOrder, { anchor });
    }

    // 切换原文显示
    if (appliedRule.transOnly !== transOnly) {
      appliedRule.transOnly = transOnly;
      this.#toggleTranslationOnly(node, transOnly, { anchor });
    }
  }

  #syncAllTranslatedNodes() {
    this.#pruneDisconnectedNodes();
    const hosts = new Set();
    this.#rootNodes.forEach((root) => {
      root
        .querySelectorAll(`.${Translator.KISS_CLASS.warpper}`)
        .forEach((wrapper) => {
          const host = wrapper.parentElement;
          if (host && this.#processedNodes.has(host)) {
            hosts.add(host);
          }
        });
    });
    if (!hosts.size) return;
    this.#withViewportAnchor(() => {
      hosts.forEach((host) => this.#performSyncNode(host, { anchor: false }));
    });
  }

  // 停止监听，重置参数
  #resetOptions() {
    this.#restoreAllInterruptedPlainTextPres();
    this.#cancelTranslationUpdates();
    this.#ioFlush?.cancel?.();
    this.#ioPending?.clear?.();
    this.#debouncedFindShadowRoot?.cancel?.();
    this.#rescanQueue = new Set();
    this.#isQueueProcessing = false;
    // 停止/重扫会清理实例状态，语言检测中的按住任务必须立即过期
    this.#holdGeneration += 1;
    this.#removeShadowRootListener();

    this.#io.disconnect();
    this.#mo.disconnect();
    this.#viewNodes.clear();
    this.#rootNodes.clear();
    this.#observedNodes = new WeakSet();
    this.#translationNodes = new WeakMap();
    this.#processedNodes = new WeakMap();
    this.#plainTextPreprocessingNodes = new WeakSet();
    this.#plainTextPreStates.clear();
    this.#ignoredMutationTargets = new WeakMap();
    this.#io = this.#createIntersectionObserver();
  }

  // 开启鼠标悬停翻译
  #enableMouseHover() {
    if (this.#mouseHoverEnabled) return;
    this.#mouseHoverEnabled = true;
    this.#setting.mouseHoverSetting.useMouseHover = true;

    if (this.#shouldUseOriginalHoverBubble() && this.#transOnlyRevertTarget) {
      this.#clearTransOnlyRevertTimer();
      this.#hideOriginalTemporarily(this.#transOnlyRevertTarget);
    }

    document.addEventListener("mousemove", this.#boundMouseMoveHandler);
    const {
      mouseHoverKey = [],
      mouseHoverKey2 = [],
      mouseHoverKeyHold = false,
      mouseHoverKey2Hold = false,
    } = this.#setting.mouseHoverSetting;
    const hasMouseHold = mouseHoverKeyHold || mouseHoverKey2Hold;
    if (hasMouseHold) {
      this.#registerMouseHoldHandler();
    }
    if (
      mouseHoverKey.length === 0 &&
      mouseHoverKey2.length === 0 &&
      !hasMouseHold
    ) {
      // 没有任何触发方式时，鼠标悬停即直接翻译
      return;
    }
    const hasPrimaryShortcut = mouseHoverKey.length > 0;
    const hasAltShortcut = mouseHoverKey2.length > 0;
    this.#removeKeydownHandler = hasPrimaryShortcut
      ? shortcutRegister(mouseHoverKey, this.#boundKeyDownHandler)
      : undefined;
    const isSameShortcut =
      hasPrimaryShortcut &&
      hasAltShortcut &&
      mouseHoverKey.length === mouseHoverKey2.length &&
      mouseHoverKey.every((key, idx) => key === mouseHoverKey2[idx]);
    this.#removeKeydownHandler2 =
      hasAltShortcut && !isSameShortcut
        ? shortcutRegister(mouseHoverKey2, this.#boundKeyDownHandler)
        : undefined;
  }

  // 禁用鼠标悬停翻译
  #disableMouseHover() {
    if (!this.#mouseHoverEnabled) return;
    this.#mouseHoverEnabled = false;
    this.#setting.mouseHoverSetting.useMouseHover = false;
    this.#hoveredNode = null;
    this.#dmm?.cancel?.();
    this.#hideHoverBubble();

    document.removeEventListener("mousemove", this.#boundMouseMoveHandler);
    this.#removeKeydownHandler?.();
    this.#removeKeydownHandler2?.();
    this.#removeMouseHoldHandlers?.();
    this.#cancelMouseHold();
    // 关闭鼠标悬停翻译时同样废弃语言检测中的按住任务
    this.#holdGeneration += 1;
    this.#holdUnitsCache = new WeakMap();
  }

  #enableTransOnlyRevert() {
    if (this.#transOnlyRevertEnabled) return;
    this.#transOnlyRevertEnabled = true;

    this.#boundTransOnlyMouseOver = (e) => {
      const target = e.composedPath?.()[0] || e.target;
      const wrapper = target?.closest?.(`.${Translator.KISS_CLASS.warpper}`);
      if (this.#shouldUseOriginalHoverBubble()) {
        if (wrapper && this.#canShowOriginalInHoverBubble(wrapper)) {
          this.#hoveredNode = wrapper;
          this.#hoverPointer = { x: e.clientX || 0, y: e.clientY || 0 };
          this.#scheduleOriginalHoverBubble(wrapper);
        }
        return;
      }

      if (wrapper) {
        const data = this.#translationNodes.get(wrapper);
        if (!data || !data.isHide) return;
        if (this.#transOnlyRevertTarget === wrapper) return;

        this.#clearTransOnlyRevertTimer();
        const parsedDelay = parseFloat(this.#rule.transOnlyRevertDelay);
        const delay = Number.isFinite(parsedDelay)
          ? Math.max(0, parsedDelay)
          : 0.5;
        this.#transOnlyRevertTimer = setTimeout(() => {
          this.#transOnlyRevertTimer = null;
          if (
            !wrapper.isConnected ||
            !this.#transOnlyRevertEnabled ||
            !this.#enabled ||
            this.#rule.transOnly !== "true"
          ) {
            return;
          }
          const currentData = this.#translationNodes.get(wrapper);
          if (!currentData?.isHide) return;
          this.#showOriginalTemporarily(wrapper, currentData);
        }, delay * 1000);
        return;
      }

      if (this.#transOnlyRevertTarget) {
        const data = this.#translationNodes.get(this.#transOnlyRevertTarget);
        if (data) {
          const origNodes = data.nodes || [];
          for (const node of origNodes) {
            if (node === target || node.contains?.(target)) return;
          }
        }
      }
    };

    this.#boundTransOnlyMouseOut = (e) => {
      if (this.#shouldUseOriginalHoverBubble()) {
        const related = e.relatedTarget;
        if (
          related &&
          this.#hoverBubbleNode &&
          (related === this.#hoverBubbleNode ||
            this.#hoverBubbleNode.contains(related))
        ) {
          return;
        }
        this.#clearHoverOriginalTimer();
        if (
          this.#hoveredNode?.classList?.contains(Translator.KISS_CLASS.warpper)
        ) {
          this.#hoveredNode = null;
        }
        if (this.#hoverBubbleNode) this.#scheduleHideHoverBubble();
        return;
      }

      const target = e.composedPath?.()[0] || e.target;
      if (!this.#transOnlyRevertTarget) {
        const wrapper = target?.closest?.(`.${Translator.KISS_CLASS.warpper}`);
        if (wrapper) this.#clearTransOnlyRevertTimer();
        return;
      }

      const wrapper = this.#transOnlyRevertTarget;
      const related = e.relatedTarget;
      const data = this.#translationNodes.get(wrapper);
      const isWithinRevertTarget = (candidate) => {
        if (!candidate) return false;
        if (candidate === wrapper || wrapper.contains(candidate)) return true;
        if (!data) return false;
        if (
          data.originalWrapper &&
          (candidate === data.originalWrapper ||
            data.originalWrapper.contains?.(candidate))
        ) {
          return true;
        }
        const origNodes = data.nodes || [];
        for (const node of origNodes) {
          if (node === candidate || node.contains?.(candidate)) return true;
        }
        return false;
      };

      if (isWithinRevertTarget(related)) return;

      const root = wrapper.getRootNode?.();
      if (
        typeof ShadowRoot !== "undefined" &&
        root instanceof ShadowRoot &&
        typeof root.elementFromPoint === "function" &&
        Number.isFinite(e.clientX) &&
        Number.isFinite(e.clientY)
      ) {
        let isRetargetedHost = related === root.host;
        if (!isRetargetedHost && related) {
          let ancestorRoot = root.host?.getRootNode?.();
          while (ancestorRoot instanceof ShadowRoot) {
            if (related === ancestorRoot.host) {
              isRetargetedHost = true;
              break;
            }
            ancestorRoot = ancestorRoot.host?.getRootNode?.();
          }
        }
        if (isRetargetedHost) {
          const hit = root.elementFromPoint(e.clientX, e.clientY);
          if (isWithinRevertTarget(hit)) return;
        }
      }

      this.#clearTransOnlyRevertTimer();
      this.#hideOriginalTemporarily(wrapper);
    };

    document.addEventListener("mouseover", this.#boundTransOnlyMouseOver);
    document.addEventListener("mouseout", this.#boundTransOnlyMouseOut);
  }

  #disableTransOnlyRevert() {
    if (!this.#transOnlyRevertEnabled) return;
    this.#transOnlyRevertEnabled = false;

    this.#clearTransOnlyRevertTimer();
    if (this.#transOnlyRevertTarget) {
      this.#hideOriginalTemporarily(this.#transOnlyRevertTarget);
    }

    document.removeEventListener("mouseover", this.#boundTransOnlyMouseOver);
    document.removeEventListener("mouseout", this.#boundTransOnlyMouseOut);
    this.#boundTransOnlyMouseOver = null;
    this.#boundTransOnlyMouseOut = null;
  }

  #clearTransOnlyRevertTimer() {
    if (this.#transOnlyRevertTimer) {
      clearTimeout(this.#transOnlyRevertTimer);
      this.#transOnlyRevertTimer = null;
    }
  }

  #showOriginalTemporarily(wrapper, data) {
    this.#withViewportAnchor(() => {
      this.#restoreOriginal(wrapper, data);
      const inner = wrapper.querySelector(
        `:scope > .${Translator.KISS_CLASS.inner}`
      );
      if (inner) inner.style.display = "none";
      const br = wrapper.querySelector(":scope > br");
      if (br) br.hidden = true;
    });
    this.#transOnlyRevertTarget = wrapper;
  }

  #hideOriginalTemporarily(wrapper) {
    const data = this.#translationNodes.get(wrapper);
    if (!data || data.isHide !== true || this.#rule.transOnly !== "true") {
      const inner = wrapper?.querySelector?.(
        `:scope > .${Translator.KISS_CLASS.inner}`
      );
      if (inner) inner.style.display = "";
      if (this.#transOnlyRevertTarget === wrapper) {
        this.#transOnlyRevertTarget = null;
      }
      return;
    }
    this.#withViewportAnchor(() => {
      this.#removeOriginal(data, wrapper);
      const inner = wrapper.querySelector(
        `:scope > .${Translator.KISS_CLASS.inner}`
      );
      if (inner) inner.style.display = "";
    });
    this.#transOnlyRevertTarget = null;
  }

  // 注入JS/CSS
  #initInjector() {
    if (this.#isJsInjected) {
      return;
    }
    this.#isJsInjected = true;

    try {
      const { injectCss } = this.#rule;
      injectCss && sendBgMsg(MSG_INJECT_CSS, injectCss);
    } catch (err) {
      kissLog("inject js", err);
    }
  }

  // 移除JS/CSS
  #removeInjector() {
    document
      .querySelectorAll(`[data-source^="${INJECT_SOURCE_PREFIX}"]`)
      ?.forEach((el) => el.remove());
  }

  // 切换鼠标悬停翻译
  toggleMouseHover() {
    this.#mouseHoverEnabled
      ? this.#disableMouseHover()
      : this.#enableMouseHover();
  }

  // 开启翻译
  enable() {
    if (this.#enabled || this.#editorPaused) return;
    this.#enabled = true;
    this.#rule.transOpen = "true";
    this.#runId++;

    if (this.#isInitialized) {
      if (this.#transAllnow) {
        this.rescan();
      } else {
        this.#reIOViewNodes();
      }
    } else {
      this.#init();
    }

    if (this.#rule.transTitle === "true") {
      this.#translateTitle();
    }

    this.#reportsToolbarIcon && sendBgMsg(MSG_UPDATE_ICON, true);
  }

  // 翻译页面标题
  async #translateTitle() {
    if (isMissingRequiredApiKey(this.#apiSetting)) return;
    const runId = this.#runId;
    const docInfo = getDocInfo();
    const originalTitle = docInfo?.title;
    if (!originalTitle) return;

    try {
      let deLang = "";
      const { fromLang = "auto", toLang } = this.#rule;
      const {
        langDetector,
        skipLangs = [],
        translateVariants = true,
      } = this.#setting;
      if (fromLang === "auto") {
        deLang = await tryDetectLang(originalTitle, langDetector);
        if (runId !== this.#runId || this.#editorPaused) return;
        if (
          deLang &&
          (isSameTranslationLanguage(deLang, toLang, translateVariants) ||
            skipLangs.includes(deLang))
        ) {
          return;
        }
      }

      const { trText, isSame } = await this.#translateFetch(
        originalTitle,
        deLang
      );
      if (runId !== this.#runId || this.#editorPaused) return;
      if (!trText || isSame) return;
      // SPA 路由在翻译期间更改了标题时，不再回写旧页面译文
      if (document.title !== originalTitle) return;

      this.#docInfo.title = originalTitle;
      this.#translatedTitle = trText;
      document.title = trText;
    } catch (err) {
      kissLog("translate title", err);
    }
  }

  #restoreTranslatedTitle() {
    if (
      this.#docInfo.title &&
      this.#translatedTitle &&
      document.title === this.#translatedTitle
    ) {
      document.title = this.#docInfo.title;
    }
    this.#docInfo.title = "";
    this.#translatedTitle = null;
  }

  // 中止本实例这一轮翻译请求，并换一个信号给下一轮。
  // 请求池和批队列还服务划词、输入框和字幕，不能在这里清空。
  #cancelOwnRequests() {
    this.#requestAbortController.abort();
    this.#requestAbortController = new AbortController();
  }

  // 关闭翻译
  disable() {
    this.#clearTransOnlyRevertTimer();
    this.#transOnlyRevertTarget = null;
    if (!this.#enabled) return;
    this.#enabled = false;
    this.#rule.transOpen = "false";
    this.#runId++;
    // 关闭翻译时立即废弃语言检测中的按住任务
    this.#holdGeneration += 1;

    this.#restoreAllInterruptedPlainTextPres();
    this.#cleanupAllNodes();
    this.#cancelOwnRequests();
    this.#restoreTranslatedTitle();

    this.#reportsToolbarIcon && sendBgMsg(MSG_UPDATE_ICON, false);
  }

  // 重新扫描页面。
  // preInit 默认开启时，全文翻译从未打开也会先完成初始化，SPA 事件同样进到这里。
  // 无论当前是否正在翻译，都只取消本实例的请求。
  rescan() {
    if (!this.#isInitialized || this.#editorPaused) return;
    this.#clearTransOnlyRevertTimer();
    this.#transOnlyRevertTarget = null;
    this.#runId++;
    this.#cleanupAllNodes();
    this.#resetOptions();
    this.#cancelOwnRequests();

    // 重新初始化
    this.#init();
  }

  /**
   * 黑名单暂停本页网页翻译和观察。
   * 无论全文翻译是否开启，都要递增本翻译器的 runId / 按住代次并清理单段悬停译文与在途请求；
   * 仅在原本已开启全文翻译时还原标题和工具栏图标，不清空共享请求池。
   */
  pausePage() {
    if (this.#pagePaused || this.#editorPaused) return;
    this.#pagePaused = true;
    this.#hideHoverBubble();
    this.#clearPageErrorBanner();
    this.#clearTransOnlyRevertTimer();
    this.#transOnlyRevertTarget = null;
    const wasEnabled = this.#enabled;
    this.#enabled = false;
    this.#rule.transOpen = "false";
    this.#runId++;
    this.#holdGeneration += 1;
    this.#restoreAllInterruptedPlainTextPres();
    this.#cleanupAllNodes();
    if (wasEnabled) {
      this.#restoreTranslatedTitle();
      this.#reportsToolbarIcon && sendBgMsg(MSG_UPDATE_ICON, false);
    }
    this.#dmm?.cancel?.();
    this.#cancelOwnRequests();
    this.#resetOptions();
  }

  /** 黑名单结束且本页应继续翻译。重新观察，不走 enable/rescan。 */
  continuePage() {
    if (this.#editorPaused) return;
    this.#pagePaused = false;
    if (this.#enabled) return;
    this.#enabled = true;
    this.#rule.transOpen = "true";
    this.#runId++;
    this.#init();
    this.#syncTransOnlyRevert();
    if (this.#rule.transTitle === "true") {
      this.#translateTitle();
    }
    this.#reportsToolbarIcon && sendBgMsg(MSG_UPDATE_ICON, true);
  }

  /** 黑名单结束但本页保持关闭。只解除暂停标记，不重新扫描。 */
  resumePage() {
    this.#pagePaused = false;
  }

  /**
   * Switch the saved model on the active engine without replacing the API entry.
   * Later translation requests read this same in-memory catalog.
   */
  updateApiModel(apiSlug, model) {
    if (!apiSlug || typeof model !== "string") return false;
    const apis = Array.isArray(this.#setting.transApis)
      ? this.#setting.transApis
      : [];
    const index = apis.findIndex((api) => api?.apiSlug === apiSlug);
    if (index < 0) return false;
    const nextApis = apis.map((api, apiIndex) =>
      apiIndex === index ? { ...api, model } : api
    );
    this.#setting = { ...this.#setting, transApis: nextApis };
    this.#apisMap = createApisMap(nextApis);
    return true;
  }

  // 快速切换译文呈现样式
  toggleStyle(targetStyle) {
    const currentStyle = this.#rule.textStyle;
    let nextStyle;
    if (targetStyle && targetStyle !== OPT_STYLE_NONE) {
      if (currentStyle === targetStyle) {
        this.#lastActiveTextStyle = currentStyle;
        nextStyle = OPT_STYLE_NONE;
      } else {
        this.#lastActiveTextStyle = targetStyle;
        nextStyle = targetStyle;
      }
    } else if (targetStyle === OPT_STYLE_NONE) {
      if (currentStyle && currentStyle !== OPT_STYLE_NONE) {
        this.#lastActiveTextStyle = currentStyle;
      }
      nextStyle = OPT_STYLE_NONE;
    } else if (currentStyle && currentStyle !== OPT_STYLE_NONE) {
      this.#lastActiveTextStyle = currentStyle;
      nextStyle = OPT_STYLE_NONE;
    } else {
      nextStyle = this.#lastActiveTextStyle || OPT_STYLE_FUZZY;
    }
    this.updateRule({ textStyle: nextStyle });
  }

  // 切换划词翻译
  toggleTransbox() {
    this.#setting.tranboxSetting.transOpen =
      !this.#setting.tranboxSetting.transOpen;
  }

  // 切换输入框翻译
  toggleInputTranslate() {
    this.#setting.inputRule.transOpen = !this.#setting.inputRule.transOpen;
  }

  // 停止运行
  stop({ preserveInjector = false } = {}) {
    if (this.#boundDomReadyHandler) {
      document.removeEventListener(
        "DOMContentLoaded",
        this.#boundDomReadyHandler
      );
      this.#boundDomReadyHandler = null;
    }
    this.#hideHoverBubble();
    this.#clearPageErrorBanner();
    this.#clearTransOnlyRevertTimer();
    this.#transOnlyRevertTarget = null;
    const wasEnabled = this.#enabled;
    this.#enabled = false;
    this.#rule.transOpen = "false";
    this.#runId++;
    this.#holdGeneration += 1;
    this.#restoreAllInterruptedPlainTextPres();
    this.#cleanupAllNodes();
    this.#cancelOwnRequests();
    if (wasEnabled) {
      this.#restoreTranslatedTitle();
      this.#reportsToolbarIcon && sendBgMsg(MSG_UPDATE_ICON, false);
    }
    this.#dmm?.cancel?.();
    this.#resetOptions();
    this.#disableMouseHover();
    this.#disableTransOnlyRevert();
    this.#shadowRoots.clear();
    // 编辑暂停会复用本实例；保留样式，避免恢复时重复执行初始化 JS。
    if (!preserveInjector) {
      this.#removeInjector();
      if (this.#textSheet && document?.adoptedStyleSheets) {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
          (sheet) => sheet !== this.#textSheet
        );
      }
      document.getElementById(`${APP_LCNAME}-text-styles`)?.remove();
    }
    this.#isInitialized = false;
  }

  updateSetting(setting) {
    const prevCustomStyles = this.#setting.customStyles;
    const prevMouseHoverSetting = this.#setting.mouseHoverSetting;

    this.#setting = { ...Translator.DEFAULT_OPTIONS, ...setting };
    if (!this.#setting.mouseHoverSetting) {
      this.#setting.mouseHoverSetting = {
        ...(Translator.DEFAULT_OPTIONS.mouseHoverSetting || {}),
      };
    }

    this.#apisMap = createApisMap(this.#setting.transApis);
    this.#placeholderCache = null;

    if (
      JSON.stringify(prevCustomStyles || []) !==
      JSON.stringify(this.#setting.customStyles || [])
    ) {
      const oldTextClass = this.#textClass;
      const oldTextSheet = this.#textSheet;
      this.#createTextStyles();
      this.#syncShadowRootStyleSheets(oldTextSheet, this.#textSheet);
      this.#syncRenderedStyleClasses(oldTextClass, this.#textClass);
    }

    const mouseHoverChanged =
      JSON.stringify(prevMouseHoverSetting || {}) !==
      JSON.stringify(this.#setting.mouseHoverSetting || {});
    if (this.#setting.mouseHoverSetting.useMouseHover) {
      if (this.#mouseHoverEnabled && mouseHoverChanged) {
        this.#disableMouseHover();
        this.#enableMouseHover();
      } else if (!this.#mouseHoverEnabled) {
        this.#enableMouseHover();
      }
    } else {
      this.#disableMouseHover();
    }

    this.#syncTransOnlyRevert();
  }

  // 更新规则
  updateRule(newRule) {
    if (newRule.textStyle && newRule.textStyle !== OPT_STYLE_NONE) {
      this.#lastActiveTextStyle = newRule.textStyle;
    }
    let hasChanged = false;
    let needsRescan = false;
    let needsRetranslate = false;
    const oldTransAllnow = this.#transAllnow;
    const oldRootMargin = this.#rootMargin;
    for (const key in newRule) {
      if (
        Object.prototype.hasOwnProperty.call(this.#rule, key) &&
        this.#rule[key] !== newRule[key]
      ) {
        this.#rule[key] = newRule[key];
        if (
          key === "autoScan" ||
          key === "selector" ||
          key === "ignoreSelector" ||
          key === "keepSelector" ||
          key === "blockSelector" ||
          key === "hasShadowroot" ||
          key === "rootsSelector" ||
          key === "scanAll" ||
          key === "isPlainText"
        ) {
          needsRescan = true;
        } else if (
          key === "apiSlug" ||
          key === "fromLang" ||
          key === "toLang" ||
          key === "hasRichText" ||
          key === "terms" ||
          key === "aiTerms" ||
          key === "termsStyle" ||
          key === "splitParagraph" ||
          key === "splitLength"
        ) {
          needsRetranslate = true;
          hasChanged = true;
        } else {
          hasChanged = true;
        }
      }
    }

    // 配置变更时清空正则与选择器缓存
    this.#placeholderCache = null;
    this.#ignoreSelectorCache = null;
    this.#blockSelectorInvalid = false;

    // terms 变更时重新解析术语：updateRule 可能由扩展/Popup 在运行期推送新规则，
    // 必须同步刷新 #termEntries 与 #combinedTermsRegex，否则术语停留在构造时的旧值
    // （历史缺陷：只有 #rule.terms 被覆盖，解析状态不更新导致新术语静默不生效）。
    // 用 hasOwnProperty 判定（与上方 3991 行一致）：显式传 terms: undefined 不触发重解析，
    // 避免把解析状态置位到 undefined 派生值。
    if (Object.prototype.hasOwnProperty.call(newRule, "terms")) {
      this.#parseTerms(this.#rule.terms);
    }

    // aiTerms 变更时同步刷新 #glossary：与 #terms 同类的运行时不对称缺陷——
    // 构造后运行期更新规则里的 AI 术语若不同步重解析，glossary 会停留构造时旧值，
    // 导致 AI 翻译静默不生效。这里与 terms 分支并列，保持两者解析状态一致。
    if (Object.prototype.hasOwnProperty.call(newRule, "aiTerms")) {
      this.#glossary = parseAITerms(this.#rule.aiTerms);
    }

    // 暂停期间只记下规则。重扫会清空共享请求池，等 continuePage 再观察。
    if (this.#pagePaused) return;

    const needsTriggerRescan =
      this.#enabled &&
      (oldTransAllnow !== this.#transAllnow ||
        String(oldRootMargin) !== String(this.#rootMargin));

    if (
      needsRescan ||
      needsTriggerRescan ||
      (this.#enabled && this.#transAllnow && needsRetranslate)
    ) {
      this.rescan();
      this.#syncTransOnlyRevert();
      return;
    }

    if (hasChanged) {
      if (this.#enabled && this.#transAllnow) {
        this.#syncAllTranslatedNodes();
      } else {
        this.#reIOViewNodes();
      }
      this.#syncTransOnlyRevert();
    }
  }

  #syncTransOnlyRevert() {
    if (this.#editorPaused) {
      this.#disableTransOnlyRevert();
      return;
    }
    // 退出气泡模式或关闭“隐藏原文”时，清理仍在等待或显示的原文气泡。
    if (!this.#shouldUseOriginalHoverBubble()) {
      this.#clearHoverOriginalTimer();
      if (
        this.#hoverBubbleTarget?.classList?.contains(
          Translator.KISS_CLASS.warpper
        )
      ) {
        this.#hideHoverBubble();
      }
    }

    const shouldEnable =
      this.#rule.transOnly === "true" && this.#rule.transOnlyRevert === "true";
    if (shouldEnable && !this.#transOnlyRevertEnabled) {
      this.#enableTransOnlyRevert();
    } else if (!shouldEnable && this.#transOnlyRevertEnabled) {
      this.#disableTransOnlyRevert();
    }
  }

  get setting() {
    return { ...this.#setting };
  }

  get rule() {
    return { ...this.#rule };
  }
}
