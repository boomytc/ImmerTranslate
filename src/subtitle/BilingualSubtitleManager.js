import { logger } from "../libs/log.js";
import { truncateWords, throttle } from "../libs/utils.js";
import { decodeHTMLEntities } from "../libs/html.js";
import { parseMathInText } from "../libs/mathParse.js";
import { apiTranslate } from "../apis/index.js";
import { resolveApiPromptSettings } from "../config/prompt.js";
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * 使用 DOM API 构造拖拽手柄图标，避免 innerHTML 触发 Trusted Types CSP 拦截（如 X.com）。
 */
function createDragHandleIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 12 16");
  svg.setAttribute("width", "10");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  const dots = [
    [3.5, 3],
    [8.5, 3],
    [3.5, 8],
    [8.5, 8],
    [3.5, 13],
    [8.5, 13],
  ];
  for (const [cx, cy] of dots) {
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", String(cx));
    circle.setAttribute("cy", String(cy));
    circle.setAttribute("r", "1.2");
    svg.appendChild(circle);
  }
  return svg;
}

/**
 * 默认的 YouTube 播放器布局适配器。
 * 未传入自定义 layoutAdapter 时保持与现有 YouTube 播放器完全一致的行为。
 */
const DEFAULT_LAYOUT_ADAPTER = {
  getMountContainer(videoEl) {
    return videoEl?.parentElement?.parentElement || null;
  },
  getPlayerRoot(videoEl, mountContainer) {
    return videoEl?.closest?.(".html5-video-player") || mountContainer || null;
  },
  getControlBarOffset(playerRoot) {
    const controlBar = playerRoot?.querySelector?.(".ytp-left-controls");
    const height = controlBar
      ? parseFloat(getComputedStyle(controlBar).height) || 0
      : 0;
    const isHidden = Boolean(playerRoot?.classList?.contains("ytp-autohide"));
    return { isHidden, height };
  },
  observeControlBar(playerRoot, onChange) {
    if (!playerRoot || typeof MutationObserver !== "function") return null;
    const observer = new MutationObserver(() => onChange());
    observer.observe(playerRoot, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  },
  getContainerZIndex() {
    return null;
  },
};

function resolveLayoutAdapter(adapter) {
  if (!adapter || typeof adapter !== "object") {
    return DEFAULT_LAYOUT_ADAPTER;
  }
  return {
    getMountContainer:
      adapter.getMountContainer !== undefined
        ? adapter.getMountContainer
        : DEFAULT_LAYOUT_ADAPTER.getMountContainer,
    getPlayerRoot:
      adapter.getPlayerRoot !== undefined
        ? adapter.getPlayerRoot
        : DEFAULT_LAYOUT_ADAPTER.getPlayerRoot,
    getControlBarOffset:
      adapter.getControlBarOffset !== undefined
        ? adapter.getControlBarOffset
        : DEFAULT_LAYOUT_ADAPTER.getControlBarOffset,
    observeControlBar:
      adapter.observeControlBar !== undefined
        ? adapter.observeControlBar
        : DEFAULT_LAYOUT_ADAPTER.observeControlBar,
    getContainerZIndex:
      typeof adapter.getContainerZIndex === "function"
        ? adapter.getContainerZIndex
        : adapter.containerZIndex != null
          ? () => adapter.containerZIndex
          : DEFAULT_LAYOUT_ADAPTER.getContainerZIndex,
  };
}

/**
 * @class BilingualSubtitleManager
 * @description 负责控制在网页原生视频播放器上悬浮渲染双语字幕，以及对字幕进行预翻译缓存管理的核心逻辑类
 */
export class BilingualSubtitleManager {
  // --- 私有成员变量 ---
  #videoEl; // 当前绑定的 HTMLVideoElement 播放器实例
  #formattedSubtitles = []; // 已经分句整理好的全部字幕数组
  #layoutAdapter = DEFAULT_LAYOUT_ADAPTER; // 播放器容器与控制栏布局适配器
  #containerEl = null; // 最外层悬浮字幕容器 (kiss-caption-container) DOM 引用
  #captionWindowEl = null; // 悬浮字幕窗口的内部 DOM 引用
  #originLineEl = null; // 复用的原文 <p> 节点，流式更新时仅改 textContent
  #transLineEl = null; // 复用的译文 <p> 节点
  #paperEl = null; // 悬浮字幕外层背景画布 DOM 引用
  #isDragging = false;
  #started = false;
  #destroyed = false;
  #currentSubtitleIndex = -1; // 当前正在显示的字幕在数组中的索引，-1 代表无字幕显示
  #setting = {}; // 全局设置项副本
  #isAdPlaying = false; // 当前视频是否正在播放广告
  #throttledTriggerTranslations; // 预翻译请求防抖节流函数
  #seekSyncRafId = null; // 控制进度 seek 完毕后强制同步的 requestAnimationFrame ID
  #translationSessionId = 0; // 当前翻译会话版本 ID，用于防竞态过滤过期异步请求
  #abortController = null; // 用于在实例销毁时中止所有尚未返回的网络请求
  #inflightSubtitles = new Map(); // 当前实例拥有的在途翻译字幕对象 -> { runToken, abortController }
  #cleanupControlBarObserver = null; // 清理播放器控制栏显隐监听
  #playerResizeObserver = null; // 监听播放器尺寸/全屏变化的 ResizeObserver
  #cleanupFullscreenListener = null; // 清理全屏切换时的层级与位置同步监听
  #cleanupDragging = null; // 清理字幕拖拽事件与 document 捕获监听
  #syncPaperBottomAfterDrag = null; // 拖拽结束后按当前控制条状态修正字幕位置
  #syncPaperPosition = null; // 按当前播放器尺寸和控制条状态重算字幕位置
  #applyExternalPositionRatio = null;
  #lastNotifiedSubtitleKey = null; // 上一次通知给上层 onActiveSubtitleChange 的字幕标识
  #lastPaperVisible = false; // 上一次渲染时字幕画布是否可见
  #lastPaperHeight = 0; // 上一次渲染时字幕画布高度（用于流式更新时仅在高度变化才重算位置）

  /**
   * @param {object} options
   * @param {HTMLVideoElement} options.videoEl - 原生网页 video 节点
   * @param {Array<object>} [options.formattedSubtitles=[]] - 标准字幕数据列表（支持后续增量更新）
   * @param {object} [options.setting={}] - 配置对象（可选包含 layoutAdapter）
   * @param {object} [options.layoutAdapter] - 可选的播放器布局适配器，缺省沿用 YouTube 默认适配
   */
  constructor({
    videoEl,
    formattedSubtitles = [],
    setting = {},
    layoutAdapter,
  }) {
    this.#setting = setting || {};
    this.#videoEl = videoEl;
    this.#formattedSubtitles = Array.isArray(formattedSubtitles)
      ? formattedSubtitles
      : [];
    this.#layoutAdapter = resolveLayoutAdapter(
      layoutAdapter ?? this.#setting.layoutAdapter
    );
    this.#abortController = new AbortController();

    // 绑定事件上下文，确保回调中 this 指向本管理实例
    this.onTimeUpdate = this.onTimeUpdate.bind(this);
    this.onSeeking = this.onSeeking.bind(this);
    this.onSeek = this.onSeek.bind(this);

    // 对预翻译机制进行节流控制，以 (setting.throttleTrans 缺省 30秒) 为步长触发，防止频繁向服务端发送翻译请求
    this.#throttledTriggerTranslations = throttle(
      this.#triggerTranslations.bind(this),
      (this.#setting.throttleTrans ?? 30) * 1000
    );
  }

  /**
   * 启动字幕显示及监听流程。
   * 支持初始字幕为空的场景（如 HLS 分片或 textTracks 增量到达），先挂载隐藏窗口并监听播放事件。
   */
  start() {
    if (this.#destroyed || this.#started) {
      return;
    }
    if (!this.#videoEl) {
      logger.warn("Bilingual Subtitles: No video element provided.");
      return;
    }

    logger.info("Bilingual Subtitle Manager: Starting...");
    if (!this.#createCaptionWindow()) {
      return;
    }
    this.#started = true;
    this.#attachEventListeners(); // 2. 绑定视频播放事件
    this.onTimeUpdate(); // 3. 触发一次初始化同步渲染
  }

  #releaseInflightSubtitles() {
    for (const [subtitle, entry] of this.#inflightSubtitles.entries()) {
      entry?.abortController?.abort();
      subtitle.isTranslating = false;
    }
    this.#inflightSubtitles.clear();
  }

  /**
   * 中止指定字幕条目的在途翻译（例如 chunk 整块提交或降级替换掉旧流式句时）。
   *
   * @param {Array<object>} subtitles 需要中止在途翻译的字幕对象数组。
   * @returns {void}
   */
  cancelSubtitles(subtitles) {
    if (!subtitles?.length) return;
    for (const subtitle of subtitles) {
      if (!subtitle) continue;
      const entry = this.#inflightSubtitles.get(subtitle);
      if (entry) {
        this.#inflightSubtitles.delete(subtitle);
        entry.abortController?.abort();
      }
      subtitle.isTranslating = false;
    }
  }

  /**
   * 销毁当前实例，全面清理 DOM 元素、未决请求、事件监听以及轮询定时器，防止内存泄漏
   */
  destroy() {
    if (this.#destroyed) return;
    logger.info("Bilingual Subtitle Manager: Destroying...");
    this.#destroyed = true;
    this.#started = false;
    this.#translationSessionId += 1; // 递增会话 ID，使当前在途的异步请求回调全部失效
    this.#abortController?.abort(); // 中止未返回的底层请求
    this.#abortController = null;
    this.#releaseInflightSubtitles();
    this.#removeEventListeners(); // 解绑视频播放监听
    this.#cleanupDragging?.();
    this.#cleanupDragging = null;
    this.#throttledTriggerTranslations?.cancel(); // 取消节流触发器
    if (this.#seekSyncRafId !== null) {
      cancelAnimationFrame(this.#seekSyncRafId);
      this.#seekSyncRafId = null;
    }
    // 移除字幕渲染容器（外层 kiss-caption-container）
    this.#containerEl?.remove();
    this.#containerEl = null;
    // 释放观察器与适配器清理函数
    this.#cleanupControlBarObserver?.();
    this.#cleanupControlBarObserver = null;
    this.#playerResizeObserver?.disconnect();
    this.#playerResizeObserver = null;
    this.#cleanupFullscreenListener?.();
    this.#cleanupFullscreenListener = null;
    this.#syncPaperBottomAfterDrag = null;
    this.#syncPaperPosition = null;
    this.#applyExternalPositionRatio = null;
    this.#lastNotifiedSubtitleKey = null;
    this.#lastPaperVisible = false;
    this.#lastPaperHeight = 0;
    this.#captionWindowEl = null;
    this.#originLineEl = null;
    this.#transLineEl = null;
    this.#paperEl = null;
    this.#isDragging = false;
    this.#currentSubtitleIndex = -1;
    this.#formattedSubtitles = [];
  }

  /**
   * 检测当前字幕容器是否仍然挂载在页面 DOM 中（用于全屏或 SPA 容器重建后自愈）。
   *
   * @returns {boolean}
   */
  isMounted() {
    return Boolean(
      this.#started && !this.#destroyed && this.#containerEl?.isConnected
    );
  }

  /**
   * 更新当前是否处于广告播放阶段
   * 在广告播放时会隐藏我们的双语字幕，广告结束自动恢复
   */
  setIsAdPlaying(isPlaying) {
    this.#isAdPlaying = isPlaying;
    if (!this.#destroyed && this.#started) {
      this.onTimeUpdate();
    }
  }

  #syncContainerZIndex(mountContainer) {
    if (!this.#containerEl) return;
    const nextZIndex = this.#layoutAdapter.getContainerZIndex?.(mountContainer);
    const nextZIndexStr = nextZIndex != null ? String(nextZIndex) : "";
    if (this.#containerEl.style.zIndex !== nextZIndexStr) {
      this.#containerEl.style.zIndex = nextZIndexStr;
    }
  }

  /**
   * 监听播放器底部控制栏的显示状态与尺寸变化。
   * 字幕贴近底部时，控制条弹出需要临时上浮，控制条隐退后回到用户确认的基础位置。
   *
   * @param {HTMLElement} mountContainer 字幕挂载容器，用作默认播放器根节点的兜底。
   */
  #observePlayerControlBar(mountContainer) {
    const player =
      this.#layoutAdapter.getPlayerRoot?.(this.#videoEl, mountContainer) ||
      mountContainer;
    if (!player) return;

    const getControlBarOffset = () => {
      const offset = this.#layoutAdapter.getControlBarOffset?.(player) || {};
      const rawHeight = Number(offset.height);
      return {
        isHidden: Boolean(offset.isHidden),
        height: Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 0,
      };
    };

    const configuredRatio = Number(this.#setting.positionRatio);
    let currentPositionRatio =
      Number.isFinite(configuredRatio) &&
      configuredRatio >= 0 &&
      configuredRatio <= 1
        ? configuredRatio
        : 0.05;

    const clampBaseBottom = (bottom) => {
      const playerHeight = player.clientHeight;
      const captionHeight = this.#paperEl?.offsetHeight || 0;
      const maxBottom = Math.max(0, playerHeight - captionHeight);
      return Math.min(Math.max(0, bottom), maxBottom);
    };

    let lastControlBarHiddenState = null;
    let lastControlBarHeight = null;

    const syncPaperElBottom = ({ force = false } = {}) => {
      if (!this.#paperEl) return;
      const { isHidden, height: controlBarHeight } = getControlBarOffset();
      if (
        !force &&
        isHidden === lastControlBarHiddenState &&
        controlBarHeight === lastControlBarHeight
      ) {
        return;
      }
      lastControlBarHiddenState = isHidden;
      lastControlBarHeight = controlBarHeight;

      const baseBottom = clampBaseBottom(
        player.clientHeight * currentPositionRatio
      );

      const shouldFloatAboveControlBar = baseBottom < controlBarHeight + 12;
      const bottom = clampBaseBottom(
        !isHidden && shouldFloatAboveControlBar
          ? controlBarHeight + 12
          : baseBottom
      );

      this.#paperEl.style.bottom = `${bottom}px`;
    };

    this.#syncPaperBottomAfterDrag = (draggedBottom) => {
      const playerHeight = player.clientHeight;
      const clampedDraggedBottom = clampBaseBottom(draggedBottom);

      if (playerHeight > 0) {
        currentPositionRatio = Number(
          Math.min(1, Math.max(0, clampedDraggedBottom / playerHeight)).toFixed(
            4
          )
        );
        this.#setting.positionRatio = currentPositionRatio;
        this.#setting.onSubtitlePositionChange?.(currentPositionRatio);
      }

      syncPaperElBottom({ force: true });
    };
    this.#syncPaperPosition = () => syncPaperElBottom({ force: true });
    this.#applyExternalPositionRatio = (ratio) => {
      const next = Number(ratio);
      if (Number.isFinite(next) && next >= 0 && next <= 1) {
        currentPositionRatio = next;
        syncPaperElBottom({ force: true });
      }
    };

    syncPaperElBottom({ force: true });

    const cleanupControlBarObserver = this.#layoutAdapter.observeControlBar?.(
      player,
      () => syncPaperElBottom()
    );
    if (typeof cleanupControlBarObserver === "function") {
      this.#cleanupControlBarObserver = cleanupControlBarObserver;
    }

    if (typeof ResizeObserver === "function") {
      const resizeObserver = new ResizeObserver(() => {
        this.#syncContainerZIndex(mountContainer);
        syncPaperElBottom({ force: true });
      });
      resizeObserver.observe(player);
      this.#playerResizeObserver = resizeObserver;
    }

    if (
      this.#layoutAdapter.getContainerZIndex !==
      DEFAULT_LAYOUT_ADAPTER.getContainerZIndex
    ) {
      const handleFullscreenChange = () => {
        if (this.#destroyed) return;
        this.#syncContainerZIndex(mountContainer);
        syncPaperElBottom({ force: true });
      };
      document.addEventListener("fullscreenchange", handleFullscreenChange);
      document.addEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange
      );
      this.#cleanupFullscreenListener = () => {
        document.removeEventListener(
          "fullscreenchange",
          handleFullscreenChange
        );
        document.removeEventListener(
          "webkitfullscreenchange",
          handleFullscreenChange
        );
      };
    }
  }

  /**
   * 创建用于渲染双语字幕的 DOM 层次结构，并附加拖拽和交互隔离监听器
   *
   * @returns {boolean} 是否成功挂载到播放器容器
   */
  #createCaptionWindow() {
    // 寻找到当前平台对应的视频包裹容器节点，未找到时不创建残留节点
    const videoContainer = this.#layoutAdapter.getMountContainer?.(
      this.#videoEl
    );
    if (!videoContainer) {
      logger.warn("could not find videoContainer");
      return false;
    }

    // 1. 最外层全屏透明容器，用于做拖拽的边界范围
    const container = document.createElement("div");
    container.className = `kiss-caption-container notranslate`;
    Object.assign(container.style, {
      position: "absolute",
      width: "100%",
      height: "100%",
      left: "0",
      top: "0",
      pointerEvents: "none", // 允许穿透，不阻碍原生播放器点击
    });
    this.#containerEl = container;
    this.#syncContainerZIndex(videoContainer);

    // 2. 字幕承载背景板 (paper)
    const paper = document.createElement("div");
    paper.className = `kiss-caption-paper`;
    Object.assign(paper.style, {
      position: "absolute",
      width: "80%",
      left: "50%",
      transform: "translateX(-50%)",
      textAlign: "center",
      containerType: "inline-size",
      zIndex: "50",
      pointerEvents: "none",
      transition: "bottom 200ms cubic-bezier(0.22, 1, 0.36, 1)",
      display: "none", // 缺省隐藏，有字幕时显示
    });
    this.#paperEl = paper;

    // 3. 字幕文字展示窗口（文字区保留原生划词选择，拖拽交由左侧手柄）
    const windowWrap = document.createElement("div");
    Object.assign(windowWrap.style, {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      maxWidth: "100%",
      pointerEvents: "auto",
    });

    const dragHandle = document.createElement("button");
    dragHandle.type = "button";
    dragHandle.setAttribute("aria-label", "Drag subtitles");
    Object.assign(dragHandle.style, {
      position: "absolute",
      left: "-24px",
      top: "50%",
      transform: "translateY(-50%)",
      width: "18px",
      height: "28px",
      padding: "0",
      border: "0",
      borderRadius: "6px",
      background: "rgba(16, 19, 24, 0.65)",
      color: "rgba(255, 255, 255, 0.85)",
      cursor: "grab",
      opacity: "0",
      transition: "opacity 140ms ease-out",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "auto",
    });
    dragHandle.appendChild(createDragHandleIcon());

    const stopEventPropagation = (event) => {
      event.stopPropagation();
    };
    // 阻断字幕窗口及手柄的 click/mousedown/pointerdown 向播放器冒泡，避免误触播放/暂停；
    // 不拦截 mouseup/dblclick 且不调用 preventDefault，保留划词选区与划词查词。
    windowWrap.addEventListener("click", stopEventPropagation);
    windowWrap.addEventListener("mousedown", stopEventPropagation);
    windowWrap.addEventListener("pointerdown", stopEventPropagation);
    dragHandle.addEventListener("dblclick", stopEventPropagation);

    windowWrap.addEventListener("mouseenter", () => {
      dragHandle.style.opacity = "0.95";
    });
    windowWrap.addEventListener("mouseleave", () => {
      if (!this.#isDragging) dragHandle.style.opacity = "0";
    });

    this.#captionWindowEl = document.createElement("div");
    this.#captionWindowEl.className = `kiss-caption-window`;
    this.#captionWindowEl.style.cssText = this.#setting.windowStyle;
    this.#captionWindowEl.style.pointerEvents = "auto";
    this.#captionWindowEl.style.userSelect = "text";
    this.#captionWindowEl.style.cursor = "text";
    this.#captionWindowEl.style.opacity = "1";

    const originEl = document.createElement("p");
    originEl.style.cssText = this.#setting.originStyle;
    originEl.style.margin = "0";
    this.#originLineEl = originEl;

    const transEl = document.createElement("p");
    transEl.style.cssText = this.#setting.translationStyle;
    transEl.style.margin = "0";
    this.#transLineEl = transEl;

    windowWrap.append(dragHandle, this.#captionWindowEl);
    this.#paperEl.appendChild(windowWrap);
    container.appendChild(this.#paperEl);

    // 仅当挂载容器为默认静态定位时设置 relative，避免破坏已有 absolute/fixed/sticky 布局
    const computedPosition = getComputedStyle(videoContainer).position;
    if (!computedPosition || computedPosition === "static") {
      videoContainer.style.position = "relative";
    }
    videoContainer.appendChild(container);

    // 4. 仅通过手柄启动拖拽，保证字幕文本可直接划词查词
    this.#cleanupDragging = this.#enableDragging(
      this.#paperEl,
      container,
      dragHandle,
      (draggedBottom) => this.#syncPaperBottomAfterDrag?.(draggedBottom)
    );

    // 5. 开启底部控制栏显隐与播放器尺寸监听
    this.#observePlayerControlBar(videoContainer);
    return true;
  }

  /**
   * 为指定的 DOM 元素实现垂直物理边界拖拽算法
   *
   * @param {HTMLElement} dragElement - 被移动的目标节点 (即 paperEl 背景板)
   * @param {HTMLElement} boundaryContainer - 拖拽的绝对视口容器 (限制其不滑出边界)
   * @param {HTMLElement} handleElement - 触发拖拽的鼠标把手区域 (即字面框区域本身)
   * @param {Function} dragEndCallback - 拖拽完成时的通知回调
   */
  #enableDragging(
    dragElement,
    boundaryContainer,
    handleElement,
    dragEndCallback
  ) {
    let isDragging = false;
    let hasDragged = false;
    let startY;
    let initialBottom;
    let dragElementHeight;

    const onDragStart = (e) => {
      e.stopPropagation();
      // 限制仅允许鼠标左键拖拽
      if (e.button !== 0) return;

      e.preventDefault();

      isDragging = true;
      this.#isDragging = true;
      hasDragged = false;
      dragElement.style.transition = "none";
      handleElement.style.cursor = "grabbing";
      startY = e.clientY;

      // 记录开始拖动时，字幕框底部与包裹容器底部的绝对间距数值 (bottom)
      initialBottom =
        boundaryContainer.getBoundingClientRect().bottom -
        dragElement.getBoundingClientRect().bottom;

      dragElementHeight = dragElement.offsetHeight;

      // 全局捕获鼠标事件，防止拖拽过快导致指针移出把手时拖拽中断
      document.addEventListener("mousemove", onDragMove, { capture: true });
      document.addEventListener("mouseup", onDragEnd, { capture: true });
    };

    const onDragMove = (e) => {
      if (!isDragging) return;

      e.preventDefault();

      const deltaY = e.clientY - startY; // 垂直位移差值
      let newBottom = initialBottom - deltaY;

      // 进行物理视口边界约束计算，防止将字幕框拉出视频范围之外
      const containerHeight = boundaryContainer.clientHeight;
      newBottom = Math.max(0, newBottom);
      newBottom = Math.min(containerHeight - dragElementHeight, newBottom);
      if (dragElementHeight > containerHeight) {
        newBottom = Math.max(0, newBottom);
      }

      hasDragged = true;
      dragElement.style.bottom = `${newBottom}px`;
    };

    const onDragEnd = (e) => {
      if (!isDragging) return;

      e.preventDefault();

      isDragging = false;
      this.#isDragging = false;
      dragElement.style.transition =
        "bottom 200ms cubic-bezier(0.22, 1, 0.36, 1)";
      handleElement.style.cursor = "grab";
      handleElement.style.opacity = "0";

      // 卸载全局移动监听，避免内存泄漏与事件漂移
      document.removeEventListener("mousemove", onDragMove, { capture: true });
      document.removeEventListener("mouseup", onDragEnd, { capture: true });

      if (hasDragged) {
        // 拖拽结束松手时若指针已移出把手，浏览器会在公共祖先派发一次 click，需吸收避免误暂停视频
        const suppressNextClick = (clickEvent) => {
          clickEvent.preventDefault();
          clickEvent.stopPropagation();
        };
        window.addEventListener("click", suppressNextClick, {
          capture: true,
          once: true,
        });
        setTimeout(() => {
          window.removeEventListener("click", suppressNextClick, {
            capture: true,
          });
        }, 0);

        if (dragEndCallback && typeof dragEndCallback === "function") {
          dragEndCallback(parseFloat(dragElement.style.bottom) || 0);
        }
      }
    };

    handleElement.addEventListener("mousedown", onDragStart);

    return () => {
      isDragging = false;
      handleElement.removeEventListener("mousedown", onDragStart);
      document.removeEventListener("mousemove", onDragMove, { capture: true });
      document.removeEventListener("mouseup", onDragEnd, { capture: true });
    };
  }

  /**
   * 绑定原生视频事件
   */
  #attachEventListeners() {
    this.#videoEl.addEventListener("timeupdate", this.onTimeUpdate);
    this.#videoEl.addEventListener("seeking", this.onSeeking);
    this.#videoEl.addEventListener("seeked", this.onSeek);
  }

  /**
   * 卸载原生视频事件
   */
  #removeEventListeners() {
    this.#videoEl?.removeEventListener("timeupdate", this.onTimeUpdate);
    this.#videoEl?.removeEventListener("seeking", this.onSeeking);
    this.#videoEl?.removeEventListener("seeked", this.onSeek);
  }

  /**
   * 视频播放进度时间点前进回调，促使更新字幕与预翻译抓取
   */
  onTimeUpdate() {
    if (this.#destroyed || !this.#started) return;
    this.#syncToCurrentTime();
  }

  /**
   * 视频正在被拖拽进度条过程中触发
   */
  onSeeking() {
    if (this.#destroyed || !this.#started) return;
    this.#throttledTriggerTranslations.cancel(); // 暂停预翻译，防止产生大量断续的无效预翻译网络请求
    // 拖动进度条后，旧播放位置的在途翻译已过期：递增会话并中止请求，避免过期回调覆盖新位置字幕。
    this.#translationSessionId += 1;
    this.#abortController?.abort();
    this.#abortController = new AbortController();
    this.#releaseInflightSubtitles();
    // 强制高亮展示对应处的字幕，且不在此触发翻译
    this.#syncToCurrentTime({ forceRender: true, triggerTranslations: false });
  }

  /**
   * 进度条拖动完毕，落定后触发
   */
  onSeek() {
    if (this.#destroyed || !this.#started) return;
    this.#throttledTriggerTranslations.cancel();
    // 拖动期间被中止的字幕请求不会走到自身 finally，这里统一解除标记，允许新位置重新翻译。
    this.#releaseInflightSubtitles();
    this.#syncToCurrentTime({ forceRender: true });
    this.#scheduleSeekSettledSync(); // 调度下一帧做一次确认位置同步
  }

  // 通过两轮 requestAnimationFrame 确认视频底层解码已经落定，执行再次字幕位置校正，防止偶发性的字幕延迟错位
  #scheduleSeekSettledSync() {
    if (typeof requestAnimationFrame !== "function") return;
    if (this.#seekSyncRafId !== null) {
      cancelAnimationFrame(this.#seekSyncRafId);
    }
    this.#seekSyncRafId = requestAnimationFrame(() => {
      this.#seekSyncRafId = requestAnimationFrame(() => {
        this.#seekSyncRafId = null;
        if (this.#destroyed || !this.#started) return;
        this.#syncToCurrentTime({ forceRender: true });
      });
    });
  }

  /**
   * 同步当前视频时间，计算出应当渲染的那条字幕块
   */
  #syncToCurrentTime({
    forceRender = false,
    triggerTranslations = true,
    forceTriggerTranslations = false,
  } = {}) {
    if (this.#destroyed || !this.#videoEl) return;
    const currentTimeMs = this.#videoEl.currentTime * 1000;
    const subtitleIndex = this.#findSubtitleIndexForTime(currentTimeMs);

    // 如果强制重绘，或者是当前计算出的字幕索引与窗口上展示的字幕行不匹配，执行重画 DOM
    if (forceRender || subtitleIndex !== this.#currentSubtitleIndex) {
      this.#currentSubtitleIndex = subtitleIndex;
      this.#updateCaptionDisplay(
        subtitleIndex !== -1 ? this.#formattedSubtitles[subtitleIndex] : null
      );
    }

    // 触发预翻译加载
    if (triggerTranslations) {
      // 将播放前瞻窗口同步给上层 provider，用于按需触发后续 AI 断句 chunk。
      // 这里跟随预翻译触发路径，避免 seeking 过程中产生无效的 AI 断句请求。
      this.#setting.onSubtitleTimeWindow?.({
        currentTimeMs,
        preTrans: this.#setting.preTrans ?? 90,
      });

      // 字幕尚未到达时不消耗节流首帧配额，避免后续首个 cue 到达后被延迟触发预翻译
      if (this.#formattedSubtitles.length > 0) {
        if (forceTriggerTranslations) {
          this.#triggerTranslations(currentTimeMs);
        } else {
          this.#throttledTriggerTranslations(currentTimeMs);
        }
      }
    }
  }

  /**
   * 根据时间（毫秒）查找对应的字幕索引。
   * 使用二分查找算法，复杂度为 O(log n)，替代原先 findIndex 的 O(n)，大幅降低了播放器 timeupdate 高频回调下的 CPU 耗能。
   *
   * @param {number} currentTimeMs - 视频当前播放的毫秒数
   * @returns {number} 匹配到的字幕元素在有序数组中的索引。-1 表示该时刻无任何字幕。
   */
  #findSubtitleIndexForTime(currentTimeMs) {
    const arr = this.#formattedSubtitles;
    const len = arr.length;
    if (len === 0 || !Number.isFinite(currentTimeMs)) return -1;

    // 快速边界截断，防止无谓的二分检索
    if (currentTimeMs < arr[0].start || currentTimeMs > arr[len - 1].end) {
      return -1;
    }

    let left = 0;
    let right = len - 1;
    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const sub = arr[mid];
      if (currentTimeMs >= sub.start && currentTimeMs <= sub.end) {
        return mid;
      } else if (currentTimeMs < sub.start) {
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }

    return -1;
  }

  #notifyActiveSubtitleChange(subtitle) {
    const nextKey = subtitle
      ? `${subtitle.start}:${subtitle.end}:${subtitle.text ?? ""}`
      : null;
    if (nextKey === this.#lastNotifiedSubtitleKey) return;
    this.#lastNotifiedSubtitleKey = nextKey;
    this.#setting.onActiveSubtitleChange?.(subtitle || null);
  }

  /**
   * 更新字幕展示 DOM 树
   *
   * @param {object | null} subtitle - 字幕条目对象，若为 null 则隐藏字幕窗口
   */
  #updateCaptionDisplay(subtitle) {
    if (!this.#paperEl || !this.#captionWindowEl) return;

    // 播放广告时隐去我们的双语字幕框，避免遮挡广告
    if (this.#isAdPlaying) {
      this.#paperEl.style.display = "none";
      this.#lastPaperVisible = false;
      this.#lastPaperHeight = 0;
      this.#notifyActiveSubtitleChange(null);
      this.#setting.onActiveSubtitleRender?.(null);
      return;
    }

    if (subtitle) {
      const originEl = this.#originLineEl || document.createElement("p");
      const transEl = this.#transLineEl || document.createElement("p");
      this.#originLineEl = originEl;
      this.#transLineEl = transEl;

      const originText = truncateWords(subtitle.text);
      const transText = subtitle._translateFailed
        ? ""
        : truncateWords(subtitle.translation);

      if (originEl.textContent !== originText) {
        originEl.textContent = originText;
      }
      if (transEl.textContent !== transText) {
        transEl.textContent = transText;
      }

      originEl.style.cssText = this.#setting.originStyle;
      originEl.style.margin = "0";
      transEl.style.cssText = this.#setting.translationStyle;
      transEl.style.margin = "0";

      const showOrigin = this.#setting.isBilingual || !transText;
      const desiredOrder = [];
      if (showOrigin && transText) {
        if (this.#setting.displayOrder === "translation-first") {
          transEl.style.marginBottom = "0.22em";
          desiredOrder.push(transEl, originEl);
        } else {
          originEl.style.marginBottom = "0.22em";
          desiredOrder.push(originEl, transEl);
        }
      } else if (transText) {
        desiredOrder.push(transEl);
      } else if (showOrigin) {
        desiredOrder.push(originEl);
      }

      const currentChildren = Array.from(this.#captionWindowEl.children);
      const sameOrder =
        currentChildren.length === desiredOrder.length &&
        currentChildren.every((child, index) => child === desiredOrder[index]);
      if (!sameOrder) {
        this.#captionWindowEl.replaceChildren(...desiredOrder);
      }

      this.#paperEl.style.display = "block";
      const currentHeight = this.#paperEl.offsetHeight;
      if (!this.#lastPaperVisible || currentHeight !== this.#lastPaperHeight) {
        this.#lastPaperVisible = true;
        this.#lastPaperHeight = currentHeight;
        this.#syncPaperPosition?.();
      }
      this.#notifyActiveSubtitleChange(subtitle);
      this.#setting.onActiveSubtitleRender?.({
        subtitle,
        originText,
        transText,
      });
    } else {
      this.#paperEl.style.display = "none";
      this.#lastPaperVisible = false;
      this.#lastPaperHeight = 0;
      this.#notifyActiveSubtitleChange(null);
      this.#setting.onActiveSubtitleRender?.(null);
    }
  }

  /**
   * 主动预测性翻译：提前翻译并缓存未来一定时间内 (preTrans 默认90秒) 视频将播放到的字幕
   *
   * @param {number} currentTimeMs - 当前视频播放毫秒
   */
  #triggerTranslations(currentTimeMs) {
    if (this.#destroyed || !Number.isFinite(currentTimeMs)) return;
    const { preTrans = 90 } = this.#setting;
    const endTimeMs = currentTimeMs + preTrans * 1000;
    const subs = this.#formattedSubtitles;
    if (!subs.length) return;

    // 使用二分法定位到当前播放时间对应的起始字幕索引，避免在长字幕列表中进行全量 for 检索
    let lo = 0,
      hi = subs.length - 1,
      startIdx = subs.length;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (subs[mid].end >= currentTimeMs) {
        startIdx = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    // 从当前索引开始往后扫描，将未来 90 秒内尚未发起翻译的字幕抛入异步队列执行翻译与缓存
    for (let i = startIdx; i < subs.length; i++) {
      const sub = subs[i];
      if (sub.start > endTimeMs) break; // 超出了预翻译时间窗口，退出扫描
      if ((!sub.translation || sub._isDraftTranslation) && !sub.isTranslating) {
        this.#translateAndStore(sub);
      }
    }
  }

  #needsRepairTranslation(subtitle) {
    return Boolean(subtitle?._translateFailed);
  }

  /**
   * 调用大模型或常规翻译 API 对单个字幕进行翻译，并将翻译成功的译文缓存到字幕对象上。
   *
   * @param {object} subtitle - 待翻译的目标字幕数据条目
   */
  async #translateAndStore(subtitle) {
    const sessionId = this.#translationSessionId;
    const sessionSignal = this.#abortController?.signal;
    if (this.#destroyed || !sessionSignal || sessionSignal.aborted) return;

    const subAbortController = new AbortController();
    const onSessionAbort = () => subAbortController.abort();
    sessionSignal?.addEventListener("abort", onSessionAbort, { once: true });

    const runToken = Symbol("subtitle-translate");
    const isCurrentRun = () =>
      sessionId === this.#translationSessionId &&
      !subAbortController.signal.aborted &&
      this.#inflightSubtitles.get(subtitle)?.runToken === runToken;

    const normalizeStreamText = (text) =>
      Array.isArray(text) ? text[0] || "" : text || "";

    const notifySubtitleDisplay = () => {
      const currentSubtitleIndexNow = this.#findSubtitleIndexForTime(
        this.#videoEl.currentTime * 1000
      );
      if (this.#formattedSubtitles[currentSubtitleIndexNow] === subtitle) {
        this.#updateCaptionDisplay(subtitle);
      }
    };

    const updateSubtitleTranslation = (
      translation,
      { isDraft = false } = {}
    ) => {
      if (!translation || !isCurrentRun()) return false;

      // 字幕以纯文本渲染，开启后将模型输出的行内 LaTeX 转成可读的 Unicode。
      const decoded = decodeHTMLEntities(translation);
      subtitle.translation = this.#setting.parseLatex
        ? parseMathInText(decoded)
        : decoded;
      subtitle._translateFailed = false;
      subtitle._isDraftTranslation = isDraft;
      notifySubtitleDisplay();
      return true;
    };

    this.#inflightSubtitles.set(subtitle, {
      runToken,
      abortController: subAbortController,
    });
    subtitle.isTranslating = true;
    let finalized = false;
    try {
      const {
        fromLang,
        toLang,
        apiSetting: rawApiSetting,
        docInfo,
        translateVariants = true,
        prompts,
      } = this.#setting;

      const apiSetting = resolveApiPromptSettings(
        rawApiSetting,
        prompts,
        this.#setting
      );

      const { trText } = await apiTranslate({
        text: subtitle.text,
        fromLang,
        toLang,
        apiSetting,
        docInfo,
        translateVariants,
        signal: subAbortController.signal,
        onStreamChunk: ({ text, isComplete }) => {
          // 字幕单句翻译的流式 chunk 只更新当前字幕对象，不改时间轴结构。
          updateSubtitleTranslation(normalizeStreamText(text), {
            isDraft: isComplete === false,
          });
        },
      });
      // 竞态校验：如翻译异步返回时会话 ID 已过时，丢弃结果防止脏数据覆盖
      if (!isCurrentRun()) return;
      if (updateSubtitleTranslation(trText, { isDraft: false })) {
        finalized = true;
      } else {
        subtitle._isDraftTranslation = false;
        if (subtitle.translation) {
          notifySubtitleDisplay();
          finalized = true;
        }
      }
    } catch (error) {
      if (!isCurrentRun()) return;
      if (error?.name === "AbortError") {
        finalized = true;
        return; // 属于 Abort 中止，静默退出
      }
      logger.info("Translation failed for:", subtitle.text, error);
      // 失败时静默保留原文，不再把工程报错文本印在视频画面上
      if (!subtitle.translation) {
        subtitle._translateFailed = true;
        this.#setting.onSubtitleError?.(error);
      }
      subtitle._isDraftTranslation = false;
      notifySubtitleDisplay();
      finalized = true;
    } finally {
      sessionSignal?.removeEventListener("abort", onSessionAbort);
      if (isCurrentRun()) {
        subtitle.isTranslating = false;
        if (!finalized && subtitle.translation) {
          subtitle._isDraftTranslation = false;
          notifySubtitleDisplay();
        }
        this.#inflightSubtitles.delete(subtitle);
      }
    }
  }

  /**
   * 当底层共享字幕数组发生合并、替换或重排时，重置索引并重新同步当前显示与预翻译。
   *
   * @param {object} [options]
   * @param {boolean} [options.forceTriggerTranslations=true]
   * @returns {void}
   */
  syncSubtitles({ forceTriggerTranslations = true } = {}) {
    if (this.#destroyed || !this.#started) return;
    // 共享同一个底层字幕数组引用，重置当前索引并触发一次强制重绘与预翻译同步。
    this.#currentSubtitleIndex = -1;
    this.#syncToCurrentTime({
      forceRender: true,
      forceTriggerTranslations,
    });
  }

  repairChunkTranslations(subtitles) {
    if (this.#destroyed || !this.#abortController) return;
    for (const subtitle of subtitles || []) {
      if (!this.#needsRepairTranslation(subtitle) || subtitle.isTranslating) {
        continue;
      }

      this.#translateAndStore(subtitle);
    }
  }

  // 更新配置项（含窗口与字体样式实时热更新）
  updateSetting(obj) {
    if (this.#destroyed) return;
    this.#setting = { ...this.#setting, ...obj };
    if (this.#captionWindowEl && obj && "windowStyle" in obj) {
      this.#captionWindowEl.style.cssText = this.#setting.windowStyle;
      this.#captionWindowEl.style.pointerEvents = "auto";
      this.#captionWindowEl.style.userSelect = "text";
      this.#captionWindowEl.style.cursor = "text";
      this.#captionWindowEl.style.opacity = "1";
    }
    const currentSubtitle =
      this.#formattedSubtitles[this.#currentSubtitleIndex];
    if (currentSubtitle) {
      this.#updateCaptionDisplay(currentSubtitle);
    }
    if (obj && "positionRatio" in obj) {
      this.#applyExternalPositionRatio?.(obj.positionRatio);
    }
  }
}
