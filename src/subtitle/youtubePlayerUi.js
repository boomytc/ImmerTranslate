import React from "react";
import ReactDOM from "react-dom/client";
import { APP_NAME } from "../config";
import { createLogoSVG } from "../libs/svg.js";
import { Menus } from "./Menus.js";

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
  #isMenuShow = false;
  #menuHost = null;
  #menuRoot = null;
  #cleanupOutsideListeners = null;
  #notificationEl = null;
  #notificationTimeout = null;

  constructor({ getSetting, getMenuProps, getVideoEl }) {
    this.#getSetting = getSetting;
    this.#getMenuProps = getMenuProps;
    this.#getVideoEl = getVideoEl;
  }

  setErrorIndicator(hasError) {
    if (this.#errorDotEl) {
      this.#errorDotEl.style.display = hasError ? "block" : "none";
    }
  }

  #renderMenu() {
    if (!this.#menuRoot) return;
    const props = this.#getMenuProps();
    this.#menuRoot.render(
      <React.StrictMode>
        <Menus {...props} onClose={() => this.closeMenu()} />
      </React.StrictMode>
    );
  }

  closeMenu() {
    if (!this.#isMenuShow) return;
    this.#isMenuShow = false;
    this.#toggleButton?.setAttribute("aria-expanded", "false");
    this.#toggleButton?.replaceChildren(
      createLogoSVG(),
      ...(this.#errorDotEl ? [this.#errorDotEl] : [])
    );
    if (this.#menuHost) {
      this.#menuHost.style.display = "none";
    }
    this.#cleanupOutsideListeners?.();
    this.#cleanupOutsideListeners = null;
  }

  #openMenu() {
    if (!this.#menuHost || !this.#menuRoot) return;
    this.#isMenuShow = true;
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
    toggleButton.title = APP_NAME;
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
      background: "#F8A39D",
      boxShadow: "0 0 0 1.5px rgba(16, 19, 24, 0.8)",
      display: "none",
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
    this.#menuRoot = ReactDOM.createRoot(mountEl);

    toggleButton.onclick = (event) => {
      event.stopPropagation();
      if (!this.#isMenuShow) {
        this.#openMenu();
      } else {
        this.closeMenu();
      }
    };
    this.#toggleButton = toggleButton;

    ytControls?.prepend(kissControls);
  }

  removeToggleButton() {
    this.#cleanupOutsideListeners?.();
    this.#cleanupOutsideListeners = null;
    this.#isMenuShow = false;
    if (this.#menuRoot) {
      this.#menuRoot.unmount();
      this.#menuRoot = null;
    }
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

  createNotificationElement() {
    const notificationEl = document.createElement("div");
    notificationEl.className = "kiss-notification";
    Object.assign(notificationEl.style, {
      position: "absolute",
      top: "16px",
      left: "50%",
      transform: "translateX(-50%)",
      background: "rgba(16, 19, 24, 0.78)",
      backdropFilter: "blur(8px)",
      color: "#EDF1F7",
      padding: "7px 12px",
      borderRadius: "8px",
      border: "1px solid rgba(255, 255, 255, 0.12)",
      zIndex: "2147483647",
      opacity: "0",
      transition: "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)",
      pointerEvents: "none",
      fontSize: "13px",
      lineHeight: "1.4",
      width: "auto",
      maxWidth: "min(360px, calc(100% - 32px))",
      textAlign: "left",
      boxSizing: "border-box",
      boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
    });

    const videoEl = this.#getVideoEl();
    const videoContainer = videoEl?.parentElement?.parentElement;
    if (videoContainer) {
      videoContainer.appendChild(notificationEl);
      this.#notificationEl = notificationEl;
    }
  }

  hideNotification() {
    clearTimeout(this.#notificationTimeout);
    if (this.#notificationEl) {
      this.#notificationEl.style.opacity = "0";
    }
  }

  showNotification(message, duration = 2000) {
    if (this.#getSetting().showLoadNotification === false) {
      this.hideNotification();
      return;
    }

    if (!this.#notificationEl || !this.#notificationEl.isConnected) {
      this.#notificationEl?.remove();
      this.#notificationEl = null;
      this.createNotificationElement();
    }
    if (!this.#notificationEl) return;

    this.#notificationEl.textContent = message;
    this.#notificationEl.style.opacity = "1";
    clearTimeout(this.#notificationTimeout);
    this.#notificationTimeout = setTimeout(() => {
      this.hideNotification();
    }, duration);
  }
}
