import { logger } from "../libs/log.js";
import { apiSubtitle, apiSummarizeContext } from "../apis/index.js";
import { clearMsgHistory } from "../apis/history.js";
import { API_SPE_TYPES, MSG_SUBTITLE_DATA_X, newI18n } from "../config";
import { getDocInfo } from "../libs/docInfo.js";
import { LOCATION_CHANGE_EVENT } from "../libs/locationHook.js";
import { downloadBlobFile } from "../libs/utils.js";
import { BilingualSubtitleManager } from "./BilingualSubtitleManager.js";
import { buildBilingualVtt, normalizeSubtitleCues } from "./vtt.js";
import {
  mergeTimelineCuesInPlace,
  upsertProcessedSubtitles,
} from "./subtitleCueMerge.js";
import { isNonSpeechSegment } from "./subtitleTextClassification.js";
import { isSameLang } from "./youtubeCaptionTracks.js";
import { eventsToSubtitles } from "./youtubeAiSegmentation.js";
import {
  builtinSegment,
  formatSubtitles,
  getFromLang,
} from "./youtubeSubtitleProcessing.js";
import {
  SubtitleSourceRegistry,
  bootstrapFromPerformance,
  cuesToSubtitleEvents,
  extractMediaIdFromVideo,
  isValidTwimgUrl,
  loadDirectVttCues,
  loadHlsSubtitleTrack,
  selectPreferredSubtitleTrack,
} from "./xCaptionTracks.js";
import {
  XPlayerUi,
  createXLayoutAdapter,
  getFullscreenElement,
  resolveXPlayerContainer,
} from "./xPlayerUi.js";

/**
 * X.com (Twitter) 桌面端视频双语字幕提供者。
 * 负责多视频 SPA 发现与回收、单活翻译会话调度、HLS/VTT 完整轨与 TextTrack 增量兜底、
 * 原生字幕安全隐藏/恢复，以及与 BilingualSubtitleManager 的桥接。
 */

const X_STYLE_ELEMENT_ID = "immertranslate-x-subtitle-style";
const IMMER_FS_TRACK_FLAG = Symbol("immertranslateFullscreenTrack");
const MUTED_AUTOPLAY_DEBOUNCE_MS = 400;
const FAILED_TRACK_COOLDOWN_MS = 5000;
const NATIVE_CAPTION_SYNC_THROTTLE_MS = 350;
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;
const MAX_TWEET_DESCRIPTION_LEN = 500;
const KISS_EXTENSION_SELECTOR =
  ".kiss-caption-container, .kiss-subtitle-controls, .kiss-notification, #kiss-subtitle-menus";
const INTERACTIVE_DESCENDANT_SELECTOR =
  'button, svg, video, a, input, [role="slider"], [role="button"], [role="menuitem"], [role="switch"], [role="checkbox"], [tabindex]';

/**
 * 注入作用域限定样式，用于隐藏激活视频的原生 ::cue 及被标记的原生 React 字幕层。
 */
function ensureScopedCaptionStyle() {
  if (document.getElementById(X_STYLE_ELEMENT_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = X_STYLE_ELEMENT_ID;
  styleEl.textContent = [
    "video.kiss-x-hide-native-cue::cue {",
    "  opacity: 0 !important;",
    "  visibility: hidden !important;",
    "}",
    '[data-kiss-x-active="true"] [data-kiss-hidden-caption="1"] {',
    "  visibility: hidden !important;",
    "}",
  ].join("\n");
  (document.head || document.documentElement)?.appendChild(styleEl);
}

/**
 * 判断节点是否位于插件自身注入的 DOM 子树内。
 *
 * @param {Node|null} node 待检查节点。
 * @returns {boolean}
 */
function isKissExtensionNode(node) {
  const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  return Boolean(el?.closest?.(KISS_EXTENSION_SELECTOR));
}

/**
 * 判断一条 MutationRecord 是否完全由插件自身 DOM 变更产生。
 *
 * @param {MutationRecord} mutation DOM 变更记录。
 * @returns {boolean}
 */
function isKissOnlyMutation(mutation) {
  if (!mutation) return true;
  if (isKissExtensionNode(mutation.target)) return true;

  if (mutation.type === "childList") {
    const changedNodes = [...mutation.addedNodes, ...mutation.removedNodes];
    if (
      changedNodes.length > 0 &&
      changedNodes.every((node) => isKissExtensionNode(node))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * 检查节点在播放器容器边界内是否拥有交互式祖先元素，防止误隐藏按钮或菜单内的文字 span。
 * 忽略包裹 `<video>` 的播放器外层点击/键盘聚焦容器（如 React Native Web 的 `<div tabindex="0">`），
 * 避免将其误判为按钮从而阻止原生字幕隐藏。
 *
 * @param {HTMLElement} el 候选节点。
 * @param {HTMLElement} boundaryEl 播放器根节点边界（不含边界本身）。
 * @param {HTMLVideoElement|null} [videoEl=null] 当前视频元素，用于识别播放器外层聚焦容器。
 * @returns {boolean}
 */
function hasInteractiveAncestorWithin(el, boundaryEl, videoEl = null) {
  let parent = el?.parentElement || null;
  while (parent && parent !== boundaryEl) {
    if (
      parent.matches?.(INTERACTIVE_DESCENDANT_SELECTOR) &&
      !(videoEl && parent.contains?.(videoEl))
    ) {
      return true;
    }
    parent = parent.parentElement;
  }
  return false;
}

/**
 * 判断元素是否带有可见背景色（用于识别 X 原生字幕的深色胶囊背景包裹层）。
 *
 * @param {HTMLElement|null} el 目标节点。
 * @returns {boolean}
 */
function hasVisibleBackground(el) {
  if (!el || typeof getComputedStyle !== "function") return false;
  const bg = (getComputedStyle(el)?.backgroundColor || "").trim().toLowerCase();
  if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") {
    return false;
  }
  const rgbaMatch = bg.match(
    /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)$/
  );
  if (rgbaMatch && parseFloat(rgbaMatch[1]) <= 0.01) {
    return false;
  }
  return true;
}

/**
 * 判断节点是否带有 X 原生字幕已知的 data-testid 标记。
 *
 * @param {HTMLElement|null} el 目标节点。
 * @returns {boolean}
 */
function hasKnownCaptionTestId(el) {
  const testId = (el?.getAttribute?.("data-testid") || "").toLowerCase();
  return (
    testId === "caption" ||
    testId === "captions" ||
    testId === "videocaptions" ||
    testId.includes("caption")
  );
}

/**
 * 判断全屏元素是否为整页根节点（整页全屏不应把页面上所有无关视频提升为视频全屏优先级）。
 *
 * @param {Element|null} el 当前全屏节点。
 * @returns {boolean}
 */
function isPageRootFullscreenElement(el) {
  return Boolean(
    el && (el === document.documentElement || el === document.body)
  );
}

/**
 * 判断 `<video>` 是否位于弹窗/灯箱或视频全屏容器内。
 *
 * @param {HTMLVideoElement} videoEl 视频节点。
 * @returns {boolean}
 */
function isVideoInModalOrFullscreen(videoEl) {
  if (!videoEl) return false;
  const fsEl = getFullscreenElement();
  if (
    fsEl &&
    !isPageRootFullscreenElement(fsEl) &&
    (fsEl === videoEl || fsEl.contains?.(videoEl))
  ) {
    return true;
  }
  return Boolean(videoEl.closest?.('[role="dialog"], [aria-modal="true"]'));
}

/**
 * 判断当前页面是否为推文详情页。
 *
 * @returns {boolean}
 */
function isStatusDetailRoute() {
  return /\/status\/\d+/i.test(document.location?.pathname || "");
}

/**
 * 判断视频元素在当前视口中是否可见。
 *
 * @param {HTMLVideoElement} videoEl 视频节点。
 * @returns {boolean}
 */
function isVideoVisibleInViewport(videoEl) {
  if (!videoEl || !videoEl.isConnected) return false;
  const rect = videoEl.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
}

/**
 * 判断 TextTrack 是否属于字幕/隐藏式字幕轨道。
 *
 * @param {TextTrack} track 原生文本轨道。
 * @returns {boolean}
 */
function isCaptionTextTrack(track) {
  if (!track || track[IMMER_FS_TRACK_FLAG]) {
    return false;
  }
  return Boolean(track.kind === "subtitles" || track.kind === "captions");
}

/**
 * 检查 `<video>` 是否显式声明了带 `src` 的字幕 `<track>` 子节点。
 *
 * @param {HTMLVideoElement|null} videoEl 视频节点。
 * @returns {boolean}
 */
function hasExplicitCaptionTrackElement(videoEl) {
  const trackEls = videoEl?.querySelectorAll?.("track[src]");
  if (!trackEls || !trackEls.length) return false;
  for (const trackEl of trackEls) {
    const src = (trackEl.getAttribute?.("src") || trackEl.src || "").trim();
    if (!src) continue;
    const kind = (
      trackEl.getAttribute?.("kind") ||
      trackEl.kind ||
      "subtitles"
    ).toLowerCase();
    if (kind === "captions" || kind === "subtitles") {
      return true;
    }
  }
  return false;
}

/**
 * 提取视频所属推文正文并拼装为当前视频专属的 docInfo。
 *
 * @param {HTMLVideoElement} videoEl 视频节点。
 * @returns {object}
 */
function buildVideoDocInfo(videoEl) {
  const baseInfo = getDocInfo();
  try {
    const article = videoEl?.closest?.('article[data-testid="tweet"], article');
    const tweetText = article
      ?.querySelector?.('[data-testid="tweetText"]')
      ?.textContent?.trim()
      ?.replace(/\s+/g, " ")
      ?.slice(0, MAX_TWEET_DESCRIPTION_LEN);
    if (tweetText) {
      return {
        ...baseInfo,
        description: tweetText,
      };
    }
  } catch {
    // 忽略 DOM 查询异常
  }
  return baseInfo;
}

/**
 * 归一化文本用于安全匹配 X 原生 DOM 字幕节点。
 *
 * @param {string} text 原始文本。
 * @returns {string}
 */
function normalizeOverlayMatchText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 将 `TextTrack.cues` 快照提取为毫秒级原始 cue 数组。
 *
 * @param {TextTrack} track 原生 TextTrack。
 * @returns {Array<{start: number, end: number, text: string}>}
 */
function snapshotTextTrackCues(track) {
  const cues = [];
  const cueList = track?.cues;
  if (!cueList || !cueList.length) return cues;

  for (let i = 0; i < cueList.length; i += 1) {
    const cue = cueList[i];
    if (!cue || typeof cue.text !== "string") continue;
    const start = Math.round(Number(cue.startTime) * 1000);
    const end = Math.round(Number(cue.endTime) * 1000);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      continue;
    }
    cues.push({ start, end, text: cue.text });
  }
  return cues;
}

/**
 * 从单条 TextTrack 中提取标准化且过滤掉纯非语音片段的有效 cue 列表。
 *
 * @param {TextTrack|null} track 原生 TextTrack。
 * @returns {Array<{start: number, end: number, text: string}>}
 */
function extractNormalizedTrackCues(track) {
  if (!track?.cues?.length) return [];
  const rawCues = snapshotTextTrackCues(track);
  if (!rawCues.length) return [];
  return normalizeSubtitleCues(rawCues, { cleanText: true }).filter(
    (cue) => cue.text && !isNonSpeechSegment(cue.text)
  );
}

class XCaptionProvider {
  #setting = {};
  #defaultAutoTranslate = true;
  #hasRuntimeApiOverride = false;
  #i18n = () => "";

  // 有界字幕源注册表
  #registry = new SubtitleSourceRegistry();

  // 多视频绑定追踪
  #bindings = new WeakMap();
  #trackedVideos = new Set();

  // 单活翻译会话状态
  #activeVideoEl = null;
  #activeMediaKey = null;
  #activeSourceMode = "none"; // "none" | "hls" | "texttrack"
  #activeTrackKey = null;
  #currentActiveSubtitle = null;
  #loadedDirectVttUrls = new Set();
  #isInitialTrackLoading = false;
  #failedTrackCooldowns = new Map();
  #processingVersion = 0;
  #subtitleAbortController = null;
  #bootstrapAbortController = null;
  #hasRunBootstrap = false;
  #aiChunkScheduler = null;
  #managerInstance = null;

  // 当前活跃视频的字幕数据与进度
  #subtitles = [];
  #events = [];
  #flatEvents = [];
  #progressedNum = 0;
  #fromLang = "auto";
  #docInfo = {};

  // 全局观察器与调度状态
  #domObserver = null;
  #scanRafId = null;

  constructor(setting = {}) {
    this.#defaultAutoTranslate = setting.autoTranslate ?? true;
    this.#setting = {
      ...setting,
      autoTranslate: this.#defaultAutoTranslate,
      onSubtitlePositionChange: (positionRatio) => {
        this.#setting.positionRatio = positionRatio;
        setting.onSubtitlePositionChange?.(positionRatio);
      },
    };
    this.#i18n = newI18n(setting.uiLang || "zh");
  }

  #setProgressed(num) {
    this.#progressedNum = num;
    this.#updateActiveUiMenu();
  }

  /**
   * 启动 X.com 字幕拦截监听、多视频 DOM 发现、SPA 路由监听及冷启动资源补偿。
   *
   * @public
   */
  initialize() {
    ensureScopedCaptionStyle();

    window.addEventListener("message", this.#handleWindowMessage);
    window.addEventListener(LOCATION_CHANGE_EVENT, this.#handleRouteChange);
    window.addEventListener("popstate", this.#handleRouteChange);
    document.addEventListener("fullscreenchange", this.#handleFullscreenChange);
    document.addEventListener(
      "webkitfullscreenchange",
      this.#handleFullscreenChange
    );

    // 捕获阶段监听视频生命周期事件（SPA 动态视频无需逐个前置等待）
    document.addEventListener("play", this.#handleVideoPlayEvent, true);
    document.addEventListener("playing", this.#handleVideoPlayEvent, true);
    document.addEventListener(
      "loadedmetadata",
      this.#handleVideoMetaEvent,
      true
    );
    document.addEventListener("emptied", this.#handleVideoEmptiedEvent, true);
    document.addEventListener(
      "volumechange",
      this.#handleVideoVolumeEvent,
      true
    );

    const observeRoot = document.body || document.documentElement;
    if (observeRoot && typeof MutationObserver === "function") {
      this.#domObserver = new MutationObserver((mutations) => {
        if (mutations.some((mutation) => !isKissOnlyMutation(mutation))) {
          this.#scheduleVideoScan();
        }
      });
      this.#domObserver.observe(observeRoot, {
        childList: true,
        subtree: true,
      });
    }

    this.#scanVideos();
    this.#runPerformanceBootstrap();
  }

  #runPerformanceBootstrap() {
    if (
      this.#setting.enabled === false ||
      this.#hasRunBootstrap ||
      this.#bootstrapAbortController
    ) {
      return;
    }

    const controller = new AbortController();
    this.#bootstrapAbortController = controller;
    bootstrapFromPerformance(this.#registry, {
      signal: controller.signal,
      onMediaDiscovered: (result) => {
        if (this.#setting.enabled === false) return;
        this.#reconcileVideosForMedia(result?.mediaId || null);
      },
    })
      .then(() => {
        if (this.#bootstrapAbortController === controller) {
          this.#bootstrapAbortController = null;
        }
        if (controller.signal.aborted || this.#setting.enabled === false) {
          return;
        }
        this.#hasRunBootstrap = true;
        this.#tryFingerprintUpgradeAll();
      })
      .catch((err) => {
        if (this.#bootstrapAbortController === controller) {
          this.#bootstrapAbortController = null;
        }
        if (err?.name !== "AbortError") {
          logger.debug("X Provider: bootstrap error:", err);
        }
      });
  }

  #handleWindowMessage = (event) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const data = event.data;
    if (data?.type !== MSG_SUBTITLE_DATA_X) return;

    const { kind, url, response } = data;
    if (
      (kind !== "m3u8" && kind !== "vtt") ||
      typeof url !== "string" ||
      typeof response !== "string" ||
      !response ||
      response.length > MAX_PAYLOAD_BYTES ||
      !isValidTwimgUrl(url)
    ) {
      return;
    }

    if (kind === "m3u8") {
      const result = this.#registry.ingestM3u8(url, response);
      if (
        this.#setting.enabled !== false &&
        (result.hasSubtitles || result.hasClosedCaptions)
      ) {
        this.#reconcileVideosForMedia(result.mediaId);
      }
    } else {
      const result = this.#registry.ingestVtt(url, response);
      if (this.#setting.enabled === false) return;
      if (result.matched && result.mediaId) {
        this.#reconcileVideosForMedia(result.mediaId);
      } else {
        // 未归属 VTT 到达时，尝试为已有 TextTrack cues 的视频做指纹升级
        this.#tryFingerprintUpgradeAll();
      }
    }
  };

  #handleRouteChange = () => {
    this.#scheduleVideoScan();
  };

  #handleFullscreenChange = () => {
    const fsEl = getFullscreenElement();
    const isVideoContainerFs = Boolean(
      fsEl && !isPageRootFullscreenElement(fsEl)
    );
    const fsVideos = isVideoContainerFs
      ? fsEl.tagName === "VIDEO"
        ? [fsEl]
        : Array.from(fsEl.querySelectorAll?.("video") || [])
      : [];
    const fsVideoSet = new Set(fsVideos);

    // 无论进入、退出还是直接切换全屏，都清理非原生全屏 <video> 的兜底轨并恢复隐藏类
    for (const videoEl of Array.from(this.#trackedVideos)) {
      const binding = this.#bindings.get(videoEl);
      if (videoEl !== fsEl && binding) {
        this.#clearNativeVideoFullscreenTrack(binding);
        if (binding.nativeHiddenActive) {
          binding.videoEl?.classList?.add("kiss-x-hide-native-cue");
        }
      }
      if (videoEl.isConnected && !fsVideoSet.has(videoEl)) {
        this.#refreshBindingIdentity(videoEl);
      }
    }

    if (fsVideos.length > 0) {
      for (const fsVideo of fsVideos) {
        this.#trackVideo(fsVideo);
        this.#refreshBindingIdentity(fsVideo);
      }

      const primaryVideo =
        fsVideos.find((video) => video === this.#activeVideoEl) ||
        fsVideos.find((video) => !video.paused) ||
        (fsVideos.length === 1 ? fsVideos[0] : null);

      if (primaryVideo) {
        const binding = this.#bindings.get(primaryVideo);
        this.#maybeScheduleActivation(primaryVideo);
        if (
          binding &&
          this.#activeVideoEl === primaryVideo &&
          this.#managerInstance
        ) {
          this.#syncNativeVideoFullscreenCue(
            binding,
            binding.lastRenderedSubtitle
          );
        }
      }
    }

    this.#scheduleVideoScan();
  };

  #handleVideoPlayEvent = (event) => {
    const videoEl = event.target;
    if (!(videoEl instanceof HTMLVideoElement)) return;
    this.#trackVideo(videoEl);
    this.#refreshBindingIdentity(videoEl);
    this.#maybeScheduleActivation(videoEl);
  };

  #handleVideoMetaEvent = (event) => {
    const videoEl = event.target;
    if (!(videoEl instanceof HTMLVideoElement)) return;
    this.#trackVideo(videoEl);
    this.#refreshBindingIdentity(videoEl);
  };

  #handleVideoEmptiedEvent = (event) => {
    const videoEl = event.target;
    if (!(videoEl instanceof HTMLVideoElement)) return;
    const binding = this.#bindings.get(videoEl);
    if (!binding) return;

    const nextMediaId = extractMediaIdFromVideo(videoEl);
    if (nextMediaId && binding.mediaId && nextMediaId !== binding.mediaId) {
      this.#resetVideoBinding(binding, { nextMediaId });
      return;
    }

    // 同视频 MSE 码率切换或缓冲重建触发的 emptied：保留用户覆盖与 UI，仅清空瞬态 liveCues
    binding.liveCues = [];
  };

  #handleVideoVolumeEvent = (event) => {
    const videoEl = event.target;
    if (!(videoEl instanceof HTMLVideoElement)) return;
    if (!videoEl.paused && !videoEl.muted && videoEl.volume > 0) {
      this.#trackVideo(videoEl);
      this.#maybeScheduleActivation(videoEl);
    }
  };

  #scheduleVideoScan() {
    if (this.#scanRafId !== null) return;
    this.#scanRafId = requestAnimationFrame(() => {
      this.#scanRafId = null;
      this.#scanVideos();
    });
  }

  #scanVideos() {
    // 1. 清理已经从 DOM 卸载的视频节点，防止监听器和覆盖层泄漏
    for (const videoEl of Array.from(this.#trackedVideos)) {
      if (!videoEl.isConnected) {
        this.#cleanupDisconnectedVideo(videoEl);
      }
    }

    // 2. 发现页面中的新视频节点并刷新已有绑定
    const videos = document.querySelectorAll("video");
    for (const videoEl of videos) {
      this.#trackVideo(videoEl);
      this.#refreshBindingIdentity(videoEl);
    }
  }

  #trackVideo(videoEl) {
    if (!videoEl || !videoEl.isConnected) return null;
    const existing = this.#bindings.get(videoEl);
    if (existing) {
      return existing;
    }

    const binding = {
      videoEl,
      playerEl: resolveXPlayerContainer(videoEl),
      mediaId: extractMediaIdFromVideo(videoEl),
      sourceMode: "none",
      unassignedVttMatch: null,
      unassignedMasterMatch: null,
      ui: null,
      userAutoTranslateOverride: null,
      savedTrackModes: new Map(),
      trackModeMutationDepth: 0,
      nativeHiddenActive: false,
      hiddenCaptionNodes: new Set(),
      cleanupNativeCaptionSync: null,
      cleanupTrackListeners: null,
      trackedTextTracks: new Map(),
      activeTextTrack: null,
      liveCues: [],
      liveFromLang: "auto",
      sameLangNotifiedKey: null,
      degradedHlsTrackKey: null,
      autoplayTimer: null,
      fsFallbackTrack: null,
      lastFsCueKey: null,
      lastRenderedSubtitle: null,
      hasTranslationError: false,
      translationErrorReason: "",
    };

    this.#bindings.set(videoEl, binding);
    this.#trackedVideos.add(videoEl);
    this.#attachTextTrackMonitors(binding, { ingestInitialCues: false });
    this.#evaluateCaptionAvailability(binding);
    if (binding.sourceMode !== "hls") {
      if (binding.liveCues.length > 0) {
        this.#tryFingerprintUpgrade(binding);
      } else {
        const primaryTrack = this.#selectPrimaryCaptionTextTrack(binding);
        if (primaryTrack?.cues?.length > 0) {
          this.#handleTextTrackCues(binding, primaryTrack);
        }
      }
    }
    return binding;
  }

  #refreshBindingIdentity(videoEl) {
    const binding = this.#bindings.get(videoEl);
    if (!binding) return;

    const nextPlayerEl = resolveXPlayerContainer(videoEl);
    const nextMediaId = extractMediaIdFromVideo(videoEl);

    // 检测 React DOM 复用（mediaId 发生变化）
    if (nextMediaId && binding.mediaId && nextMediaId !== binding.mediaId) {
      this.#resetVideoBinding(binding, { nextMediaId });
      return;
    }

    if (!binding.mediaId && nextMediaId) {
      binding.mediaId = nextMediaId;
    }

    if (nextPlayerEl && nextPlayerEl !== binding.playerEl) {
      const isActiveVideo = this.#activeVideoEl === videoEl;
      const hadManager = isActiveVideo && Boolean(this.#managerInstance);
      const oldPlayerEl = binding.playerEl;

      // 清理旧播放器容器上的原生字幕隐藏标记与监听
      oldPlayerEl?.removeAttribute?.("data-kiss-x-active");
      for (const node of binding.hiddenCaptionNodes) {
        node?.removeAttribute?.("data-kiss-hidden-caption");
      }
      binding.hiddenCaptionNodes.clear();
      binding.cleanupNativeCaptionSync?.();
      binding.cleanupNativeCaptionSync = null;

      if (hadManager) {
        // 仅重建新容器上的渲染管理器，复用已有 #subtitles 与译文缓存
        this.#managerInstance.destroy();
        this.#managerInstance = null;
      }

      const hadUi = Boolean(binding.ui);
      binding.ui?.destroy();
      binding.ui = null;
      binding.playerEl = nextPlayerEl;
      if (hadUi) {
        this.#ensureUiForBinding(binding);
      }

      if (hadManager && this.#subtitles.length > 0) {
        this.#startManager(binding, { silent: true });
      } else if (isActiveVideo && binding.nativeHiddenActive) {
        this.#activateNativeCaptionHiding(binding);
      }
    } else {
      // 全屏或 React 重渲染期间容器引用未变但覆盖层被移出时，自动自愈重挂
      if (
        this.#activeVideoEl === videoEl &&
        this.#managerInstance &&
        !this.#managerInstance.isMounted() &&
        this.#subtitles.length > 0
      ) {
        this.#managerInstance.destroy();
        this.#managerInstance = null;
        this.#startManager(binding, { silent: true });
      }
      if (nextPlayerEl && nextPlayerEl === binding.playerEl) {
        binding.ui?.syncButtonVisibility();
      }
    }

    this.#evaluateCaptionAvailability(binding);
  }

  #resetVideoBinding(binding, { nextMediaId = null } = {}) {
    if (!binding) return;

    this.#clearAutoplayTimer(binding);

    if (this.#activeVideoEl === binding.videoEl) {
      this.#deactivateActiveVideo();
    }

    this.#restoreNativeCaptions(binding);
    binding.ui?.destroy();
    binding.ui = null;

    binding.playerEl = resolveXPlayerContainer(binding.videoEl);
    binding.mediaId = nextMediaId;
    binding.sourceMode = "none";
    binding.unassignedVttMatch = null;
    binding.unassignedMasterMatch = null;
    binding.userAutoTranslateOverride = null;
    binding.activeTextTrack = null;
    binding.liveCues = [];
    binding.liveFromLang = "auto";
    binding.sameLangNotifiedKey = null;
    binding.degradedHlsTrackKey = null;
    binding.lastFsCueKey = null;
    binding.hasTranslationError = false;
    binding.translationErrorReason = "";

    this.#evaluateCaptionAvailability(binding);
  }

  #cleanupDisconnectedVideo(videoEl) {
    const binding = this.#bindings.get(videoEl);
    this.#trackedVideos.delete(videoEl);
    if (!binding) return;

    this.#clearAutoplayTimer(binding);

    if (this.#activeVideoEl === videoEl) {
      this.#deactivateActiveVideo();
    }

    this.#restoreNativeCaptions(binding);
    binding.cleanupTrackListeners?.();
    binding.cleanupTrackListeners = null;
    binding.trackedTextTracks.clear();
    binding.activeTextTrack = null;
    binding.ui?.destroy();
    binding.ui = null;
    this.#bindings.delete(videoEl);
  }

  #clearAutoplayTimer(binding) {
    if (binding?.autoplayTimer != null) {
      clearTimeout(binding.autoplayTimer);
      binding.autoplayTimer = null;
    }
  }

  #selectPrimaryCaptionTextTrack(binding) {
    const textTracks = binding?.videoEl?.textTracks;
    if (!textTracks || !textTracks.length) {
      if (binding) binding.activeTextTrack = null;
      return null;
    }

    const captionTracks = [];
    for (let i = 0; i < textTracks.length; i += 1) {
      const track = textTracks[i];
      if (isCaptionTextTrack(track)) {
        captionTracks.push(track);
      }
    }

    if (!captionTracks.length) {
      binding.activeTextTrack = null;
      return null;
    }

    const showingTracks = captionTracks.filter(
      (track) => track.mode === "showing"
    );
    let selected = null;
    if (showingTracks.length > 0) {
      selected =
        showingTracks.find((track) => track.cues?.length > 0) ||
        showingTracks[0];
    }

    if (!selected) {
      const hiddenTracks = captionTracks.filter(
        (track) => track.mode === "hidden"
      );
      if (
        binding.activeTextTrack &&
        hiddenTracks.includes(binding.activeTextTrack) &&
        binding.savedTrackModes.get(binding.activeTextTrack) === "showing"
      ) {
        selected = binding.activeTextTrack;
      } else {
        const hiddenWithCues = hiddenTracks.filter(
          (track) => track.cues?.length > 0
        );
        if (hiddenWithCues.length > 0) {
          selected = hiddenWithCues.includes(binding.activeTextTrack)
            ? binding.activeTextTrack
            : hiddenWithCues[0];
        } else if (
          binding.activeTextTrack &&
          hiddenTracks.includes(binding.activeTextTrack)
        ) {
          selected = binding.activeTextTrack;
        } else if (hiddenTracks.length > 0) {
          selected = hiddenTracks[0];
        }
      }
    }

    if (!selected) {
      const tracksWithCues = captionTracks.filter(
        (track) => track.cues?.length > 0
      );
      if (tracksWithCues.length > 0) {
        selected = tracksWithCues.includes(binding.activeTextTrack)
          ? binding.activeTextTrack
          : tracksWithCues[0];
      }
    }

    if (!selected) {
      selected = captionTracks.includes(binding.activeTextTrack)
        ? binding.activeTextTrack
        : captionTracks[0];
    }

    binding.activeTextTrack = selected;
    return selected;
  }

  #hasUsableCaptionTextTrack(binding) {
    const videoEl = binding?.videoEl;
    if (!videoEl) return false;
    if (binding.liveCues?.length > 0) return true;

    const textTracks = videoEl.textTracks;
    if (textTracks && textTracks.length > 0) {
      for (let i = 0; i < textTracks.length; i += 1) {
        const track = textTracks[i];
        if (!isCaptionTextTrack(track)) continue;
        if (extractNormalizedTrackCues(track).length > 0) {
          return true;
        }
      }
    }

    return hasExplicitCaptionTrackElement(videoEl);
  }

  #withTrackModeMutation(binding, fn) {
    if (!binding) return fn();
    binding.trackModeMutationDepth += 1;
    try {
      return fn();
    } finally {
      binding.trackModeMutationDepth -= 1;
    }
  }

  #probeClosedCaptionsIfNeeded(binding) {
    if (this.#setting.enabled === false || !binding?.videoEl?.isConnected) {
      return;
    }

    const hasClosedCaptions =
      Boolean(
        binding.mediaId &&
          this.#registry.hasClosedCaptionsForMedia(binding.mediaId)
      ) || Boolean(binding.unassignedMasterMatch?.hasClosedCaptions);
    if (!hasClosedCaptions) return;

    // 仅探测主轨道（切到 hidden 等待真实 cue 到达），在首条有效 cue 到达前不挂载 UI 或管理器
    const primaryTrack = this.#selectPrimaryCaptionTextTrack(binding);
    if (!primaryTrack || primaryTrack.mode !== "disabled") return;

    if (!binding.savedTrackModes.has(primaryTrack)) {
      binding.savedTrackModes.set(primaryTrack, primaryTrack.mode);
    }
    this.#withTrackModeMutation(binding, () => {
      primaryTrack.mode = "hidden";
    });
    if (primaryTrack.cues?.length > 0) {
      this.#handleTextTrackCues(binding, primaryTrack);
    }
  }

  #evictStaleSavedShowingTracks(binding, primaryTrack) {
    if (!binding) return;
    const shouldEvictOtherShowing = primaryTrack?.mode === "showing";
    this.#withTrackModeMutation(binding, () => {
      for (const [track, savedMode] of [...binding.savedTrackModes.entries()]) {
        if (savedMode !== "showing") continue;
        if (track.mode === "disabled") {
          // 用户/原生播放器显式关闭了该字幕轨，清除历史 showing 记录避免停用翻译时复活原生字幕
          binding.savedTrackModes.delete(track);
          continue;
        }
        if (shouldEvictOtherShowing && track !== primaryTrack) {
          binding.savedTrackModes.delete(track);
          if (track.mode === "hidden") {
            try {
              track.mode = "disabled";
            } catch {
              // 忽略已卸载轨道的异常
            }
          }
        }
      }
    });
  }

  #handlePrimaryTextTrackSwitch(binding, prevTrack, primaryTrack) {
    if (!prevTrack || !primaryTrack || prevTrack === primaryTrack) {
      return false;
    }

    if (prevTrack.mode === "disabled") {
      binding.savedTrackModes.delete(prevTrack);
    }
    binding.liveCues = [];
    binding.liveFromLang = primaryTrack.language
      ? getFromLang(primaryTrack.language)
      : "auto";
    binding.sameLangNotifiedKey = null;

    if (
      this.#activeVideoEl === binding.videoEl &&
      this.#activeSourceMode === "texttrack"
    ) {
      this.#subtitles = [];
      this.#fromLang = binding.liveFromLang;
      this.#setProgressed(0);
      clearMsgHistory(this.#setting.apiSlug);
      this.#destroyManager();
      if (this.#getEffectiveAutoTranslate(binding)) {
        this.#activateLiveTextTrackMode(binding);
      }
      return true;
    }

    return false;
  }

  #attachTextTrackMonitors(binding, { ingestInitialCues = true } = {}) {
    const { videoEl } = binding;
    const textTracks = videoEl?.textTracks;
    if (!textTracks) return;

    const bindTrack = (track, { ingestExistingCues = true } = {}) => {
      if (!isCaptionTextTrack(track) || binding.trackedTextTracks.has(track)) {
        return;
      }

      const onCueChange = () => {
        if (binding.trackModeMutationDepth > 0) return;
        this.#handleTextTrackCues(binding, track);
        if (
          binding.nativeHiddenActive &&
          this.#activeVideoEl === binding.videoEl
        ) {
          this.#syncNativeDomCaptionHiding(
            binding,
            this.#currentActiveSubtitle
          );
        }
      };
      track.addEventListener?.("cuechange", onCueChange);
      binding.trackedTextTracks.set(track, onCueChange);

      if (ingestExistingCues && track.cues?.length > 0) {
        this.#handleTextTrackCues(binding, track);
      }
    };

    const syncAllTracks = ({ ingestExistingCues = true } = {}) => {
      // 先清理已移除的轨道引用与保存的原生模式，防止新轨道触发 #handleTextTrackCues 提前覆盖 activeTextTrack
      const currentSet = new Set();
      for (let i = 0; i < textTracks.length; i += 1) {
        currentSet.add(textTracks[i]);
      }
      let removedActiveTrack = false;
      for (const [track, handler] of binding.trackedTextTracks.entries()) {
        if (!currentSet.has(track)) {
          track.removeEventListener?.("cuechange", handler);
          binding.trackedTextTracks.delete(track);
          if (binding.activeTextTrack === track) {
            binding.activeTextTrack = null;
            removedActiveTrack = true;
          }
        }
      }
      if (binding.activeTextTrack && !currentSet.has(binding.activeTextTrack)) {
        binding.activeTextTrack = null;
        removedActiveTrack = true;
      }
      for (const track of [...binding.savedTrackModes.keys()]) {
        if (!currentSet.has(track)) {
          binding.savedTrackModes.delete(track);
        }
      }

      const isActiveTextTrack =
        this.#activeVideoEl === binding.videoEl &&
        this.#activeSourceMode === "texttrack";

      if (removedActiveTrack) {
        binding.liveCues = [];
        binding.liveFromLang = "auto";
        binding.sameLangNotifiedKey = null;

        if (isActiveTextTrack) {
          this.#subtitles = [];
          this.#fromLang = "auto";
          this.#setProgressed(0);
          clearMsgHistory(this.#setting.apiSlug);
          this.#destroyManager();
        }
      }

      for (let i = 0; i < textTracks.length; i += 1) {
        bindTrack(textTracks[i], {
          ingestExistingCues:
            ingestExistingCues && !(removedActiveTrack && isActiveTextTrack),
        });
      }

      if (removedActiveTrack && isActiveTextTrack) {
        let hasAnotherUsableTrack = this.#hasUsableCaptionTextTrack(binding);
        if (!hasAnotherUsableTrack) {
          for (let i = 0; i < textTracks.length; i += 1) {
            const track = textTracks[i];
            if (
              isCaptionTextTrack(track) &&
              (track.mode === "showing" || track.mode === "hidden")
            ) {
              hasAnotherUsableTrack = true;
              break;
            }
          }
        }
        if (hasAnotherUsableTrack && this.#getEffectiveAutoTranslate(binding)) {
          this.#activateLiveTextTrackMode(binding);
        }
      }

      return removedActiveTrack;
    };

    const onAddTrack = (event) => {
      if (event?.track?.[IMMER_FS_TRACK_FLAG]) return;
      if (binding.trackModeMutationDepth > 0) return;
      if (event?.track) {
        bindTrack(event.track);
      } else {
        syncAllTracks();
      }
      this.#evaluateCaptionAvailability(binding);
    };

    const onRemoveTrack = () => {
      syncAllTracks();
    };

    const onChange = () => {
      if (binding.trackModeMutationDepth > 0) return;
      const prevTrack = binding.activeTextTrack;
      const removedActiveTrack = syncAllTracks({ ingestExistingCues: false });
      const effectivePrevTrack = removedActiveTrack ? null : prevTrack;
      // 先刷新主字幕轨（捕获用户切换语言到 showing 的动作），再强制隐藏全部原生字幕轨
      const primaryTrack = this.#selectPrimaryCaptionTextTrack(binding);

      this.#evictStaleSavedShowingTracks(binding, primaryTrack);

      if (
        this.#handlePrimaryTextTrackSwitch(
          binding,
          effectivePrevTrack,
          primaryTrack
        )
      ) {
        return;
      }

      if (binding.nativeHiddenActive) {
        this.#enforceHiddenTextTracks(binding);
      }
      if (primaryTrack && primaryTrack.cues?.length > 0) {
        this.#handleTextTrackCues(binding, primaryTrack);
      }
    };

    textTracks.addEventListener?.("addtrack", onAddTrack);
    textTracks.addEventListener?.("removetrack", onRemoveTrack);
    textTracks.addEventListener?.("change", onChange);

    binding.cleanupTrackListeners = () => {
      textTracks.removeEventListener?.("addtrack", onAddTrack);
      textTracks.removeEventListener?.("removetrack", onRemoveTrack);
      textTracks.removeEventListener?.("change", onChange);
      for (const [track, handler] of binding.trackedTextTracks.entries()) {
        track.removeEventListener?.("cuechange", handler);
      }
      binding.trackedTextTracks.clear();
    };

    syncAllTracks({ ingestExistingCues: ingestInitialCues });
  }

  #handleTextTrackCues(binding, track) {
    if (!binding.videoEl.isConnected) return;

    const prevTrack = binding.activeTextTrack;
    const primaryTrack = this.#selectPrimaryCaptionTextTrack(binding);
    if (prevTrack && primaryTrack && prevTrack !== primaryTrack) {
      this.#evictStaleSavedShowingTracks(binding, primaryTrack);
      if (
        this.#handlePrimaryTextTrackSwitch(binding, prevTrack, primaryTrack)
      ) {
        return;
      }
      if (binding.nativeHiddenActive && primaryTrack.mode === "showing") {
        this.#enforceHiddenTextTracks(binding);
      }
    }

    if (primaryTrack && track !== primaryTrack) {
      if (binding.nativeHiddenActive && track.mode === "showing") {
        this.#enforceHiddenTextTracks(binding);
      }
      return;
    }

    const normalizedCues = extractNormalizedTrackCues(track);
    if (!normalizedCues.length) return;

    binding.liveCues = normalizedCues;
    if (track.language) {
      binding.liveFromLang = getFromLang(track.language);
    }

    if (this.#setting.enabled === false) return;

    // 若尚未匹配完整 HLS/VTT 源，尝试用 cue 指纹升级到完整未归属 VTT
    if (binding.sourceMode !== "hls") {
      const upgraded = this.#tryFingerprintUpgrade(binding);
      if (upgraded) return;
    }

    if (binding.sourceMode === "none") {
      binding.sourceMode = "texttrack";
      this.#ensureUiForBinding(binding);
      this.#maybeScheduleActivation(binding.videoEl);
      return;
    }

    // 如果当前视频正以 TextTrack 兜底模式激活，实时增量合并新到达的 cues
    if (
      this.#activeVideoEl === binding.videoEl &&
      this.#activeSourceMode === "texttrack"
    ) {
      this.#syncLiveTextTrackCues(binding);
    }
  }

  #tryFingerprintUpgrade(binding) {
    if (this.#setting.enabled === false || !binding.liveCues.length) {
      return false;
    }
    const match = this.#registry.matchUnassignedVttByCues(binding.liveCues);
    if (!match) return false;

    const entry = binding.mediaId
      ? this.#registry.getEntry(binding.mediaId)
      : null;
    const hasHigherPriorityHlsSource = Boolean(
      entry?.subtitleTracks?.length ||
        binding.unassignedMasterMatch?.subtitleTracks?.length ||
        entry?.directVttUrls?.length
    );
    const candidateKey = hasHigherPriorityHlsSource
      ? this.#resolveBestHlsTrackKey(binding)
      : `vtt:${match.url || ""}`;
    if (
      binding.degradedHlsTrackKey &&
      candidateKey === binding.degradedHlsTrackKey
    ) {
      return false;
    }
    if (this.#isTrackInCooldown(candidateKey)) {
      return false;
    }

    binding.unassignedVttMatch = match;
    binding.sourceMode = "hls";
    this.#ensureUiForBinding(binding);

    if (this.#activeVideoEl === binding.videoEl) {
      // 从 TextTrack 兜底平滑升级到完整 VTT 管线
      if (this.#getEffectiveAutoTranslate(binding)) {
        this.#activateVideo(binding, { forceReload: true });
      }
    } else {
      this.#maybeScheduleActivation(binding.videoEl);
    }
    return true;
  }

  #tryFingerprintUpgradeAll() {
    if (this.#setting.enabled === false) return;
    for (const videoEl of this.#trackedVideos) {
      const binding = this.#bindings.get(videoEl);
      if (!binding || binding.sourceMode === "hls") continue;
      if (binding.liveCues.length > 0) {
        this.#tryFingerprintUpgrade(binding);
      }
    }
  }

  #reconcileVideosForMedia(mediaId) {
    if (this.#setting.enabled === false) return;

    for (const videoEl of this.#trackedVideos) {
      if (!videoEl.isConnected) continue;
      const binding = this.#bindings.get(videoEl);
      if (!binding) continue;

      if (!binding.mediaId) {
        const extracted = extractMediaIdFromVideo(videoEl);
        if (extracted) binding.mediaId = extracted;
      }

      if (mediaId && binding.mediaId && binding.mediaId !== mediaId) {
        continue;
      }

      this.#evaluateCaptionAvailability(binding);

      if (this.#activeVideoEl === videoEl) {
        // 原本在 texttrack 兜底模式，新到达不同完整 HLS 源时自动升级
        if (this.#activeSourceMode === "texttrack") {
          if (
            this.#getEffectiveAutoTranslate(binding) &&
            this.#canUpgradeTextTrackToHls(binding)
          ) {
            this.#activateVideo(binding, { forceReload: true });
          }
        } else if (binding.sourceMode === "hls") {
          const nextTrackKey = this.#resolveBestHlsTrackKey(binding);
          const canUpgradeFromSameLang =
            !this.#managerInstance &&
            Boolean(binding.sameLangNotifiedKey) &&
            this.#getEffectiveAutoTranslate(binding) &&
            Boolean(nextTrackKey) &&
            nextTrackKey !== this.#activeTrackKey &&
            nextTrackKey !== binding.degradedHlsTrackKey &&
            !this.#isTrackInCooldown(nextTrackKey);
          if (
            this.#getEffectiveAutoTranslate(binding) &&
            nextTrackKey &&
            nextTrackKey !== binding.degradedHlsTrackKey &&
            !this.#isTrackInCooldown(nextTrackKey) &&
            (this.#shouldUpgradeHlsTrack(this.#activeTrackKey, nextTrackKey) ||
              canUpgradeFromSameLang)
          ) {
            // 从直链 VTT 升级到完整 .m3u8 轨道，或同语种跳过状态下新到达其他候选轨道时执行全量重载
            this.#activateVideo(binding, { forceReload: true });
          } else if (
            !this.#isInitialTrackLoading &&
            this.#activeTrackKey?.startsWith("direct:") &&
            binding.mediaId
          ) {
            const entry = this.#registry.getEntry(binding.mediaId);
            if (
              entry?.directVttUrls?.some(
                (url) => !this.#loadedDirectVttUrls.has(url)
              )
            ) {
              this.#mergeIncrementalDirectVtts(binding, entry);
            }
          }
        }
      }
    }
  }

  #evaluateCaptionAvailability(binding) {
    if (!binding?.videoEl?.isConnected || this.#setting.enabled === false) {
      return false;
    }

    const prevMode = binding.sourceMode;

    // Tier 1：精确 mediaId 命中注册表中的 VTT/HLS 字幕轨
    if (
      binding.mediaId &&
      this.#registry.hasSubtitlesForMedia(binding.mediaId)
    ) {
      const bestHlsTrackKey = this.#resolveBestHlsTrackKey(binding);
      if (
        !binding.degradedHlsTrackKey ||
        (bestHlsTrackKey && bestHlsTrackKey !== binding.degradedHlsTrackKey)
      ) {
        binding.sourceMode = "hls";
        this.#ensureUiForBinding(binding);
        if (prevMode !== "hls") {
          this.#maybeScheduleActivation(binding.videoEl);
        }
        return true;
      }
    }

    // Tier 2a：已有 cue 指纹升级命中
    if (binding.unassignedVttMatch) {
      const bestHlsTrackKey = this.#resolveBestHlsTrackKey(binding);
      if (
        !binding.degradedHlsTrackKey ||
        (bestHlsTrackKey && bestHlsTrackKey !== binding.degradedHlsTrackKey)
      ) {
        binding.sourceMode = "hls";
        this.#ensureUiForBinding(binding);
        if (prevMode !== "hls") {
          this.#maybeScheduleActivation(binding.videoEl);
        }
        return true;
      }
    }

    // Tier 2b：视频存在携带有效 cues 的 TextTrack 或显式 <track src>
    if (this.#hasUsableCaptionTextTrack(binding)) {
      if (binding.sourceMode === "none") {
        binding.sourceMode = "texttrack";
        this.#ensureUiForBinding(binding);
        this.#maybeScheduleActivation(binding.videoEl);
      }
      return true;
    }

    // Tier 2c：Master 声明了 Closed Captions 时仅静默探测，待真实 cue 到达后再挂 UI
    this.#probeClosedCaptionsIfNeeded(binding);

    // Tier 3：仅在明确单视频弹窗/全屏/详情页且 DOM 无法提取 mediaId 时，尝试唯一无歧义路由源
    if (
      !binding.mediaId &&
      this.#trackedVideos.size === 1 &&
      (isVideoInModalOrFullscreen(binding.videoEl) || isStatusDetailRoute())
    ) {
      const single = this.#registry.getSingleUnambiguousSourceForRoute(
        document.location?.href || ""
      );
      if (single) {
        if (single.mediaId) {
          binding.mediaId = single.mediaId;
        } else if (single.master) {
          binding.unassignedMasterMatch = single.master;
        }
        const bestHlsTrackKey = this.#resolveBestHlsTrackKey(binding);
        if (
          !binding.degradedHlsTrackKey ||
          (bestHlsTrackKey && bestHlsTrackKey !== binding.degradedHlsTrackKey)
        ) {
          binding.sourceMode = "hls";
          this.#ensureUiForBinding(binding);
          if (prevMode !== "hls") {
            this.#maybeScheduleActivation(binding.videoEl);
          }
          return true;
        }
      }
    }

    return false;
  }

  #resolveBestHlsTrackKey(binding) {
    if (!binding) return null;
    const entry = binding.mediaId
      ? this.#registry.getEntry(binding.mediaId)
      : null;
    const tracks = entry?.subtitleTracks?.length
      ? entry.subtitleTracks
      : binding.unassignedMasterMatch?.subtitleTracks || [];
    if (tracks.length > 0) {
      const selected = selectPreferredSubtitleTrack(tracks, {
        toLang: this.#setting.toLang,
        translateVariants: this.#setting.translateVariants ?? true,
      });
      if (selected?.uri) {
        return `track:${selected.uri}`;
      }
    }
    if (entry?.directVttUrls?.length > 0) {
      return `direct:${entry.mediaId}:${entry.directVttUrls.length}`;
    }
    if (binding.unassignedVttMatch?.url) {
      return `vtt:${binding.unassignedVttMatch.url}`;
    }
    return null;
  }

  #shouldUpgradeHlsTrack(currentKey, nextKey) {
    if (!nextKey || nextKey === currentKey) return false;
    if (!currentKey) return true;
    return (
      (currentKey.startsWith("direct:") || currentKey.startsWith("vtt:")) &&
      nextKey.startsWith("track:")
    );
  }

  #canUpgradeTextTrackToHls(binding) {
    if (
      !binding ||
      this.#activeSourceMode !== "texttrack" ||
      binding.sourceMode !== "hls"
    ) {
      return false;
    }
    const nextTrackKey = this.#resolveBestHlsTrackKey(binding);
    return Boolean(
      nextTrackKey &&
        nextTrackKey !== binding.degradedHlsTrackKey &&
        !this.#isTrackInCooldown(nextTrackKey)
    );
  }

  #isCaptioned(binding) {
    return Boolean(binding && binding.sourceMode !== "none");
  }

  #isSameLangAsTarget(fromLang) {
    return Boolean(
      fromLang &&
        fromLang !== "auto" &&
        isSameLang(
          fromLang,
          this.#setting.toLang,
          this.#setting.translateVariants ?? true
        )
    );
  }

  #handleSameLangSkip(binding, fromLang, { clearSubtitles = true } = {}) {
    if (!this.#isSameLangAsTarget(fromLang)) {
      return false;
    }
    logger.debug("X Provider: skip same lang", fromLang, this.#setting.toLang);
    this.#fromLang = fromLang;
    this.#destroyManager();
    if (binding && this.#activeVideoEl !== binding.videoEl) {
      this.#restoreNativeCaptions(binding);
    }
    if (clearSubtitles) {
      this.#subtitles = [];
      this.#setProgressed(0);
    }
    const notifyKey = `${fromLang}->${this.#setting.toLang}`;
    if (binding && binding.sameLangNotifiedKey !== notifyKey) {
      binding.sameLangNotifiedKey = notifyKey;
      binding.ui?.showNotification(this.#i18n("subtitle_same_lang"));
    }
    return true;
  }

  #markTrackFailedCooldown(trackKey) {
    if (!trackKey) return;
    const now = Date.now();
    this.#failedTrackCooldowns.set(trackKey, now + FAILED_TRACK_COOLDOWN_MS);
    if (this.#failedTrackCooldowns.size > 64) {
      for (const [key, expiresAt] of this.#failedTrackCooldowns.entries()) {
        if (expiresAt <= now) {
          this.#failedTrackCooldowns.delete(key);
        }
      }
    }
  }

  #isTrackInCooldown(trackKey) {
    if (!trackKey) return false;
    const expiresAt = this.#failedTrackCooldowns.get(trackKey);
    if (!expiresAt) return false;
    if (Date.now() >= expiresAt) {
      this.#failedTrackCooldowns.delete(trackKey);
      return false;
    }
    return true;
  }

  #ensureUiForBinding(binding) {
    if (this.#setting.enabled === false) return;
    if (!binding || !this.#isCaptioned(binding)) return;
    if (!binding.playerEl || !binding.playerEl.isConnected) {
      binding.playerEl = resolveXPlayerContainer(binding.videoEl);
    }
    if (!binding.playerEl) return;

    if (!binding.ui) {
      binding.ui = new XPlayerUi({
        playerEl: binding.playerEl,
        getSetting: () => this.#setting,
        getMenuProps: () => this.#getMenuPropsForBinding(binding),
      });
      binding.ui.setErrorIndicator(
        binding.hasTranslationError,
        binding.translationErrorReason
      );
    }
    binding.ui.syncButtonVisibility();
  }

  #getEffectiveAutoTranslate(binding) {
    if (binding && binding.userAutoTranslateOverride !== null) {
      return binding.userAutoTranslateOverride;
    }
    return Boolean(this.#setting.autoTranslate);
  }

  #getVideoPriority(videoEl, binding) {
    if (!videoEl?.isConnected || !this.#isCaptioned(binding)) return 0;
    if (isVideoInModalOrFullscreen(videoEl)) return 3;
    if (
      binding.userAutoTranslateOverride === true ||
      (!videoEl.paused && !videoEl.muted && videoEl.volume > 0)
    ) {
      return 2;
    }
    if (!videoEl.paused) return 1;
    return 0;
  }

  #canPreemptActiveVideo(candidatePriority) {
    if (!this.#activeVideoEl || !this.#activeVideoEl.isConnected) {
      return true;
    }
    const activeBinding = this.#bindings.get(this.#activeVideoEl);
    // 若当前激活视频因同语种跳过且未运行渲染管理器，允许其他非同语种视频抢占
    if (!this.#managerInstance && activeBinding?.sameLangNotifiedKey) {
      return true;
    }
    // 弹窗/灯箱/全屏中的活跃视频即使处于暂停状态，也不允许更低优先级的 feed 视频抢占
    if (
      isVideoInModalOrFullscreen(this.#activeVideoEl) &&
      candidatePriority < 3
    ) {
      return false;
    }
    const activePriority = this.#getVideoPriority(
      this.#activeVideoEl,
      activeBinding
    );
    if (activePriority > candidatePriority && !this.#activeVideoEl.paused) {
      return false;
    }
    return true;
  }

  #maybeScheduleActivation(videoEl) {
    if (this.#setting.enabled === false) return;
    const binding = this.#bindings.get(videoEl);
    if (!binding || !this.#isCaptioned(binding)) return;
    if (!this.#getEffectiveAutoTranslate(binding)) return;

    const priority = this.#getVideoPriority(videoEl, binding);
    if (priority === 0) return;

    if (binding.sourceMode === "hls") {
      const candidateKey = this.#resolveBestHlsTrackKey(binding);
      if (this.#isTrackInCooldown(candidateKey)) {
        return;
      }
    }

    if (
      this.#activeVideoEl &&
      this.#activeVideoEl !== videoEl &&
      !this.#canPreemptActiveVideo(priority)
    ) {
      return;
    }

    if (this.#activeVideoEl === videoEl) {
      if (this.#canUpgradeTextTrackToHls(binding)) {
        this.#activateVideo(binding, { forceReload: true });
        return;
      }
      // 已经是当前激活视频，若管理器尚未启动且有可用源则补启动
      if (!this.#managerInstance && this.#activeSourceMode !== "none") {
        if (
          this.#activeSourceMode === "texttrack" &&
          !binding.sameLangNotifiedKey
        ) {
          this.#resumeActiveTranslation(binding);
        } else if (
          this.#activeSourceMode === "hls" &&
          !this.#isInitialTrackLoading &&
          !binding.sameLangNotifiedKey
        ) {
          this.#resumeActiveTranslation(binding);
        }
      }
      return;
    }

    // Priority 3（弹窗/全屏）和 Priority 2（非静音或用户主动开启）：0ms 立即激活
    if (priority >= 2) {
      this.#clearAutoplayTimer(binding);
      this.#activateVideo(binding);
      return;
    }

    // Priority 1（Feed 静音自动播放）：已有防抖定时器等待时不重置，避免高频 DOM/事件造成饿死
    if (binding.autoplayTimer != null) {
      return;
    }
    binding.autoplayTimer = setTimeout(() => {
      binding.autoplayTimer = null;
      if (
        this.#setting.enabled === false ||
        !videoEl.isConnected ||
        videoEl.paused ||
        !isVideoVisibleInViewport(videoEl) ||
        !this.#getEffectiveAutoTranslate(binding)
      ) {
        return;
      }
      if (
        this.#activeVideoEl &&
        this.#activeVideoEl !== videoEl &&
        !this.#canPreemptActiveVideo(1)
      ) {
        return;
      }
      this.#activateVideo(binding);
    }, MUTED_AUTOPLAY_DEBOUNCE_MS);
  }

  async #activateVideo(binding, { forceReload = false } = {}) {
    if (this.#setting.enabled === false) return;
    if (!binding?.videoEl?.isConnected || !this.#isCaptioned(binding)) return;

    const { videoEl } = binding;
    const isSameVideo = this.#activeVideoEl === videoEl;
    if (
      isSameVideo &&
      !forceReload &&
      this.#activeSourceMode === binding.sourceMode
    ) {
      return;
    }

    // 切换或重载会话前彻底清理上一激活视频的状态并恢复其原生字幕
    this.#deactivateActiveVideo();

    this.#activeVideoEl = videoEl;
    this.#activeMediaKey = binding.mediaId
      ? `x-${binding.mediaId}`
      : `x-video-${Date.now()}`;
    this.#activeSourceMode = binding.sourceMode;
    this.#docInfo = buildVideoDocInfo(videoEl);

    const processingVersion = (this.#processingVersion += 1);
    this.#subtitleAbortController = new AbortController();
    const signal = this.#subtitleAbortController.signal;

    this.#ensureUiForBinding(binding);
    binding.hasTranslationError = false;
    binding.translationErrorReason = "";
    binding.ui?.setErrorIndicator(false, "");
    binding.ui?.updateMenuProps();

    if (binding.sourceMode === "hls") {
      await this.#loadAndProcessFullTrack(binding, processingVersion, signal);
    } else if (binding.sourceMode === "texttrack") {
      this.#activateLiveTextTrackMode(binding);
    }
  }

  #teardownActiveSession(
    binding,
    { clearHistory = false, clearErrorIndicator = false } = {}
  ) {
    const activeBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;

    this.#activeVideoEl = null;
    this.#activeMediaKey = null;
    this.#activeSourceMode = "none";
    this.#activeTrackKey = null;
    this.#currentActiveSubtitle = null;
    this.#loadedDirectVttUrls = new Set();
    this.#isInitialTrackLoading = false;
    this.#subtitles = [];
    this.#events = [];
    this.#flatEvents = [];
    this.#progressedNum = 0;
    this.#fromLang = "auto";
    this.#docInfo = {};
    this.#aiChunkScheduler = null;
    this.#processingVersion += 1;
    this.#subtitleAbortController?.abort();
    this.#subtitleAbortController = null;

    this.#destroyManager();
    if (clearHistory) {
      clearMsgHistory(this.#setting.apiSlug);
    }

    if (activeBinding && activeBinding !== binding) {
      this.#restoreNativeCaptions(activeBinding);
    }
    if (binding) {
      this.#restoreNativeCaptions(binding);
      if (clearErrorIndicator) {
        binding.hasTranslationError = false;
        binding.translationErrorReason = "";
        binding.ui?.setErrorIndicator(false, "");
      }
      binding.ui?.updateMenuProps();
    }
  }

  #deactivateActiveVideo() {
    const prevBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;
    this.#teardownActiveSession(prevBinding, {
      clearHistory: true,
      clearErrorIndicator: true,
    });
  }

  #resetFailedActiveSession(binding, trackKey) {
    if (trackKey) {
      this.#markTrackFailedCooldown(trackKey);
    }
    this.#teardownActiveSession(binding);
  }

  #isStaleProcessing(version) {
    return version !== this.#processingVersion;
  }

  #detectTextTrackLanguage(videoEl) {
    const textTracks = videoEl?.textTracks;
    if (!textTracks) return "";
    for (let i = 0; i < textTracks.length; i += 1) {
      const track = textTracks[i];
      if (isCaptionTextTrack(track) && track.language) {
        return track.language;
      }
    }
    return "";
  }

  async #loadAndProcessFullTrack(binding, processingVersion, signal) {
    let trackKey = "";
    this.#isInitialTrackLoading = true;
    try {
      binding.ui?.showNotification(this.#i18n("starting_to_process_subtitle"));

      let cues = [];
      let rawLang = "";

      const entry = binding.mediaId
        ? this.#registry.getEntry(binding.mediaId)
        : null;
      const tracks = entry?.subtitleTracks?.length
        ? entry.subtitleTracks
        : binding.unassignedMasterMatch?.subtitleTracks || [];

      if (tracks.length > 0 || entry?.directVttUrls?.length > 0) {
        const selectedTrack = selectPreferredSubtitleTrack(tracks, {
          toLang: this.#setting.toLang,
          translateVariants: this.#setting.translateVariants ?? true,
        });
        const expectedTrackKey = selectedTrack?.uri
          ? `track:${selectedTrack.uri}`
          : `direct:${entry.mediaId}:${entry.directVttUrls.length}`;
        trackKey = expectedTrackKey;
        this.#activeTrackKey = expectedTrackKey;

        const directSnapshot =
          !selectedTrack && entry?.directVttUrls?.length
            ? [...entry.directVttUrls]
            : [];
        for (const url of directSnapshot) {
          this.#loadedDirectVttUrls.add(url);
        }

        const loaded = await loadHlsSubtitleTrack({
          track: selectedTrack,
          entry,
          signal,
        });
        if (this.#isStaleProcessing(processingVersion)) return;

        cues = loaded.cues;
        rawLang = loaded.language;
      } else if (binding.unassignedVttMatch) {
        cues = binding.unassignedVttMatch.cues || [];
        rawLang = binding.unassignedVttMatch.language || "";
        trackKey = `vtt:${binding.unassignedVttMatch.url || ""}`;
        this.#activeTrackKey = trackKey;
      }

      if (!cues.length) {
        // 若 HLS/VTT 轨道暂为空但视频存在可用原生 textTracks，则优雅降级到 TextTrack 模式
        if (this.#hasUsableCaptionTextTrack(binding)) {
          this.#isInitialTrackLoading = false;
          binding.degradedHlsTrackKey = trackKey || null;
          binding.sourceMode = "texttrack";
          this.#activeSourceMode = "texttrack";
          this.#activeTrackKey = null;
          binding.ui?.updateMenuProps();
          this.#activateLiveTextTrackMode(binding);
          return;
        }
        logger.debug("X Provider: loaded subtitle track is empty", trackKey);
        this.#resetFailedActiveSession(binding, trackKey);
        return;
      }
      binding.degradedHlsTrackKey = null;

      const detectedLang =
        rawLang || this.#detectTextTrackLanguage(binding.videoEl);
      const fromLang = detectedLang ? getFromLang(detectedLang) : "auto";

      if (this.#handleSameLangSkip(binding, fromLang)) {
        return;
      }
      binding.sameLangNotifiedKey = null;

      const { events, flatEvents } = cuesToSubtitleEvents(cues);
      if (!flatEvents.length) {
        logger.debug("X Provider: no speech events after filtering", trackKey);
        this.#resetFailedActiveSession(binding, trackKey);
        return;
      }

      if (this.#isStaleProcessing(processingVersion)) return;

      this.#events = events;
      this.#flatEvents = flatEvents;
      this.#fromLang = fromLang;
      this.#docInfo = buildVideoDocInfo(binding.videoEl);

      if (!this.#getEffectiveAutoTranslate(binding)) {
        binding.ui?.updateMenuProps();
        return;
      }

      await this.#enrichDocInfoWithAI(flatEvents, processingVersion, binding);
      if (this.#isStaleProcessing(processingVersion)) return;

      await this.#processEvents({
        videoId: this.#activeMediaKey,
        flatEvents,
        fromLang,
        processingVersion,
        signal,
        binding,
      });

      if (this.#isStaleProcessing(processingVersion)) return;
      this.#isInitialTrackLoading = false;

      // 首轮加载期间若有新的直链 VTT 分片到达，此处统一顺序排空合并，避免与首轮加载并发写冲突
      this.#drainPendingDirectVtts(binding);
    } catch (error) {
      if (
        error?.name === "AbortError" ||
        signal?.aborted ||
        this.#isStaleProcessing(processingVersion)
      ) {
        return;
      }
      logger.warn("X Provider: load full subtitle track failed", error);
      binding.ui?.showNotification(this.#i18n("subtitle_load_failed"));
      this.#resetFailedActiveSession(binding, trackKey);
    } finally {
      if (!this.#isStaleProcessing(processingVersion)) {
        this.#isInitialTrackLoading = false;
      }
    }
  }

  #drainPendingDirectVtts(binding) {
    if (
      !binding ||
      this.#activeVideoEl !== binding.videoEl ||
      this.#activeSourceMode !== "hls" ||
      !this.#activeTrackKey?.startsWith("direct:") ||
      !binding.mediaId
    ) {
      return;
    }
    const latestEntry = this.#registry.getEntry(binding.mediaId);
    if (
      latestEntry?.directVttUrls?.some(
        (url) => !this.#loadedDirectVttUrls.has(url)
      )
    ) {
      this.#mergeIncrementalDirectVtts(binding, latestEntry);
    }
  }

  async #mergeIncrementalDirectVtts(binding, entry) {
    if (
      !binding ||
      !entry?.directVttUrls?.length ||
      this.#activeVideoEl !== binding.videoEl ||
      this.#activeSourceMode !== "hls" ||
      !this.#activeTrackKey?.startsWith("direct:") ||
      !this.#getEffectiveAutoTranslate(binding) ||
      this.#isSameLangAsTarget(this.#fromLang)
    ) {
      return;
    }

    const newUrls = entry.directVttUrls.filter(
      (url) => !this.#loadedDirectVttUrls.has(url)
    );
    if (!newUrls.length) return;

    const processingVersion = this.#processingVersion;
    const signal = this.#subtitleAbortController?.signal;
    const loadedUrls = this.#loadedDirectVttUrls;
    const rollbackNewUrls = () => {
      for (const url of newUrls) {
        loadedUrls.delete(url);
      }
    };
    for (const url of newUrls) {
      loadedUrls.add(url);
    }

    try {
      const newCues = await loadDirectVttCues(newUrls, { entry, signal });
      if (
        signal?.aborted ||
        this.#isStaleProcessing(processingVersion) ||
        this.#activeVideoEl !== binding.videoEl ||
        this.#activeSourceMode !== "hls" ||
        !this.#activeTrackKey?.startsWith("direct:") ||
        !this.#getEffectiveAutoTranslate(binding) ||
        this.#isSameLangAsTarget(this.#fromLang)
      ) {
        rollbackNewUrls();
        return;
      }

      this.#activeTrackKey = `direct:${entry.mediaId}:${entry.directVttUrls.length}`;
      if (!newCues.length) return;

      const { flatEvents: newFlatEvents } = cuesToSubtitleEvents(newCues);
      if (!newFlatEvents.length) return;

      // 合并缓存事件以保持重处理与导出的一致性
      const mergedRawCues = normalizeSubtitleCues(
        [...this.#flatEvents, ...newFlatEvents],
        { cleanText: false }
      );
      const mergedEventBundle = cuesToSubtitleEvents(mergedRawCues);
      this.#events = mergedEventBundle.events;
      this.#flatEvents = mergedEventBundle.flatEvents;

      const formattedIncoming = formatSubtitles(newFlatEvents, this.#fromLang, {
        longSentenceThreshold: this.#setting.longSentenceThreshold,
      });
      const existingAsCues = this.#subtitles.map(({ start, end, text }) => ({
        start,
        end,
        text,
      }));
      const mergedSubCues = normalizeSubtitleCues(
        [...existingAsCues, ...formattedIncoming],
        { cleanText: false }
      );

      mergeTimelineCuesInPlace(this.#subtitles, mergedSubCues, {
        onCancelSubtitles: (dropped) =>
          this.#managerInstance?.cancelSubtitles(dropped),
      });

      if (this.#managerInstance) {
        this.#managerInstance.syncSubtitles({ forceTriggerTranslations: true });
      } else if (
        this.#subtitles.length > 0 &&
        this.#getEffectiveAutoTranslate(binding)
      ) {
        this.#startManager(binding);
      }
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        signal?.aborted ||
        this.#isStaleProcessing(processingVersion)
      ) {
        rollbackNewUrls();
        return;
      }
      logger.debug("X Provider: incremental direct VTT merge failed:", err);
    }
  }

  #activateLiveTextTrackMode(binding) {
    const { videoEl } = binding;
    const textTracks = videoEl?.textTracks;
    if (!textTracks) return;

    const primaryTrack = this.#selectPrimaryCaptionTextTrack(binding);

    if (primaryTrack?.language) {
      binding.liveFromLang = getFromLang(primaryTrack.language);
    }

    const fromLang = binding.liveFromLang || "auto";
    if (this.#handleSameLangSkip(binding, fromLang)) {
      return;
    }
    binding.sameLangNotifiedKey = null;
    this.#fromLang = fromLang;

    // 仅对主字幕轨执行 disabled -> hidden 以持续接收 cuechange；其余副轨仅在 showing 时隐藏，避免强制拉取多语种分片
    this.#withTrackModeMutation(binding, () => {
      for (let i = 0; i < textTracks.length; i += 1) {
        const track = textTracks[i];
        if (!isCaptionTextTrack(track)) continue;
        const shouldHideTrack =
          track.mode === "showing" ||
          (track === primaryTrack && track.mode === "disabled");
        if (!shouldHideTrack) continue;
        if (!binding.savedTrackModes.has(track) || track.mode === "showing") {
          binding.savedTrackModes.set(track, track.mode);
        }
        track.mode = "hidden";
      }
    });

    binding.liveCues = primaryTrack
      ? extractNormalizedTrackCues(primaryTrack)
      : [];

    this.#syncLiveTextTrackCues(binding);
  }

  #syncLiveTextTrackCues(binding) {
    if (
      this.#activeVideoEl !== binding.videoEl ||
      this.#activeSourceMode !== "texttrack"
    ) {
      return;
    }
    if (!this.#getEffectiveAutoTranslate(binding)) return;

    const prevFromLang = this.#fromLang;
    const detectedFromLang =
      binding.liveFromLang && binding.liveFromLang !== "auto"
        ? binding.liveFromLang
        : binding.activeTextTrack?.language
          ? getFromLang(binding.activeTextTrack.language)
          : "auto";
    if (detectedFromLang !== "auto") {
      binding.liveFromLang = detectedFromLang;
      this.#fromLang = detectedFromLang;
    }

    // 入口处强制执行同语种检查，防止延迟填充 track.language 或后续 cuechange/play 绕过跳过逻辑
    if (this.#handleSameLangSkip(binding, detectedFromLang)) {
      return;
    }
    binding.sameLangNotifiedKey = null;

    if (detectedFromLang !== "auto" && detectedFromLang !== prevFromLang) {
      this.#managerInstance?.updateSetting({ fromLang: detectedFromLang });
    }

    const incoming = binding.liveCues || [];
    if (incoming.length) {
      // 同时保留当前 TextTrack 窗口前后两侧的已翻译历史字幕，避免向回 seek 丢弃未来译文
      const windowStart = incoming[0].start;
      const windowEnd = incoming[incoming.length - 1].end;
      const preservedHistory = this.#subtitles.filter(
        (sub) => sub.end <= windowStart || sub.start >= windowEnd
      );
      const mergedNormalized = normalizeSubtitleCues(
        [...preservedHistory, ...incoming],
        { cleanText: false }
      );

      mergeTimelineCuesInPlace(this.#subtitles, mergedNormalized, {
        onCancelSubtitles: (dropped) =>
          this.#managerInstance?.cancelSubtitles(dropped),
      });

      if (this.#progressedNum !== 100) {
        this.#setProgressed(100);
      }
    }

    if (!this.#subtitles.length) {
      return;
    }

    if (!this.#managerInstance) {
      this.#startManager(binding);
    } else {
      this.#managerInstance.syncSubtitles({ forceTriggerTranslations: true });
    }
  }

  async #processEvents({
    videoId,
    flatEvents,
    fromLang,
    processingVersion,
    signal,
    binding,
  }) {
    try {
      const processingSetting = this.#hasRuntimeApiOverride
        ? { ...this.#setting, forceSubtitleRetranslate: true }
        : this.#setting;
      const [subtitles, progressed, aiChunkScheduler, commitMeta] =
        await eventsToSubtitles({
          videoId,
          events: this.#events,
          flatEvents,
          fromLang,
          setting: processingSetting,
          processingVersion,
          isStaleProcessing: (version) => this.#isStaleProcessing(version),
          showNotification: (message, duration) =>
            binding?.ui?.showNotification(message, duration),
          i18n: this.#i18n,
          apiSubtitle,
          docInfo: this.#docInfo,
          builtinSegment,
          formatSubtitles: (events, lang) =>
            formatSubtitles(events, lang, {
              longSentenceThreshold: this.#setting.longSentenceThreshold,
            }),
          onAppendSubtitles: ({
            subtitles: appendedSubtitles,
            progressed: nextProgressed,
            chunkIndex,
            chunkRange,
            isFinalChunk,
            replaceAll,
          }) => {
            this.#appendProcessedSubtitles(appendedSubtitles, nextProgressed, {
              chunkIndex,
              chunkRange,
              isFinalChunk,
              replaceAll,
            });
          },
          getCurrentVideoId: () => this.#activeMediaKey,
          signal,
        });

      if (this.#isStaleProcessing(processingVersion)) return;

      this.#aiChunkScheduler = aiChunkScheduler || null;
      if (this.#aiChunkScheduler && this.#activeVideoEl) {
        this.#scheduleAiChunks(
          this.#activeVideoEl.currentTime * 1000,
          this.#setting.preTrans ?? 90
        );
      }

      if (!subtitles?.length && !this.#subtitles.length) {
        logger.debug("X Provider: eventsToSubtitles got empty", videoId);
        const activeBinding = this.#activeVideoEl
          ? this.#bindings.get(this.#activeVideoEl)
          : null;
        this.#resetFailedActiveSession(activeBinding, this.#activeTrackKey);
        return;
      }

      if (videoId !== this.#activeMediaKey) return;

      const managedSubtitles = this.#upsertProcessedSubtitles(
        subtitles,
        progressed,
        commitMeta
      );
      const activeBinding = this.#activeVideoEl
        ? this.#bindings.get(this.#activeVideoEl)
        : null;
      if (!activeBinding) return;

      if (this.#managerInstance) {
        this.#managerInstance.syncSubtitles({ forceTriggerTranslations: true });
      } else {
        this.#startManager(activeBinding);
      }
      this.#managerInstance?.repairChunkTranslations(managedSubtitles);
    } catch (error) {
      if (
        error?.name === "AbortError" ||
        signal?.aborted ||
        this.#isStaleProcessing(processingVersion)
      ) {
        return;
      }
      logger.info("X Provider: process events failed", error);
      binding?.ui?.showNotification(this.#i18n("subtitle_load_failed"));
      if (!this.#managerInstance && !this.#subtitles.length) {
        const activeBinding = this.#activeVideoEl
          ? this.#bindings.get(this.#activeVideoEl)
          : null;
        this.#resetFailedActiveSession(activeBinding, this.#activeTrackKey);
      }
    }
  }

  #upsertProcessedSubtitles(subtitles, progressed, commitMeta = {}) {
    const changed = upsertProcessedSubtitles(this.#subtitles, subtitles, {
      ...commitMeta,
      onCancelSubtitles: (removed) =>
        this.#managerInstance?.cancelSubtitles(removed),
    });
    this.#setProgressed(progressed);
    return changed;
  }

  #appendProcessedSubtitles(subtitles, progressed, commitMeta = {}) {
    const managedSubtitles = this.#upsertProcessedSubtitles(
      subtitles,
      progressed,
      commitMeta
    );
    const activeBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;
    if (!activeBinding) return;

    if (!this.#managerInstance && this.#subtitles.length) {
      this.#startManager(activeBinding);
    } else if (
      this.#managerInstance &&
      (managedSubtitles.length > 0 || commitMeta?.isFinalChunk)
    ) {
      this.#managerInstance.syncSubtitles({ forceTriggerTranslations: true });
    }

    this.#managerInstance?.repairChunkTranslations(managedSubtitles);
  }

  async #enrichDocInfoWithAI(flatEvents, processingVersion, binding) {
    const { aiContextSlug, transApis } = this.#setting;
    if (!aiContextSlug || aiContextSlug === "-") return;
    if (this.#isStaleProcessing(processingVersion)) return;

    const contextApiSetting = transApis?.find(
      (api) => api.apiSlug === aiContextSlug
    );
    if (!contextApiSetting) return;
    if (!API_SPE_TYPES.ai.has(contextApiSetting.apiType)) return;

    const transcript = flatEvents
      .map((item) => item.text)
      .filter(Boolean)
      .join(" ")
      .slice(0, 8000);
    if (transcript.length < 200) return;

    const videoId = this.#activeMediaKey;
    const docInfo = this.#docInfo;

    try {
      binding?.ui?.showNotification(this.#i18n("ai_context_analyzing"));
      const summary = await apiSummarizeContext({
        videoId,
        title: docInfo.title,
        description: docInfo.description,
        transcript,
        apiSetting: contextApiSetting,
        signal: this.#subtitleAbortController?.signal,
      });

      if (
        summary &&
        videoId === this.#activeMediaKey &&
        !this.#isStaleProcessing(processingVersion)
      ) {
        docInfo.summary = summary;
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        logger.info("X Provider: AI context enrichment failed", err);
      }
    }
  }

  #scheduleAiChunks(currentTimeMs, preTrans) {
    this.#aiChunkScheduler?.scheduleUntil(currentTimeMs, preTrans);
  }

  #startManager(binding, { silent = false } = {}) {
    if (!binding || this.#managerInstance) return;
    if (!this.#subtitles.length) return;
    if (!this.#getEffectiveAutoTranslate(binding)) return;

    const { videoEl } = binding;
    if (!videoEl?.isConnected) return;

    logger.info("X Provider: Starting BilingualSubtitleManager...");

    this.#managerInstance = new BilingualSubtitleManager({
      videoEl,
      formattedSubtitles: this.#subtitles,
      layoutAdapter: createXLayoutAdapter(videoEl),
      setting: {
        ...this.#setting,
        fromLang: this.#fromLang,
        docInfo: this.#docInfo,
        onSubtitleTimeWindow: ({ currentTimeMs, preTrans }) =>
          this.#scheduleAiChunks(currentTimeMs, preTrans),
        onSubtitleError: (error) => {
          binding.hasTranslationError = true;
          binding.translationErrorReason = error || "";
          binding.ui?.setErrorIndicator(true, error);
        },
        onActiveSubtitleChange: (subtitle) =>
          this.#syncNativeDomCaptionHiding(binding, subtitle),
        onActiveSubtitleRender: (payload) => {
          binding.lastRenderedSubtitle = payload;
          this.#syncNativeVideoFullscreenCue(binding, payload);
        },
      },
    });

    if (!silent) {
      binding.hasTranslationError = false;
      binding.translationErrorReason = "";
    }
    binding.ui?.setErrorIndicator(
      binding.hasTranslationError,
      binding.translationErrorReason
    );
    this.#activateNativeCaptionHiding(binding);
    this.#managerInstance.start();
    if (!silent && this.#subtitles.length > 0) {
      binding.ui?.showNotification(this.#i18n("subtitle_load_succeed"));
    }
  }

  #destroyManager() {
    this.#currentActiveSubtitle = null;
    if (this.#managerInstance) {
      logger.info("X Provider: Destroying BilingualSubtitleManager...");
      const manager = this.#managerInstance;
      this.#managerInstance = null;
      manager.destroy();
    }

    const activeBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;
    if (activeBinding) {
      this.#restoreNativeCaptions(activeBinding);
    }
  }

  /**
   * 仅在双语字幕管理器挂载期间启用 3 层原生字幕隐藏，
   * 并附加轻量级重检钩子以持续隐藏合并长句期间推进的原生多段短字幕。
   *
   * @param {object} binding 活跃视频绑定对象。
   */
  #activateNativeCaptionHiding(binding) {
    if (!binding?.videoEl) return;
    binding.nativeHiddenActive = true;
    if (getFullscreenElement() === binding.videoEl) {
      binding.videoEl.classList.remove("kiss-x-hide-native-cue");
    } else {
      binding.videoEl.classList.add("kiss-x-hide-native-cue");
    }
    binding.playerEl?.setAttribute("data-kiss-x-active", "true");
    this.#enforceHiddenTextTracks(binding);

    binding.cleanupNativeCaptionSync?.();
    let lastSyncAt = 0;
    let mutationRafId = null;

    const onTimeUpdate = () => {
      if (!binding.nativeHiddenActive || !this.#currentActiveSubtitle) return;
      const now = Date.now();
      if (now - lastSyncAt < NATIVE_CAPTION_SYNC_THROTTLE_MS) return;
      lastSyncAt = now;
      this.#syncNativeDomCaptionHiding(binding, this.#currentActiveSubtitle);
    };

    const scheduleMutationSync = () => {
      if (mutationRafId !== null || !binding.nativeHiddenActive) return;
      mutationRafId = requestAnimationFrame(() => {
        mutationRafId = null;
        if (!binding.nativeHiddenActive || !this.#currentActiveSubtitle) return;
        this.#syncNativeDomCaptionHiding(binding, this.#currentActiveSubtitle);
      });
    };

    binding.videoEl.addEventListener("timeupdate", onTimeUpdate);

    let captionObserver = null;
    if (binding.playerEl && typeof MutationObserver === "function") {
      captionObserver = new MutationObserver((mutations) => {
        if (!this.#currentActiveSubtitle) return;
        if (mutations.some((mutation) => !isKissOnlyMutation(mutation))) {
          scheduleMutationSync();
        }
      });
      captionObserver.observe(binding.playerEl, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    binding.cleanupNativeCaptionSync = () => {
      binding.videoEl?.removeEventListener("timeupdate", onTimeUpdate);
      captionObserver?.disconnect();
      if (mutationRafId !== null) {
        cancelAnimationFrame(mutationRafId);
        mutationRafId = null;
      }
    };
  }

  #enforceHiddenTextTracks(binding) {
    const textTracks = binding?.videoEl?.textTracks;
    if (!textTracks) return;

    const needCueDelivery =
      binding.sourceMode === "texttrack" ||
      this.#activeSourceMode === "texttrack";
    const primaryTrack = needCueDelivery
      ? this.#selectPrimaryCaptionTextTrack(binding)
      : null;

    this.#withTrackModeMutation(binding, () => {
      for (let i = 0; i < textTracks.length; i += 1) {
        const track = textTracks[i];
        if (!isCaptionTextTrack(track)) continue;
        if (
          track.mode === "showing" ||
          (needCueDelivery &&
            track === primaryTrack &&
            track.mode === "disabled")
        ) {
          if (!binding.savedTrackModes.has(track) || track.mode === "showing") {
            binding.savedTrackModes.set(track, track.mode);
          }
          track.mode = "hidden";
        }
      }
    });
  }

  /**
   * 字幕切换或原生字幕变化回调：安全标记 X 原生 React DOM 字幕最内层节点（绝不移除 React 节点，绝不标记外层祖先链）。
   * 若最内层字幕节点的直接父节点属于紧贴包裹的深色胶囊背景层（同匹配、无交互控件、无多余内容），仅上移一层隐藏该胶囊以避免留下空黑框。
   *
   * @param {object} binding 活跃视频绑定对象。
   * @param {object|null} subtitle 当前激活的双语字幕条目。
   */
  #syncNativeDomCaptionHiding(binding, subtitle) {
    this.#currentActiveSubtitle = subtitle || null;
    if (!binding?.nativeHiddenActive || !binding.playerEl?.isConnected) return;

    const playerEl = binding.playerEl;
    const videoEl = binding.videoEl;

    // 若之前标记过的节点已卸载或被 React 复用来挂载交互控件，立即解除隐藏
    for (const node of Array.from(binding.hiddenCaptionNodes)) {
      if (
        !node?.isConnected ||
        node.matches?.(INTERACTIVE_DESCENDANT_SELECTOR) ||
        node.querySelector?.(INTERACTIVE_DESCENDANT_SELECTOR) ||
        hasInteractiveAncestorWithin(node, playerEl, videoEl)
      ) {
        node?.removeAttribute?.("data-kiss-hidden-caption");
        binding.hiddenCaptionNodes.delete(node);
      }
    }

    const playerRect = playerEl.getBoundingClientRect();
    const hasPlayerGeometry = playerRect.height > 0 && playerRect.width > 0;
    const targetNorm = subtitle?.text
      ? normalizeOverlayMatchText(subtitle.text)
      : "";
    const canMatchText = targetNorm.length >= 3;

    const matchedElements = [];
    const matchedRects = new Map();
    const candidates = playerEl.querySelectorAll("div, span, p");
    for (const el of candidates) {
      if (isKissExtensionNode(el)) {
        continue;
      }

      if (
        el.matches(INTERACTIVE_DESCENDANT_SELECTOR) ||
        el.querySelector(INTERACTIVE_DESCENDANT_SELECTOR) ||
        hasInteractiveAncestorWithin(el, playerEl, videoEl)
      ) {
        continue;
      }

      let elRect = null;
      if (hasPlayerGeometry) {
        elRect = el.getBoundingClientRect();
        if (
          elRect.height <= 0 ||
          elRect.width <= 0 ||
          elRect.height > playerRect.height * 0.65
        ) {
          continue;
        }
      }

      const isKnownCaptionTestId = hasKnownCaptionTestId(el);

      let shouldHide = isKnownCaptionTestId;
      if (!shouldHide && canMatchText) {
        const elText = normalizeOverlayMatchText(el.textContent);
        if (elText.length >= 3) {
          if (elText === targetNorm) {
            shouldHide = true;
          } else {
            const isInLowerRegion =
              !hasPlayerGeometry ||
              (elRect &&
                elRect.top >= playerRect.top + playerRect.height * 0.45);
            if (isInLowerRegion) {
              if (elText.length >= 4 && targetNorm.includes(elText)) {
                // 合并后的双语长句包含当前推进的原生短 cue
                shouldHide = true;
              } else {
                const minLen = Math.min(elText.length, targetNorm.length);
                const maxLen = Math.max(elText.length, targetNorm.length);
                if (
                  minLen >= 6 &&
                  minLen / maxLen >= 0.45 &&
                  elText.includes(targetNorm)
                ) {
                  shouldHide = true;
                }
              }
            }
          }
        }
      }

      if (shouldHide) {
        matchedElements.push(el);
        if (elRect) matchedRects.set(el, elRect);
      }
    }

    // 仅标记最内层匹配节点，绝不沿着整个 DOM 祖先链向上标记外层容器
    const matchedSet = new Set(matchedElements);
    const innermostMatches = matchedElements.filter(
      (el) =>
        !matchedElements.some((other) => other !== el && el.contains(other))
    );

    const nodesToHide = new Set();
    for (const el of innermostMatches) {
      let targetNode = el;
      const parent = el.parentElement;
      if (
        parent &&
        parent !== playerEl &&
        matchedSet.has(parent) &&
        !hasKnownCaptionTestId(el) &&
        hasVisibleBackground(parent)
      ) {
        const elRect = matchedRects.get(el);
        const parentRect = matchedRects.get(parent);
        const fitsTightPill =
          !hasPlayerGeometry ||
          (elRect &&
            parentRect &&
            parentRect.height <= playerRect.height * 0.3 &&
            parentRect.height - elRect.height <= 32 &&
            parentRect.width - elRect.width <= 48);
        if (fitsTightPill) {
          targetNode = parent;
        }
      }
      nodesToHide.add(targetNode);
    }

    // 若之前仅按文本匹配的节点已不再匹配当前激活字幕且包含非空无关文本（React 节点复用），及时恢复可见性
    if (canMatchText) {
      for (const node of Array.from(binding.hiddenCaptionNodes)) {
        if (nodesToHide.has(node) || hasKnownCaptionTestId(node)) continue;
        const nodeText = normalizeOverlayMatchText(node.textContent);
        if (nodeText && !matchedSet.has(node)) {
          node.removeAttribute("data-kiss-hidden-caption");
          binding.hiddenCaptionNodes.delete(node);
        }
      }
    }

    for (const el of nodesToHide) {
      if (!binding.hiddenCaptionNodes.has(el)) {
        el.setAttribute("data-kiss-hidden-caption", "1");
        binding.hiddenCaptionNodes.add(el);
      }
    }
  }

  #clearNativeVideoFullscreenTrack(binding) {
    if (binding) {
      binding.lastFsCueKey = null;
    }
    const track = binding?.fsFallbackTrack;
    if (!track) return;
    try {
      const cues = track.cues ? Array.from(track.cues) : [];
      for (const cue of cues) {
        track.removeCue(cue);
      }
    } catch {
      // 忽略已卸载轨道的 cue 清理异常
    }
    this.#withTrackModeMutation(binding, () => {
      try {
        track.mode = "disabled";
      } catch {
        // 忽略已卸载轨道异常
      }
    });
  }

  /**
   * 仅当 `<video>` 元素本身进入浏览器原生全屏时，DOM 覆层无法渲染在 top-layer 上方；
   * 此时通过带内部标识的专用 TextTrack 同步渲染双语 VTTCue 作为兜底，退出原生全屏即清空禁用。
   *
   * @param {object} binding 活跃视频绑定对象。
   * @param {{subtitle: object, originText: string, transText: string}|null} payload 当前渲染字幕。
   */
  #syncNativeVideoFullscreenCue(binding, payload) {
    if (!binding?.videoEl) return;
    if (getFullscreenElement() !== binding.videoEl) {
      if (binding.fsFallbackTrack) {
        this.#clearNativeVideoFullscreenTrack(binding);
      } else {
        binding.lastFsCueKey = null;
      }
      if (binding.nativeHiddenActive) {
        binding.videoEl.classList.add("kiss-x-hide-native-cue");
      }
      return;
    }

    if (typeof VTTCue !== "function") return;
    binding.videoEl.classList.remove("kiss-x-hide-native-cue");

    let track = binding.fsFallbackTrack;
    if (!track && binding.videoEl.textTracks?.length) {
      for (let i = 0; i < binding.videoEl.textTracks.length; i += 1) {
        const candidate = binding.videoEl.textTracks[i];
        if (candidate?.[IMMER_FS_TRACK_FLAG] === true) {
          track = candidate;
          binding.fsFallbackTrack = track;
          break;
        }
      }
    }
    if (!track && typeof binding.videoEl.addTextTrack === "function") {
      this.#withTrackModeMutation(binding, () => {
        track = binding.videoEl.addTextTrack("subtitles", "ImmerTranslate");
        if (track) {
          track[IMMER_FS_TRACK_FLAG] = true;
        }
      });
      binding.fsFallbackTrack = track || null;
    }
    if (!track) return;

    let nextCue = null;
    if (payload?.subtitle) {
      const { subtitle, originText = "", transText = "" } = payload;
      const showOrigin = this.#setting.isBilingual || !transText;
      const lines = [];
      if (showOrigin && transText) {
        if (this.#setting.displayOrder === "translation-first") {
          lines.push(transText, originText);
        } else {
          lines.push(originText, transText);
        }
      } else if (transText) {
        lines.push(transText);
      } else if (showOrigin && originText) {
        lines.push(originText);
      }

      const cueText = lines.filter(Boolean).join("\n");
      const startSec = Number(subtitle.start) / 1000;
      const endSec = Number(subtitle.end) / 1000;
      if (
        cueText &&
        Number.isFinite(startSec) &&
        Number.isFinite(endSec) &&
        endSec > startSec
      ) {
        nextCue = { startSec, endSec, cueText };
      }
    }

    const nextKey = nextCue
      ? `${nextCue.startSec}|${nextCue.endSec}|${nextCue.cueText}`
      : "empty";

    if (track.mode === "showing" && binding.lastFsCueKey === nextKey) {
      return;
    }

    if (track.mode !== "showing") {
      this.#withTrackModeMutation(binding, () => {
        try {
          track.mode = "showing";
        } catch {
          // 忽略异常
        }
      });
    }

    try {
      const existing = track.cues ? Array.from(track.cues) : [];
      for (const cue of existing) {
        track.removeCue(cue);
      }
    } catch {
      // 忽略清理异常
    }

    if (!nextCue) {
      binding.lastFsCueKey = "empty";
      return;
    }

    try {
      track.addCue(
        new VTTCue(nextCue.startSec, nextCue.endSec, nextCue.cueText)
      );
      binding.lastFsCueKey = nextKey;
    } catch {
      binding.lastFsCueKey = null;
      // 忽略非法时间轴异常
    }
  }

  /**
   * 立即恢复原生 TextTrack 模式、::cue 类名以及所有被标记的原生 DOM 字幕层。
   *
   * @param {object} binding 目标视频绑定对象。
   */
  #restoreNativeCaptions(binding) {
    if (!binding) return;
    binding.nativeHiddenActive = false;
    binding.lastRenderedSubtitle = null;
    this.#clearNativeVideoFullscreenTrack(binding);

    binding.cleanupNativeCaptionSync?.();
    binding.cleanupNativeCaptionSync = null;

    binding.videoEl?.classList?.remove("kiss-x-hide-native-cue");
    binding.playerEl?.removeAttribute?.("data-kiss-x-active");

    for (const node of binding.hiddenCaptionNodes) {
      node?.removeAttribute?.("data-kiss-hidden-caption");
    }
    binding.hiddenCaptionNodes.clear();

    const savedEntries = [...binding.savedTrackModes.entries()];
    binding.savedTrackModes.clear();

    if (savedEntries.length > 0) {
      this.#withTrackModeMutation(binding, () => {
        for (const [track, savedMode] of savedEntries) {
          try {
            track.mode = savedMode;
          } catch {
            // 忽略已卸载轨道的异常
          }
        }
      });
    }
  }

  #updateActiveUiMenu() {
    if (!this.#activeVideoEl) return;
    this.#bindings.get(this.#activeVideoEl)?.ui?.updateMenuProps();
  }

  #updateAllUiMenus() {
    for (const videoEl of this.#trackedVideos) {
      this.#bindings.get(videoEl)?.ui?.updateMenuProps();
    }
  }

  #getMenuPropsForBinding(binding) {
    const isActive = this.#activeVideoEl === binding.videoEl;
    const isTranslatingThisVideo =
      isActive && this.#getEffectiveAutoTranslate(binding);
    const mode = isActive ? this.#activeSourceMode : binding.sourceMode;
    const isFullVttMode = mode !== "texttrack";
    const { transApis, apiSlug, segSlug, isBilingual, aiContextSlug } =
      this.#setting;

    return {
      i18n: this.#i18n,
      updateSetting: (payload) => this.updateSetting(payload, binding),
      downloadSubtitle: () => this.downloadSubtitle(binding),
      transApis,
      progressed: isTranslatingThisVideo ? this.#progressedNum : 0,
      showAiSegmentation: isFullVttMode,
      showAiContext: isFullVttMode,
      formData: {
        apiSlug,
        segSlug,
        isBilingual,
        autoTranslate: isTranslatingThisVideo,
        aiContextSlug,
      },
    };
  }

  /**
   * 响应播放器快捷菜单内的设置变更。
   *
   * @public
   * @param {{ name: string, value: * }} param0 设置键值对。
   * @param {object} [sourceBinding] 触发操作的视频绑定（缺省为当前激活视频）。
   */
  updateSetting({ name, value }, sourceBinding = null) {
    const targetBinding =
      sourceBinding ||
      (this.#activeVideoEl ? this.#bindings.get(this.#activeVideoEl) : null);

    if (name === "autoTranslate") {
      const nextVal = Boolean(value);

      if (!nextVal) {
        if (this.#defaultAutoTranslate) {
          this.#setting.autoTranslate = false;
          for (const videoEl of this.#trackedVideos) {
            const binding = this.#bindings.get(videoEl);
            if (!binding) continue;
            this.#clearAutoplayTimer(binding);
            binding.userAutoTranslateOverride = null;
          }
          this.#stopActiveTranslationKeepCache();
        } else {
          if (targetBinding) {
            this.#clearAutoplayTimer(targetBinding);
            targetBinding.userAutoTranslateOverride = false;
          }
          if (targetBinding && this.#activeVideoEl === targetBinding.videoEl) {
            this.#stopActiveTranslationKeepCache();
          }
        }
        this.#updateAllUiMenus();
      } else {
        if (this.#defaultAutoTranslate) {
          this.#setting.autoTranslate = true;
        } else {
          // 手动模式下仅针对当前视频开启覆盖，不修改全局 autoTranslate，防止后续 feed 视频自动翻译
          for (const videoEl of this.#trackedVideos) {
            const binding = this.#bindings.get(videoEl);
            if (!binding || binding === targetBinding) continue;
            this.#clearAutoplayTimer(binding);
            if (binding.userAutoTranslateOverride === true) {
              binding.userAutoTranslateOverride = null;
            }
          }
        }
        if (targetBinding) {
          targetBinding.userAutoTranslateOverride = true;
        }
        this.#updateAllUiMenus();
        if (targetBinding) {
          if (this.#activeVideoEl === targetBinding.videoEl) {
            this.#resumeActiveTranslation(targetBinding);
          } else {
            this.#activateVideo(targetBinding);
          }
        }
      }
      return;
    }

    if (this.#setting[name] === value) return;

    if (name === "apiSlug") {
      const apiSetting = this.#setting.transApis?.find(
        (api) => api.apiSlug === value && !api.isDisabled
      );
      if (!apiSetting) return;

      const previousApiSlug = this.#setting.apiSlug;
      this.#setting.apiSlug = value;
      this.#setting.apiSetting = apiSetting;
      this.#hasRuntimeApiOverride = true;
      this.#updateAllUiMenus();

      this.#reProcessActive({ previousApiSlug });
      return;
    }

    this.#setting[name] = value;
    this.#updateAllUiMenus();

    if (name === "isBilingual") {
      this.#managerInstance?.updateSetting({ isBilingual: value });
    } else if (name === "segSlug") {
      this.#reProcessActive();
    } else if (name === "aiContextSlug") {
      this.#reProcessActiveWithContext();
    }
  }

  #stopActiveTranslationKeepCache() {
    this.#processingVersion += 1;
    this.#subtitleAbortController?.abort();
    this.#subtitleAbortController = null;
    this.#isInitialTrackLoading = false;
    this.#aiChunkScheduler = null;
    this.#subtitles = [];
    this.#setProgressed(0);
    clearMsgHistory(this.#setting.apiSlug);
    this.#destroyManager();
  }

  async #runCachedEventsPipeline(
    binding,
    { enrichContext = false, notificationKey = null } = {}
  ) {
    if (!binding || !this.#flatEvents.length) return;

    if (notificationKey) {
      binding.ui?.showNotification(this.#i18n(notificationKey));
    }

    const processingVersion = (this.#processingVersion += 1);
    this.#isInitialTrackLoading = true;
    this.#subtitleAbortController?.abort();
    const abortController = new AbortController();
    this.#subtitleAbortController = abortController;
    this.#aiChunkScheduler = null;
    this.#subtitles = [];
    this.#setProgressed(0);
    binding.hasTranslationError = false;
    binding.translationErrorReason = "";
    binding.ui?.setErrorIndicator(false, "");
    this.#destroyManager();
    clearMsgHistory(this.#setting.apiSlug);
    if (enrichContext) {
      this.#docInfo = buildVideoDocInfo(binding.videoEl);
    }

    try {
      if (enrichContext) {
        await this.#enrichDocInfoWithAI(
          this.#flatEvents,
          processingVersion,
          binding
        );
        if (this.#isStaleProcessing(processingVersion)) return;
      }

      await this.#processEvents({
        videoId: this.#activeMediaKey,
        flatEvents: this.#flatEvents,
        fromLang: this.#fromLang,
        processingVersion,
        signal: abortController.signal,
        binding,
      });
    } finally {
      if (!this.#isStaleProcessing(processingVersion)) {
        this.#isInitialTrackLoading = false;
        this.#drainPendingDirectVtts(binding);
      }
    }
  }

  async #resumeActiveTranslation(binding) {
    if (!binding || this.#activeVideoEl !== binding.videoEl) return;

    if (this.#activeSourceMode === "texttrack") {
      if (this.#canUpgradeTextTrackToHls(binding)) {
        await this.#activateVideo(binding, { forceReload: true });
        return;
      }
      this.#activateLiveTextTrackMode(binding);
      return;
    }

    const nextTrackKey = this.#resolveBestHlsTrackKey(binding);
    if (
      nextTrackKey &&
      nextTrackKey !== this.#activeTrackKey &&
      nextTrackKey !== binding.degradedHlsTrackKey
    ) {
      await this.#activateVideo(binding, { forceReload: true });
      return;
    }

    if (this.#handleSameLangSkip(binding, this.#fromLang)) {
      return;
    }
    binding.sameLangNotifiedKey = null;

    if (!this.#flatEvents.length) {
      await this.#activateVideo(binding, { forceReload: true });
      return;
    }

    await this.#runCachedEventsPipeline(binding, { enrichContext: true });
  }

  #reProcessActive({ previousApiSlug = null } = {}) {
    const activeBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;
    if (!activeBinding || !this.#getEffectiveAutoTranslate(activeBinding)) {
      return;
    }

    if (previousApiSlug && previousApiSlug !== this.#setting.apiSlug) {
      clearMsgHistory(previousApiSlug);
    }
    clearMsgHistory(this.#setting.apiSlug);

    if (this.#activeSourceMode === "texttrack") {
      if (this.#handleSameLangSkip(activeBinding, this.#fromLang)) {
        return;
      }
      activeBinding.sameLangNotifiedKey = null;

      // TextTrack 兜底模式切换翻译服务或目标语言时，清空旧译文并重建管理器立即重翻
      for (const sub of this.#subtitles) {
        sub.translation = "";
        sub._translateFailed = false;
        sub._isDraftTranslation = false;
        sub.isTranslating = false;
      }
      activeBinding.hasTranslationError = false;
      activeBinding.translationErrorReason = "";
      activeBinding.ui?.setErrorIndicator(false, "");
      this.#destroyManager();
      if (this.#subtitles.length > 0) {
        this.#startManager(activeBinding);
      } else {
        this.#activateLiveTextTrackMode(activeBinding);
      }
      return;
    }

    if (!this.#flatEvents.length) return;

    this.#runCachedEventsPipeline(activeBinding, {
      notificationKey: "starting_reprocess_events",
    });
  }

  async #reProcessActiveWithContext() {
    const activeBinding = this.#activeVideoEl
      ? this.#bindings.get(this.#activeVideoEl)
      : null;
    if (
      !activeBinding ||
      this.#activeSourceMode !== "hls" ||
      !this.#getEffectiveAutoTranslate(activeBinding) ||
      !this.#flatEvents.length
    ) {
      return;
    }

    await this.#runCachedEventsPipeline(activeBinding, { enrichContext: true });
  }

  /**
   * 导出当前活跃视频的双语 VTT 字幕文件。
   *
   * @public
   * @param {object} [sourceBinding] 触发下载的视频绑定。
   */
  downloadSubtitle(sourceBinding = null) {
    if (
      sourceBinding &&
      this.#activeVideoEl &&
      sourceBinding.videoEl !== this.#activeVideoEl
    ) {
      return;
    }
    if (!this.#subtitles.length) {
      logger.debug("X Provider: The subtitle is not yet ready.");
      return;
    }

    try {
      const activeBinding = this.#activeVideoEl
        ? this.#bindings.get(this.#activeVideoEl)
        : null;
      const mediaTag = activeBinding?.mediaId || "video";
      const vtt = buildBilingualVtt(this.#subtitles);
      downloadBlobFile(vtt, `immer-subtitles-x-${mediaTag}_${Date.now()}.vtt`);
    } catch (error) {
      logger.info("X Provider: download subtitles failed:", error);
    }
  }

  /**
   * 响应设置页持久化存储变更，热更新样式、位置、双语显示、目标语言、翻译参数、按钮显隐与总开关。
   *
   * @public
   * @param {object} [nextSetting={}] 最新合成后的字幕运行配置。
   */
  applyStoredSetting(nextSetting = {}) {
    if (!nextSetting || typeof nextSetting !== "object") return;

    const prevUiLang = this.#setting.uiLang;
    const prevHideBtn = this.#setting.hideSubtitleButton;
    const prevEnabled = this.#setting.enabled;
    const prevToLang = this.#setting.toLang;
    const prevTranslateVariants = this.#setting.translateVariants;
    const stylePatch = {};
    const hotKeys = [
      "windowStyle",
      "originStyle",
      "translationStyle",
      "positionRatio",
      "isBilingual",
      "displayOrder",
      "translateVariants",
      "parseLatex",
      "preTrans",
    ];

    hotKeys.forEach((key) => {
      if (key in nextSetting && this.#setting[key] !== nextSetting[key]) {
        this.#setting[key] = nextSetting[key];
        stylePatch[key] = nextSetting[key];
      }
    });

    const runtimeConfigKeys = [
      "segSlug",
      "aiContextSlug",
      "throttleTrans",
      "longSentenceThreshold",
      "chunkLength",
      "segPromptMode",
      "segPromptSlug",
      "forceSubtitleRetranslate",
    ];
    runtimeConfigKeys.forEach((key) => {
      if (key in nextSetting && this.#setting[key] !== nextSetting[key]) {
        this.#setting[key] = nextSetting[key];
      }
    });

    let flippedAutoTranslateTrue = false;
    let flippedAutoTranslateFalse = false;
    if (
      "autoTranslate" in nextSetting &&
      Boolean(nextSetting.autoTranslate) !== this.#defaultAutoTranslate
    ) {
      this.#defaultAutoTranslate = Boolean(nextSetting.autoTranslate);
      this.#setting.autoTranslate = this.#defaultAutoTranslate;
      flippedAutoTranslateTrue = this.#defaultAutoTranslate;
      flippedAutoTranslateFalse = !this.#defaultAutoTranslate;
    }

    let langPolicyChanged = false;
    if ("toLang" in nextSetting && nextSetting.toLang !== prevToLang) {
      this.#setting.toLang = nextSetting.toLang;
      stylePatch.toLang = nextSetting.toLang;
      langPolicyChanged = true;
    }
    if (
      "translateVariants" in nextSetting &&
      nextSetting.translateVariants !== prevTranslateVariants
    ) {
      langPolicyChanged = true;
    }
    if (langPolicyChanged) {
      for (const videoEl of this.#trackedVideos) {
        const binding = this.#bindings.get(videoEl);
        if (binding) binding.sameLangNotifiedKey = null;
      }
    }

    if ("showLoadNotification" in nextSetting) {
      this.#setting.showLoadNotification = nextSetting.showLoadNotification;
      if (nextSetting.showLoadNotification === false) {
        for (const videoEl of this.#trackedVideos) {
          this.#bindings.get(videoEl)?.ui?.hideNotification();
        }
      }
    }
    if (nextSetting.transApis) this.#setting.transApis = nextSetting.transApis;
    if (nextSetting.prompts && nextSetting.prompts !== this.#setting.prompts) {
      this.#setting.prompts = nextSetting.prompts;
      stylePatch.prompts = nextSetting.prompts;
    }
    if (!this.#hasRuntimeApiOverride && nextSetting.apiSetting) {
      if (this.#setting.apiSlug !== nextSetting.apiSlug) {
        this.#setting.apiSlug = nextSetting.apiSlug;
        stylePatch.apiSlug = nextSetting.apiSlug;
      }
      if (this.#setting.apiSetting !== nextSetting.apiSetting) {
        this.#setting.apiSetting = nextSetting.apiSetting;
        stylePatch.apiSetting = nextSetting.apiSetting;
      }
    }
    if (nextSetting.uiLang && nextSetting.uiLang !== prevUiLang) {
      this.#setting.uiLang = nextSetting.uiLang;
      this.#i18n = newI18n(nextSetting.uiLang);
    }

    let flippedEnabledTrue = false;
    if ("enabled" in nextSetting && nextSetting.enabled !== prevEnabled) {
      this.#setting.enabled = nextSetting.enabled;
      if (nextSetting.enabled === false) {
        this.#bootstrapAbortController?.abort();
        this.#bootstrapAbortController = null;
        this.#deactivateActiveVideo();
        for (const videoEl of this.#trackedVideos) {
          const binding = this.#bindings.get(videoEl);
          if (!binding) continue;
          this.#clearAutoplayTimer(binding);
          this.#restoreNativeCaptions(binding);
          binding.ui?.removeToggleButton();
          binding.ui?.hideNotification();
        }
      } else {
        flippedEnabledTrue = true;
        this.#scanVideos();
        for (const videoEl of this.#trackedVideos) {
          const binding = this.#bindings.get(videoEl);
          if (!binding || !this.#isCaptioned(binding)) continue;
          this.#ensureUiForBinding(binding);
          this.#maybeScheduleActivation(videoEl);
        }
        if (!this.#hasRunBootstrap) {
          this.#runPerformanceBootstrap();
        }
      }
    }

    if (
      "hideSubtitleButton" in nextSetting &&
      nextSetting.hideSubtitleButton !== prevHideBtn
    ) {
      this.#setting.hideSubtitleButton = nextSetting.hideSubtitleButton;
      if (this.#setting.enabled !== false) {
        for (const videoEl of this.#trackedVideos) {
          this.#bindings.get(videoEl)?.ui?.syncButtonVisibility();
        }
      }
    }

    if (Object.keys(stylePatch).length > 0) {
      this.#managerInstance?.updateSetting(stylePatch);
    }

    if (flippedAutoTranslateFalse && this.#setting.enabled !== false) {
      for (const videoEl of this.#trackedVideos) {
        const binding = this.#bindings.get(videoEl);
        if (binding) {
          this.#clearAutoplayTimer(binding);
        }
      }
      const activeBinding = this.#activeVideoEl
        ? this.#bindings.get(this.#activeVideoEl)
        : null;
      if (activeBinding && activeBinding.userAutoTranslateOverride !== true) {
        this.#stopActiveTranslationKeepCache();
      }
    }

    if (
      langPolicyChanged &&
      !flippedEnabledTrue &&
      this.#setting.enabled !== false
    ) {
      const activeBinding = this.#activeVideoEl
        ? this.#bindings.get(this.#activeVideoEl)
        : null;
      if (activeBinding && this.#getEffectiveAutoTranslate(activeBinding)) {
        if (this.#activeSourceMode === "hls") {
          this.#activateVideo(activeBinding, { forceReload: true });
        } else if (this.#activeSourceMode === "texttrack") {
          let upgradedToHls = false;
          if (activeBinding.degradedHlsTrackKey) {
            this.#evaluateCaptionAvailability(activeBinding);
            if (this.#activeSourceMode === "hls") {
              upgradedToHls = true;
            } else if (this.#canUpgradeTextTrackToHls(activeBinding)) {
              this.#activateVideo(activeBinding, { forceReload: true });
              upgradedToHls = true;
            }
          }
          if (!upgradedToHls) {
            this.#reProcessActive();
          }
        }
      } else if (!this.#activeVideoEl) {
        for (const videoEl of this.#trackedVideos) {
          const binding = this.#bindings.get(videoEl);
          if (binding && this.#isCaptioned(binding)) {
            this.#maybeScheduleActivation(videoEl);
          }
        }
      }
    } else if (
      flippedAutoTranslateTrue &&
      !flippedEnabledTrue &&
      this.#setting.enabled !== false &&
      !this.#managerInstance
    ) {
      for (const videoEl of this.#trackedVideos) {
        const binding = this.#bindings.get(videoEl);
        if (binding && this.#isCaptioned(binding)) {
          this.#maybeScheduleActivation(videoEl);
        }
      }
    }

    this.#updateAllUiMenus();
  }
}

/**
 * X.com 字幕模块单例初始化入口，与 YouTubeInitializer 保持一致契约。
 *
 * @param {object} setting 字幕模块运行配置。
 * @returns {Promise<XCaptionProvider>}
 */
export const XInitializer = (() => {
  let provider = null;

  return async (setting) => {
    if (provider) {
      return provider;
    }

    logger.info("X Bilingual Subtitle Provider: Initializing...");
    provider = new XCaptionProvider(setting);
    provider.initialize();
    return provider;
  };
})();
