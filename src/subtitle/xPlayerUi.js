import React from "react";
import ReactDOM from "react-dom/client";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { newI18n } from "../config";
import { createLogoSVG } from "../libs/svg.js";
import { resolveM3Colors } from "../styles/m3";
import { Menus } from "./Menus.js";
import {
  extractErrorReason,
  formatSubtitleButtonLabel,
  PlayerNotice,
} from "./playerNotice.js";

/**
 * X.com (Twitter) 播放器 UI 层与布局适配器。
 * 严格避免使用 innerHTML 以满足 X.com Trusted Types CSP；
 * 菜单以视口 fixed 传送门挂载在 Shadow DOM 内，避免被 feed 视频圆角容器 overflow: hidden 裁剪。
 */

const DARK_M3_COLORS = resolveM3Colors("dark");
const X_PLAYER_UI_STYLE_ID = "kiss-x-player-ui-style";
const MIN_CONTROL_BAR_HEIGHT = 36;
const MAX_CONTROL_BAR_HEIGHT = 88;
const FALLBACK_CONTROL_BAR_HEIGHT = 52;
const MENU_FALLBACK_WIDTH = 296;
const MENU_FALLBACK_HEIGHT = 300;
const MENU_VIEWPORT_MARGIN = 8;
const MENU_ANCHOR_GAP = 8;

function ensureXPlayerUiStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(X_PLAYER_UI_STYLE_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = X_PLAYER_UI_STYLE_ID;
  styleEl.textContent = `
.kiss-subtitle-controls .kiss-subtitle-button:focus {
  outline: none;
}
.kiss-subtitle-controls .kiss-subtitle-button:focus-visible {
  outline: 2px solid ${DARK_M3_COLORS.primary};
  outline-offset: 2px;
  opacity: 1 !important;
}
@media (forced-colors: active) {
  .kiss-subtitle-controls .kiss-subtitle-button:focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }
}
`;
  (document.head || document.documentElement)?.appendChild(styleEl);
}

/**
 * 获取当前处于浏览器全屏 top-layer 的根节点（兼容 WebKit 前缀）。
 *
 * @returns {Element|null}
 */
export function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

/**
 * 判断容器节点是否处于真实播放器全屏（排除整页 documentElement/body 全屏）范围内。
 *
 * @param {Element|null} el 播放器或字幕挂载容器。
 * @returns {boolean}
 */
function isFullscreenPlayerContainer(el) {
  const fsEl = getFullscreenElement();
  return Boolean(
    el &&
      fsEl &&
      (fsEl === el || fsEl.contains?.(el)) &&
      fsEl !== document.documentElement &&
      fsEl !== document.body
  );
}

/**
 * 解析 X.com 视频所属的播放器外层容器。
 * 全屏模式下优先返回包含 `<video>` 的全屏容器根节点，确保字幕与按钮处于浏览器 top-layer 内可见。
 *
 * @param {HTMLVideoElement|null} videoEl 原生视频节点。
 * @returns {HTMLElement|null}
 */
export function resolveXPlayerContainer(videoEl) {
  if (!videoEl) return null;
  const baseContainer =
    videoEl.closest?.('[data-testid="videoPlayer"]') ||
    videoEl.closest?.('[data-testid="videoComponent"]') ||
    videoEl.parentElement ||
    null;

  const fsEl = getFullscreenElement();
  if (
    fsEl &&
    fsEl !== videoEl &&
    fsEl.tagName !== "VIDEO" &&
    fsEl.contains?.(videoEl)
  ) {
    // 若全屏根节点位于 baseContainer 内部（!fsEl.contains(baseContainer)），
    // 或全屏根节点本身就是视频播放器容器，必须挂载到 fsEl 内部以防被浏览器全屏层遮挡。
    if (
      !baseContainer ||
      !fsEl.contains(baseContainer) ||
      fsEl.matches?.(
        '[data-testid="videoPlayer"], [data-testid="videoComponent"]'
      )
    ) {
      return fsEl;
    }
  }

  return baseContainer;
}

/**
 * 检查节点及其在播放器容器内的祖先链是否处于可见状态（非隐藏、非透明）。
 *
 * @param {HTMLElement|null} el 待检测节点。
 * @param {HTMLElement} playerRoot 播放器根节点边界。
 * @returns {boolean}
 */
function isElementVisibleInPlayer(el, playerRoot) {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;

  let current = el;
  let depth = 0;
  while (current && current !== playerRoot && depth < 14) {
    if (current.getAttribute?.("aria-hidden") === "true") {
      return false;
    }
    const style = getComputedStyle(current);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) <= 0.05
    ) {
      return false;
    }
    current = current.parentElement;
    depth += 1;
  }

  return true;
}

/**
 * 测量 X.com 播放器底部控制条的可见状态与占高，用于双语字幕自动上浮避让。
 *
 * @param {HTMLElement|null} playerRoot 播放器根节点。
 * @returns {{ isHidden: boolean, height: number }}
 */
function measureXControlBarOffset(playerRoot) {
  if (!playerRoot || !playerRoot.isConnected) {
    return { isHidden: true, height: 0 };
  }

  const playerRect = playerRoot.getBoundingClientRect();
  if (playerRect.height <= 0) {
    return { isHidden: true, height: 0 };
  }

  const clampHeight = (rawHeight) => {
    if (!Number.isFinite(rawHeight) || rawHeight <= 0) {
      return FALLBACK_CONTROL_BAR_HEIGHT;
    }
    return Math.min(
      MAX_CONTROL_BAR_HEIGHT,
      Math.max(MIN_CONTROL_BAR_HEIGHT, Math.round(rawHeight))
    );
  };

  // 优先检测 X 播放器进度条滑块
  const slider = playerRoot.querySelector(
    '[role="slider"], [data-testid="scrubber"]'
  );
  if (slider && isElementVisibleInPlayer(slider, playerRoot)) {
    const sliderRect = slider.getBoundingClientRect();
    const measured = playerRect.bottom - sliderRect.top + 8;
    if (measured > 0 && measured <= playerRect.height * 0.5) {
      return { isHidden: false, height: clampHeight(measured) };
    }
    return { isHidden: false, height: FALLBACK_CONTROL_BAR_HEIGHT };
  }

  // 兜底检测位于播放器底部 96px 内的原生控制按钮（排除插件自身注入节点）
  const buttons = playerRoot.querySelectorAll(
    'button[aria-label], [role="button"][aria-label]'
  );
  let highestTop = null;
  for (const btn of buttons) {
    if (
      btn.closest(".kiss-subtitle-controls") ||
      btn.closest(".kiss-caption-container")
    ) {
      continue;
    }
    if (!isElementVisibleInPlayer(btn, playerRoot)) continue;
    const btnRect = btn.getBoundingClientRect();
    const distFromBottom = playerRect.bottom - btnRect.top;
    if (distFromBottom > 0 && distFromBottom <= 96) {
      if (highestTop === null || btnRect.top < highestTop) {
        highestTop = btnRect.top;
      }
    }
  }

  if (highestTop !== null) {
    const measured = playerRect.bottom - highestTop + 8;
    return { isHidden: false, height: clampHeight(measured) };
  }

  return { isHidden: true, height: 0 };
}

/**
 * 创建符合 BilingualSubtitleManager 契约的 X.com 播放器布局适配器。
 *
 * @param {HTMLVideoElement} videoEl 目标视频元素。
 * @returns {object} layoutAdapter 实现。
 */
export function createXLayoutAdapter(videoEl) {
  return {
    getContainerZIndex(mountContainer) {
      return isFullscreenPlayerContainer(mountContainer) ? "2147483640" : null;
    },
    getMountContainer(targetVideoEl) {
      return resolveXPlayerContainer(targetVideoEl || videoEl);
    },
    getPlayerRoot(targetVideoEl, mountContainer) {
      return (
        resolveXPlayerContainer(targetVideoEl || videoEl) ||
        mountContainer ||
        null
      );
    },
    getControlBarOffset(playerRoot) {
      return measureXControlBarOffset(playerRoot);
    },
    observeControlBar(playerRoot, onChange) {
      if (!playerRoot || typeof onChange !== "function") return null;

      let rafId = null;
      const scheduleChange = () => {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          onChange();
        });
      };

      const isKissNode = (node) => {
        const el =
          node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        return Boolean(
          el?.closest?.(
            ".kiss-caption-container, .kiss-subtitle-controls, .kiss-notification"
          )
        );
      };

      const isRelevantMutation = (mutation) => {
        if (!mutation) return false;
        if (isKissNode(mutation.target)) return false;

        if (mutation.type === "childList") {
          const changedNodes = [
            ...mutation.addedNodes,
            ...mutation.removedNodes,
          ];
          if (
            changedNodes.length > 0 &&
            changedNodes.every((node) => isKissNode(node))
          ) {
            return false;
          }
          return true;
        }

        if (mutation.type === "attributes") {
          const el =
            mutation.target?.nodeType === Node.ELEMENT_NODE
              ? mutation.target
              : null;
          if (!el) return false;
          // 忽略进度条内部填充/滑块播放期间的逐帧样式变更
          const slider = el.closest?.(
            '[role="slider"], [data-testid="scrubber"]'
          );
          if (slider && el !== slider) {
            return false;
          }
          if (
            mutation.attributeName === "style" &&
            el.closest?.('[role="progressbar"]')
          ) {
            return false;
          }
          return true;
        }

        return false;
      };

      const observer =
        typeof MutationObserver === "function"
          ? new MutationObserver((mutations) => {
              if (mutations.some(isRelevantMutation)) {
                scheduleChange();
              }
            })
          : null;
      observer?.observe(playerRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "aria-hidden"],
      });

      playerRoot.addEventListener("mouseenter", scheduleChange);
      playerRoot.addEventListener("mouseleave", scheduleChange);
      playerRoot.addEventListener("focusin", scheduleChange);
      playerRoot.addEventListener("focusout", scheduleChange);

      return () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        observer?.disconnect();
        playerRoot.removeEventListener("mouseenter", scheduleChange);
        playerRoot.removeEventListener("mouseleave", scheduleChange);
        playerRoot.removeEventListener("focusin", scheduleChange);
        playerRoot.removeEventListener("focusout", scheduleChange);
      };
    },
  };
}

/**
 * X.com 单个有字幕视频的播放器覆盖 UI 控制器。
 * 负责右上角毛玻璃切换按钮、Shadow DOM 视口固定菜单浮层，以及顶部居中状态提示条。
 */
export class XPlayerUi {
  #playerEl;
  #getSetting;
  #getMenuProps;
  #controlsWrap = null;
  #toggleButton = null;
  #errorDotEl = null;
  #hasError = false;
  #errorReason = "";
  #isMenuShow = false;
  #openedByKeyboard = false;
  #isPlayerHovered = false;
  #menuHost = null;
  #menuRoot = null;
  #menuCache = null;
  #menuPositionRafId = null;
  #menuResizeObserver = null;
  #cleanupOutsideListeners = null;
  #cleanupHoverListeners = null;
  #cleanupFullscreenListeners = null;
  #notice;
  #destroyed = false;

  /**
   * @param {object} options
   * @param {HTMLElement} options.playerEl 播放器容器节点。
   * @param {Function} options.getSetting 获取当前字幕运行配置的函数。
   * @param {Function} options.getMenuProps 获取 Menus 组件 props 的函数。
   */
  constructor({ playerEl, getSetting, getMenuProps }) {
    this.#playerEl = playerEl;
    this.#getSetting = getSetting;
    this.#getMenuProps = getMenuProps;
    this.#notice = new PlayerNotice({
      getContainer: () => this.#playerEl,
      getZIndex: () =>
        isFullscreenPlayerContainer(this.#playerEl) ? "2147483646" : "65",
      top: "12px",
      ensureRelativeContainer: true,
    });

    const handleFullscreenChange = () => {
      if (this.#destroyed) return;
      this.#syncLayerZIndices();
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    this.#cleanupFullscreenListeners = () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange
      );
    };
  }

  #syncLayerZIndices() {
    const isFullscreen = isFullscreenPlayerContainer(this.#playerEl);
    if (this.#controlsWrap && this.#controlsWrap.isConnected) {
      this.#controlsWrap.style.zIndex = isFullscreen ? "2147483645" : "60";
    }
    this.#notice.syncZIndex();
  }

  #syncToggleButtonLabel() {
    if (!this.#toggleButton) return;
    const i18n = newI18n(this.#getSetting()?.uiLang || "zh");
    const label = formatSubtitleButtonLabel(
      i18n,
      this.#hasError,
      this.#errorReason
    );
    this.#toggleButton.title = label;
    this.#toggleButton.setAttribute("aria-label", label);
  }

  /**
   * 同步更新错误状态指示圆点与提示文案。
   *
   * @param {boolean} hasError 是否处于翻译异常状态。
   * @param {unknown} [errorReason=""] 具体错误原因。
   */
  setErrorIndicator(hasError, errorReason = "") {
    this.#hasError = Boolean(hasError);
    this.#errorReason = this.#hasError ? extractErrorReason(errorReason) : "";
    if (this.#errorDotEl) {
      this.#errorDotEl.style.display = this.#hasError ? "block" : "none";
    }
    this.#syncToggleButtonLabel();
  }

  /**
   * 根据当前配置刷新按钮挂载状态（支持 enabled 与 hideSubtitleButton 热切换）。
   */
  syncButtonVisibility() {
    if (this.#destroyed) return;
    const setting = this.#getSetting();
    if (setting.enabled === false || setting.hideSubtitleButton === true) {
      this.removeToggleButton();
    } else {
      this.injectToggleButton();
      this.#syncToggleButtonLabel();
    }
    this.#syncLayerZIndices();
  }

  #syncButtonOpacity() {
    if (!this.#toggleButton) return;
    this.#toggleButton.style.opacity =
      this.#isMenuShow || this.#isPlayerHovered ? "1" : "0.45";
  }

  #ensurePortalMountTarget() {
    const fsEl = getFullscreenElement();
    const desiredHostParent =
      fsEl && fsEl.tagName !== "VIDEO" ? fsEl : document.body;
    if (!desiredHostParent || !this.#menuHost) return;
    if (this.#menuHost.parentElement !== desiredHostParent) {
      desiredHostParent.appendChild(this.#menuHost);
    }
  }

  #positionMenu() {
    if (!this.#menuHost || !this.#toggleButton || !this.#isMenuShow) return;

    const btnRect = this.#toggleButton.getBoundingClientRect();
    const hostRect = this.#menuHost.getBoundingClientRect();
    const menuWidth = hostRect.width > 0 ? hostRect.width : MENU_FALLBACK_WIDTH;
    const menuHeight =
      hostRect.height > 0 ? hostRect.height : MENU_FALLBACK_HEIGHT;

    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let left = btnRect.right - menuWidth;
    left = Math.max(
      MENU_VIEWPORT_MARGIN,
      Math.min(left, viewportW - menuWidth - MENU_VIEWPORT_MARGIN)
    );

    let top = btnRect.bottom + MENU_ANCHOR_GAP;
    const fitsBelow = top + menuHeight <= viewportH - MENU_VIEWPORT_MARGIN;
    const topAbove = btnRect.top - menuHeight - MENU_ANCHOR_GAP;
    if (!fitsBelow && topAbove >= MENU_VIEWPORT_MARGIN) {
      top = topAbove;
    } else if (!fitsBelow) {
      top = Math.max(
        MENU_VIEWPORT_MARGIN,
        viewportH - menuHeight - MENU_VIEWPORT_MARGIN
      );
    }

    this.#menuHost.style.left = `${Math.round(left)}px`;
    this.#menuHost.style.top = `${Math.round(top)}px`;
  }

  #renderMenu() {
    if (!this.#menuRoot || !this.#menuCache) return;
    const props = this.#getMenuProps();
    this.#menuRoot.render(
      <React.StrictMode>
        <CacheProvider value={this.#menuCache}>
          <Menus
            {...props}
            autoFocusFirst={this.#openedByKeyboard}
            onClose={() => this.closeMenu({ restoreFocus: true })}
          />
        </CacheProvider>
      </React.StrictMode>
    );
  }

  /**
   * 刷新已打开菜单的 React props。
   */
  updateMenuProps() {
    if (this.#destroyed) return;
    this.#syncToggleButtonLabel();
    if (this.#menuRoot && this.#isMenuShow) {
      this.#renderMenu();
    }
  }

  /**
   * 关闭菜单浮层，卸载 Menus 组件以释放 Escape 监听并移除传送门宿主节点。
   */
  closeMenu({ restoreFocus = false } = {}) {
    if (!this.#isMenuShow) return;
    this.#isMenuShow = false;
    this.#openedByKeyboard = false;
    if (this.#menuPositionRafId !== null) {
      cancelAnimationFrame(this.#menuPositionRafId);
      this.#menuPositionRafId = null;
    }
    this.#menuResizeObserver?.disconnect();
    this.#menuResizeObserver = null;
    this.#toggleButton?.setAttribute("aria-expanded", "false");
    this.#toggleButton?.replaceChildren(
      createLogoSVG({ width: "20", height: "20" }),
      ...(this.#errorDotEl ? [this.#errorDotEl] : [])
    );
    this.#syncButtonOpacity();
    this.#menuRoot?.render(null);
    if (this.#menuHost) {
      this.#menuHost.style.display = "none";
      this.#menuHost.style.visibility = "hidden";
      this.#menuHost.remove();
    }
    this.#cleanupOutsideListeners?.();
    this.#cleanupOutsideListeners = null;
    if (restoreFocus) {
      this.#toggleButton?.focus();
    }
  }

  #openMenu({ openedByKeyboard = false } = {}) {
    if (this.#destroyed || !this.#toggleButton) return;

    if (!this.#menuHost) {
      const menuHost = document.createElement("div");
      menuHost.id = "kiss-subtitle-menus";
      menuHost.className = "notranslate";
      Object.assign(menuHost.style, {
        all: "initial",
        position: "fixed",
        zIndex: "2147483647",
        display: "none",
        visibility: "hidden",
      });

      const stopPropagation = (event) => {
        event.stopPropagation();
      };
      menuHost.addEventListener("click", stopPropagation);
      menuHost.addEventListener("mousedown", stopPropagation);
      menuHost.addEventListener("pointerdown", stopPropagation);

      const shadow = menuHost.attachShadow({ mode: "open" });
      const mountEl = document.createElement("div");
      shadow.appendChild(mountEl);

      this.#menuHost = menuHost;
      this.#menuCache = createCache({
        key: "kiss-subtitle-menu",
        prepend: true,
        container: shadow,
      });
      this.#menuRoot = ReactDOM.createRoot(mountEl);
    }

    this.#ensurePortalMountTarget();

    this.#isMenuShow = true;
    this.#openedByKeyboard = openedByKeyboard;
    this.#toggleButton.setAttribute("aria-expanded", "true");
    this.#toggleButton.replaceChildren(
      createLogoSVG({ width: "20", height: "20", isSelected: true }),
      ...(this.#errorDotEl ? [this.#errorDotEl] : [])
    );
    this.#syncButtonOpacity();

    this.#menuHost.style.visibility = "hidden";
    this.#menuHost.style.display = "block";
    this.#renderMenu();
    this.#positionMenu();

    if (this.#menuPositionRafId !== null) {
      cancelAnimationFrame(this.#menuPositionRafId);
    }
    this.#menuPositionRafId = requestAnimationFrame(() => {
      this.#menuPositionRafId = null;
      if (!this.#isMenuShow || !this.#menuHost) return;
      this.#positionMenu();
      this.#menuHost.style.visibility = "visible";
      const shadowRoot = this.#menuHost.shadowRoot;
      const focusTarget = this.#openedByKeyboard
        ? shadowRoot?.querySelector('[role^="menuitem"]:not([disabled])') ||
          shadowRoot?.querySelector(".yt-kt-menu")
        : shadowRoot?.querySelector(".yt-kt-menu");
      focusTarget?.focus({ preventScroll: true });
    });

    this.#menuResizeObserver?.disconnect();
    if (typeof ResizeObserver === "function" && this.#menuHost) {
      this.#menuResizeObserver = new ResizeObserver(() => {
        if (!this.#isMenuShow) return;
        this.#positionMenu();
      });
      this.#menuResizeObserver.observe(this.#menuHost);
    }

    const handlePointerDown = (event) => {
      const path =
        typeof event.composedPath === "function" ? event.composedPath() : [];
      if (
        (this.#menuHost && path.includes(this.#menuHost)) ||
        (this.#toggleButton && path.includes(this.#toggleButton))
      ) {
        return;
      }
      this.closeMenu();
    };

    const handleScroll = (event) => {
      const path =
        typeof event.composedPath === "function" ? event.composedPath() : [];
      if (this.#menuHost && path.includes(this.#menuHost)) {
        return;
      }
      this.closeMenu();
    };

    const handleResize = () => {
      if (!this.#isMenuShow) return;
      this.#positionMenu();
    };

    const handleFullscreenChange = () => {
      this.closeMenu();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("scroll", handleScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

    this.#cleanupOutsideListeners = () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange
      );
    };
  }

  /**
   * 向播放器右上角注入 32x32 毛玻璃切换按钮（幂等）。
   */
  injectToggleButton() {
    const setting = this.#getSetting();
    if (
      this.#destroyed ||
      setting.enabled === false ||
      setting.hideSubtitleButton === true ||
      !this.#playerEl ||
      !this.#playerEl.isConnected
    ) {
      return;
    }

    const controlsZIndex = isFullscreenPlayerContainer(this.#playerEl)
      ? "2147483645"
      : "60";

    if (this.#controlsWrap && this.#controlsWrap.isConnected) {
      this.#controlsWrap.style.zIndex = controlsZIndex;
      return;
    }

    this.removeToggleButton();
    ensureXPlayerUiStyles();

    const computedPos = getComputedStyle(this.#playerEl).position;
    if (!computedPos || computedPos === "static") {
      this.#playerEl.style.position = "relative";
    }

    const controlsWrap = document.createElement("div");
    controlsWrap.className = "notranslate kiss-subtitle-controls";
    Object.assign(controlsWrap.style, {
      position: "absolute",
      top: "10px",
      right: "10px",
      zIndex: controlsZIndex,
      display: "inline-flex",
      alignItems: "center",
      pointerEvents: "auto",
    });

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "kiss-subtitle-button";
    toggleButton.setAttribute("aria-haspopup", "menu");
    toggleButton.setAttribute("aria-expanded", "false");
    Object.assign(toggleButton.style, {
      width: "32px",
      height: "32px",
      padding: "0",
      borderRadius: "999px",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      background: "rgba(16, 19, 24, 0.62)",
      backdropFilter: "blur(8px)",
      WebkitBackdropFilter: "blur(8px)",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      cursor: "pointer",
      position: "relative",
      opacity: "0.45",
      transition: "opacity 150ms ease, background-color 150ms ease",
      boxShadow: "0 2px 10px rgba(0, 0, 0, 0.28)",
    });

    const errorDot = document.createElement("span");
    Object.assign(errorDot.style, {
      position: "absolute",
      top: "3px",
      right: "3px",
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: DARK_M3_COLORS.error,
      boxShadow: "0 0 0 1.5px rgba(16, 19, 24, 0.8)",
      display: this.#hasError ? "block" : "none",
      pointerEvents: "none",
    });
    this.#errorDotEl = errorDot;

    toggleButton.append(createLogoSVG({ width: "20", height: "20" }), errorDot);
    controlsWrap.appendChild(toggleButton);

    // 阻止点击与按下事件穿透到 X 播放器，避免触发播放/暂停或跳转推文详情页
    const isolateEvent = (event) => {
      event.stopPropagation();
      event.preventDefault();
    };
    toggleButton.addEventListener("pointerdown", isolateEvent);
    toggleButton.addEventListener("mousedown", isolateEvent);
    toggleButton.addEventListener("click", (event) => {
      event.stopPropagation();
      event.preventDefault();
      if (!this.#isMenuShow) {
        this.#openMenu({ openedByKeyboard: event.detail === 0 });
      } else {
        this.closeMenu();
      }
    });

    const onPlayerEnter = () => {
      this.#isPlayerHovered = true;
      this.#syncButtonOpacity();
    };
    const onPlayerLeave = () => {
      this.#isPlayerHovered = false;
      this.#syncButtonOpacity();
    };

    this.#playerEl.addEventListener("mouseenter", onPlayerEnter);
    this.#playerEl.addEventListener("mouseleave", onPlayerLeave);
    this.#cleanupHoverListeners = () => {
      this.#playerEl?.removeEventListener("mouseenter", onPlayerEnter);
      this.#playerEl?.removeEventListener("mouseleave", onPlayerLeave);
    };

    this.#controlsWrap = controlsWrap;
    this.#toggleButton = toggleButton;
    this.#syncToggleButtonLabel();
    this.#isPlayerHovered = Boolean(this.#playerEl.matches?.(":hover"));
    this.#syncButtonOpacity();
    this.#playerEl.appendChild(controlsWrap);
  }

  /**
   * 移除右上角切换按钮并关闭菜单。
   */
  removeToggleButton() {
    this.closeMenu();
    this.#cleanupHoverListeners?.();
    this.#cleanupHoverListeners = null;
    this.#isPlayerHovered = false;
    this.#controlsWrap?.remove();
    this.#controlsWrap = null;
    this.#toggleButton = null;
    this.#errorDotEl = null;
  }

  /**
   * 隐藏播放器顶部通知提示条。
   */
  hideNotification() {
    this.#notice.hide();
  }

  /**
   * 在播放器顶部居中展示状态通知（受 showLoadNotification 配置控制）。
   *
   * @param {string} message 提示文本。
   * @param {number} [duration=2000] 显示持续时间（毫秒）。
   */
  showNotification(message, duration = 2000) {
    if (this.#destroyed || !message) return;
    const setting = this.#getSetting();
    if (setting.enabled === false || setting.showLoadNotification === false) {
      this.hideNotification();
      return;
    }
    this.#notice.show(message, duration);
  }

  /**
   * 销毁当前视频的全部 UI 节点、React 根与事件监听。
   */
  destroy() {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#cleanupFullscreenListeners?.();
    this.#cleanupFullscreenListeners = null;
    this.removeToggleButton();
    this.#menuResizeObserver?.disconnect();
    this.#menuResizeObserver = null;
    this.#notice.destroy();

    if (this.#menuRoot) {
      this.#menuRoot.unmount();
      this.#menuRoot = null;
    }
    this.#menuCache?.sheet.flush();
    this.#menuCache = null;
    this.#menuHost?.remove();
    this.#menuHost = null;
  }
}
