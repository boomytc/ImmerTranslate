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

const DARK_M3_COLORS = resolveM3Colors("dark");

/**
 * YouTube 播放器 UI 层。
 * 菜单挂载在 Shadow DOM 内并右对齐防溢出，支持点外与 Escape 关闭。
 */

export const VIDEO_SELECTOR = "#movie_player video";
export const CONTROLS_SELECTOR = "#movie_player .ytp-right-controls";
const YT_CAPTION_SELECTOR = "#movie_player #ytp-caption-window-container";
export const YT_AD_SELECTOR = "#movie_player .video-ads";
export const YT_SUBTITLE_BUTTON_SELECTOR = "button.ytp-subtitles-button";

export function waitForElement(selector, callback) {
  const element = document.querySelector(selector);
  if (element) {
    callback(element);
    return () => {};
  }

  let active = true;
  const observer = new MutationObserver((_mutations, obs) => {
    if (!active) return;
    const targetNode = document.querySelector(selector);
    if (targetNode) {
      active = false;
      obs.disconnect();
      callback(targetNode);
    }
  });

  const root = document.body || document.documentElement;
  if (root) {
    observer.observe(root, {
      childList: true,
      subtree: true,
    });
  }

  return () => {
    active = false;
    observer.disconnect();
  };
}

export class YouTubePlayerUi {
  #getSetting;
  #getMenuProps;
  #getVideoEl;
  #toggleButton = null;
  #errorDotEl = null;
  #hasError = false;
  #errorReason = "";
  #isMenuShow = false;
  #openedByKeyboard = false;
  #menuHost = null;
  #menuRoot = null;
  #menuCache = null;
  #cleanupOutsideListeners = null;
  #notice;

  constructor({ getSetting, getMenuProps, getVideoEl }) {
    this.#getSetting = getSetting;
    this.#getMenuProps = getMenuProps;
    this.#getVideoEl = getVideoEl;
    this.#notice = new PlayerNotice({
      getContainer: () => this.#getVideoEl()?.parentElement?.parentElement,
      top: "16px",
    });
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

  setErrorIndicator(hasError, errorReason = "") {
    this.#hasError = Boolean(hasError);
    this.#errorReason = this.#hasError ? extractErrorReason(errorReason) : "";
    if (this.#errorDotEl) {
      this.#errorDotEl.style.display = this.#hasError ? "block" : "none";
    }
    this.#syncToggleButtonLabel();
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

  closeMenu({ restoreFocus = false } = {}) {
    if (!this.#isMenuShow) return;
    this.#isMenuShow = false;
    this.#openedByKeyboard = false;
    this.#toggleButton?.setAttribute("aria-expanded", "false");
    this.#toggleButton?.replaceChildren(
      createLogoSVG(),
      ...(this.#errorDotEl ? [this.#errorDotEl] : [])
    );
    this.#menuRoot?.render(null);
    if (this.#menuHost) {
      this.#menuHost.style.display = "none";
    }
    this.#cleanupOutsideListeners?.();
    this.#cleanupOutsideListeners = null;
    if (restoreFocus) {
      this.#toggleButton?.focus();
    }
  }

  #openMenu({ openedByKeyboard = false } = {}) {
    if (!this.#menuHost || !this.#menuRoot) return;
    this.#isMenuShow = true;
    this.#openedByKeyboard = openedByKeyboard;
    this.#toggleButton?.setAttribute("aria-expanded", "true");
    this.#toggleButton?.replaceChildren(
      createLogoSVG({ isSelected: true }),
      ...(this.#errorDotEl ? [this.#errorDotEl] : [])
    );
    this.#menuHost.style.display = "block";
    this.#renderMenu();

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

    document.addEventListener("pointerdown", handlePointerDown, true);
    this.#cleanupOutsideListeners = () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }

  updateMenuProps() {
    this.#syncToggleButtonLabel();
    if (this.#menuRoot && this.#isMenuShow) {
      this.#renderMenu();
    }
  }

  injectToggleButton(ytControls) {
    if (
      this.#getSetting().hideSubtitleButton === true ||
      !ytControls ||
      ytControls.querySelector(".kiss-subtitle-button")
    ) {
      return;
    }

    this.removeToggleButton();

    const kissControls = document.createElement("div");
    kissControls.className = "notranslate kiss-subtitle-controls";
    Object.assign(kissControls.style, {
      height: "100%",
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
    });

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "ytp-button kiss-subtitle-button";
    toggleButton.setAttribute("aria-haspopup", "menu");
    toggleButton.setAttribute("aria-expanded", "false");
    toggleButton.style.position = "relative";

    const errorDot = document.createElement("span");
    Object.assign(errorDot.style, {
      position: "absolute",
      top: "8px",
      right: "8px",
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: DARK_M3_COLORS.error,
      boxShadow: "0 0 0 1.5px rgba(16, 19, 24, 0.8)",
      display: this.#hasError ? "block" : "none",
      pointerEvents: "none",
    });
    this.#errorDotEl = errorDot;

    toggleButton.append(createLogoSVG(), errorDot);
    kissControls.appendChild(toggleButton);

    const menuHost = document.createElement("div");
    menuHost.id = "kiss-subtitle-menus";
    menuHost.className = "notranslate";
    Object.assign(menuHost.style, {
      all: "initial",
      position: "absolute",
      right: "0",
      bottom: "calc(100% + 12px)",
      zIndex: "2147483647",
      display: "none",
    });
    const shadow = menuHost.attachShadow({ mode: "open" });
    const mountEl = document.createElement("div");
    shadow.appendChild(mountEl);
    kissControls.appendChild(menuHost);

    this.#menuHost = menuHost;
    this.#menuCache = createCache({
      key: "kiss-subtitle-menu",
      prepend: true,
      container: shadow,
    });
    this.#menuRoot = ReactDOM.createRoot(mountEl);

    toggleButton.onclick = (event) => {
      event.stopPropagation();
      if (!this.#isMenuShow) {
        this.#openMenu({ openedByKeyboard: event.detail === 0 });
      } else {
        this.closeMenu();
      }
    };
    this.#toggleButton = toggleButton;
    this.#syncToggleButtonLabel();

    ytControls?.prepend(kissControls);
  }

  removeToggleButton() {
    this.#cleanupOutsideListeners?.();
    this.#cleanupOutsideListeners = null;
    this.#isMenuShow = false;
    this.#openedByKeyboard = false;
    if (this.#menuRoot) {
      this.#menuRoot.unmount();
      this.#menuRoot = null;
    }
    this.#menuCache?.sheet.flush();
    this.#menuCache = null;
    this.#menuHost?.remove();
    this.#menuHost = null;
    this.#errorDotEl = null;
    const kissControls =
      this.#toggleButton?.closest(".kiss-subtitle-controls") ||
      document.querySelector(".kiss-subtitle-controls");
    kissControls?.remove();
    this.#toggleButton = null;
  }

  hideYtCaption() {
    const ytCaption = document.querySelector(YT_CAPTION_SELECTOR);
    ytCaption && (ytCaption.style.top = "-10000px");
  }

  showYtCaption() {
    const ytCaption = document.querySelector(YT_CAPTION_SELECTOR);
    ytCaption && (ytCaption.style.top = "0");
  }

  hideNotification() {
    this.#notice.hide();
  }

  showNotification(message, duration = 2000) {
    if (this.#getSetting().showLoadNotification === false) {
      this.hideNotification();
      return;
    }
    this.#notice.show(message, duration);
  }
}
