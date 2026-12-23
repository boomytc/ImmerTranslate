import { M3_EASE, M3_FONT_FAMILY, resolveM3Colors } from "../styles/m3";

const DARK_M3_COLORS = resolveM3Colors("dark");

/**
 * 从错误对象或字符串中提取可读的简短原因文案。
 *
 * @param {unknown} error 错误对象或说明文本。
 * @returns {string}
 */
export function extractErrorReason(error) {
  if (!error) return "";
  if (typeof error === "string") return error.trim();
  if (typeof error?.message === "string") return error.message.trim();
  return "";
}

/**
 * 生成视频播放器字幕设置按钮的 title / aria-label；
 * 存在错误红点时把具体错误原因一并展示在提示文案中。
 *
 * @param {Function} i18n 本地化查询函数。
 * @param {boolean} hasError 是否处于翻译异常状态。
 * @param {unknown} [errorReason=""] 具体错误原因。
 * @returns {string}
 */
export function formatSubtitleButtonLabel(i18n, hasError, errorReason = "") {
  const baseLabel = i18n("subtitle_settings_button");
  if (!hasError) return baseLabel;
  const detail =
    extractErrorReason(errorReason) || i18n("subtitle_load_failed");
  return `${baseLabel} (${detail})`;
}

/**
 * YouTube 与 X 视频播放器共享的顶部居中状态通知条。
 * 仅使用 DOM API 与 textContent，满足 X.com Trusted Types CSP。
 */
export class PlayerNotice {
  #getContainer;
  #getZIndex;
  #top;
  #ensureRelativeContainer;
  #el = null;
  #timeout = null;

  /**
   * @param {object} options
   * @param {Function} options.getContainer 返回通知条挂载容器的函数。
   * @param {Function} [options.getZIndex] 返回当前层级 z-index 的函数。
   * @param {string} [options.top="16px"] 通知条距播放器顶部的偏移量。
   * @param {boolean} [options.ensureRelativeContainer=false] 容器为 static 时是否补设 relative。
   */
  constructor({
    getContainer,
    getZIndex = () => "2147483647",
    top = "16px",
    ensureRelativeContainer = false,
  }) {
    this.#getContainer = getContainer;
    this.#getZIndex = getZIndex;
    this.#top = top;
    this.#ensureRelativeContainer = ensureRelativeContainer;
  }

  #ensureElement() {
    const zIndex = String(this.#getZIndex());
    if (this.#el && this.#el.isConnected) {
      this.#el.style.zIndex = zIndex;
      return this.#el;
    }

    this.#el?.remove();
    this.#el = null;

    const container = this.#getContainer?.();
    if (!container || !container.isConnected) return null;

    if (this.#ensureRelativeContainer) {
      const computedPos = getComputedStyle(container).position;
      if (!computedPos || computedPos === "static") {
        container.style.position = "relative";
      }
    }

    const el = document.createElement("div");
    el.className = "kiss-notification notranslate";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    Object.assign(el.style, {
      position: "absolute",
      top: this.#top,
      left: "50%",
      transform: "translateX(-50%)",
      background: `color-mix(in oklab, ${DARK_M3_COLORS.surface} 88%, transparent)`,
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      color: DARK_M3_COLORS.onSurface,
      fontFamily: M3_FONT_FAMILY,
      padding: "7px 12px",
      borderRadius: "8px",
      border: `1px solid ${DARK_M3_COLORS.outlineVariant}`,
      zIndex,
      opacity: "0",
      transition: `opacity 200ms ${M3_EASE}`,
      pointerEvents: "none",
      fontSize: "13px",
      lineHeight: "1.4",
      width: "auto",
      maxWidth: "min(360px, calc(100% - 32px))",
      textAlign: "left",
      boxSizing: "border-box",
      boxShadow: "0 4px 16px rgba(0, 0, 0, 0.36)",
    });

    container.appendChild(el);
    this.#el = el;
    return el;
  }

  /**
   * 同步更新已挂载通知条的 z-index（例如全屏状态切换时）。
   */
  syncZIndex() {
    if (this.#el && this.#el.isConnected) {
      this.#el.style.zIndex = String(this.#getZIndex());
    }
  }

  /**
   * 展示状态通知并在超时后自动淡出。
   *
   * @param {string} message 提示文本。
   * @param {number} [duration=2000] 显示持续时间（毫秒）。
   */
  show(message, duration = 2000) {
    if (!message) return;
    const el = this.#ensureElement();
    if (!el) return;

    el.textContent = message;
    el.style.opacity = "1";
    clearTimeout(this.#timeout);
    this.#timeout = setTimeout(() => {
      this.hide();
    }, duration);
  }

  /**
   * 立即淡出当前通知并清除定时器。
   */
  hide() {
    clearTimeout(this.#timeout);
    this.#timeout = null;
    if (this.#el) {
      this.#el.style.opacity = "0";
    }
  }

  /**
   * 销毁通知节点并释放定时器。
   */
  destroy() {
    clearTimeout(this.#timeout);
    this.#timeout = null;
    this.#el?.remove();
    this.#el = null;
  }
}
