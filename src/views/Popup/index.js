import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Button from "@mui/material/Button";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { sendBgMsg } from "../../libs/msg";
import { useI18n } from "../../hooks/I18n";
import Header from "./Header";
import {
  APP_NAME,
  MSG_OPEN_OPTIONS,
  MSG_OPEN_SEPARATE_WINDOW,
  MSG_FIT_SEPARATE_WINDOW,
  SEPARATE_WINDOW_CONTENT_WIDTH,
  DEFAULT_SETTING,
  GLOBLA_RULE,
  OPT_POPUP_DEFAULT_VIEW_TEXT,
  resolveApiPromptList,
} from "../../config";
import { kissLog } from "../../libs/log";
import PopupCont from "./PopupCont";
import TranslationPanelSurface from "../../components/TranslationPanel/Surface";
import TranslationPanelHeader from "../../components/TranslationPanel/Header";
import TranslationPanelContent from "../../components/TranslationPanel/Content";
import { useSetting } from "../../hooks/Setting";
import { useSeparateWindowBounds } from "../../hooks/SeparateWindowBounds";
import { browser } from "../../libs/browser";
import { isAutoTranslateClipboardSupported } from "../../libs/client";
import { readClipboardTextIfAllowed } from "../../libs/clipboard";
import { POPUP_STYLES } from "./styles";
import { usePopupPage } from "./usePopupPage";

function resolveInitialPopupTab(popupDefaultView) {
  const urlTab = new URLSearchParams(window.location.search).get("tab");
  if (urlTab === "text" || urlTab === "page") return urlTab;
  return popupDefaultView === OPT_POPUP_DEFAULT_VIEW_TEXT ? "text" : "page";
}

function PopupPageSkeleton({ label }) {
  return (
    <div
      className="kt-popup-skeleton kt-popup-skeleton--page"
      role="status"
      aria-label={label}
    >
      <div className="kt-popup-skeleton__hero">
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__hero-icon" />
        <span className="kt-popup-skeleton__hero-copy">
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__line kt-popup-skeleton__line--md" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__line kt-popup-skeleton__line--sm" />
        </span>
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__switch" />
      </div>

      <div className="kt-popup-skeleton__card">
        <div className="kt-popup-skeleton__lang-row">
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__swap" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
        </div>
        <div className="kt-popup-skeleton__display-row">
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
        </div>
        <div className="kt-popup-skeleton__divider" />
        <div className="kt-popup-skeleton__services">
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__chip" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__chip" />
          <span className="kt-popup-skeleton__bone kt-popup-skeleton__chip kt-popup-skeleton__chip--sm" />
        </div>
      </div>

      <div className="kt-popup-skeleton__card">
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
      </div>
    </div>
  );
}

function PopupTextSkeleton({ label }) {
  return (
    <div
      className="kt-popup-skeleton kt-popup-skeleton--text"
      role="status"
      aria-label={label}
    >
      <div className="kt-popup-skeleton__toolbar">
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__control" />
      </div>
      <span className="kt-popup-skeleton__bone kt-popup-skeleton__textarea" />
      <div className="kt-popup-skeleton__card">
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__line kt-popup-skeleton__line--sm" />
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__line kt-popup-skeleton__line--lg" />
        <span className="kt-popup-skeleton__bone kt-popup-skeleton__line kt-popup-skeleton__line--md" />
      </div>
    </div>
  );
}

/**
 * Fit a newly opened separate window after measuring its rendered content.
 * Extension window bounds use screen pixels, while layout sizes must be scaled
 * by the tab zoom. DOM outer dimensions are not consistent across browsers.
 */
function useFitSeparateWindow(enabled, panelRef) {
  useEffect(() => {
    if (
      !enabled ||
      typeof browser?.windows?.getCurrent !== "function" ||
      typeof browser?.tabs?.getCurrent !== "function" ||
      typeof browser?.tabs?.getZoom !== "function"
    ) {
      return undefined;
    }

    let active = true;
    let frame;
    const initialize = async () => {
      try {
        const tab = await browser.tabs.getCurrent();
        if (!active || !Number.isInteger(tab?.id) || tab.id < 0) return;
        const zoom = await browser.tabs.getZoom(tab.id);
        const currentWindow = await browser.windows.getCurrent();
        if (
          !active ||
          !Number.isFinite(zoom) ||
          zoom <= 0 ||
          !Number.isFinite(currentWindow?.width) ||
          !Number.isFinite(currentWindow?.height)
        ) {
          return;
        }

        frame = requestAnimationFrame(() => {
          if (!active) return;
          const panel = panelRef.current;
          if (!panel) return;

          const chromeHeight = Math.max(
            0,
            currentWindow.height - window.innerHeight * zoom
          );
          const chromeWidth = Math.max(
            0,
            currentWindow.width - window.innerWidth * zoom
          );
          const availWidth = window.screen?.availWidth;
          const maxWidth = Number.isFinite(availWidth)
            ? availWidth - 40
            : Infinity;
          // Match the background's width limits before measuring wrapped text.
          const width = Math.round(
            Math.max(
              360,
              Math.min(
                SEPARATE_WINDOW_CONTENT_WIDTH * zoom + chromeWidth,
                maxWidth
              )
            )
          );
          const contentWidth = Math.min(
            SEPARATE_WINDOW_CONTENT_WIDTH,
            Math.max(1, (width - chromeWidth) / zoom)
          );
          const measurementStyles = ["width", "min-height"].map((property) => ({
            property,
            value: panel.style.getPropertyValue(property),
            priority: panel.style.getPropertyPriority(property),
          }));
          let contentHeight;
          try {
            // Read at the final width without painting an intermediate layout.
            panel.style.setProperty("width", `${contentWidth}px`, "important");
            // Measure natural content, not the current window's stretched canvas.
            panel.style.setProperty("min-height", "0px", "important");
            contentHeight = panel.scrollHeight;
          } finally {
            for (const { property, value, priority } of measurementStyles) {
              if (value) {
                panel.style.setProperty(property, value, priority);
              } else {
                panel.style.removeProperty(property);
              }
            }
          }

          Promise.resolve(
            sendBgMsg(MSG_FIT_SEPARATE_WINDOW, {
              width,
              height: Math.ceil(contentHeight * zoom + chromeHeight),
              availWidth,
              availHeight: window.screen?.availHeight,
              availLeft: window.screen?.availLeft,
              availTop: window.screen?.availTop,
            })
          ).catch((error) => kissLog("fit separate window", error));
        });
      } catch (error) {
        // Keep the default size if the window closes or its APIs are unavailable.
        kissLog("measure separate window", error);
      }
    };

    void initialize();
    return () => {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [enabled, panelRef]);
}

/**
 * Text translation panel for direct input in the popup.
 */
function Trantab({ isSeparate = false }) {
  useSeparateWindowBounds(isSeparate);
  const panelRef = useRef(null);
  const [text, setText] = useState("");
  const [simpleStyle, setSimpleStyle] = useState(false);
  const i18n = useI18n();
  const { setting } = useSetting();
  const autoTranslateClipboard = Boolean(setting?.autoTranslateClipboard);
  const shouldReadClipboardInitially =
    isAutoTranslateClipboardSupported && autoTranslateClipboard;
  const [autoFocusInput, setAutoFocusInput] = useState(
    !shouldReadClipboardInitially
  );
  const initialClipboardReadRef = useRef(shouldReadClipboardInitially);
  const readingClipboardRef = useRef(false);
  const lastClipboardTextRef = useRef("");
  const textRef = useRef(text);

  const separateWindowTitle = `${i18n("popup_text_translation")} — ${APP_NAME}`;
  useEffect(() => {
    if (!isSeparate) return undefined;
    const previousTitle = document.title;
    document.title = separateWindowTitle;
    return () => {
      document.title = previousTitle;
    };
  }, [isSeparate, separateWindowTitle]);

  useEffect(() => {
    if (!text.trim()) setSimpleStyle(false);
  }, [text]);

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  const translateClipboard = useCallback(async () => {
    if (
      !isAutoTranslateClipboardSupported ||
      !autoTranslateClipboard ||
      readingClipboardRef.current
    ) {
      return;
    }

    readingClipboardRef.current = true;
    let hasClipboardText = false;
    try {
      const clipboardText = await readClipboardTextIfAllowed();
      if (clipboardText === null) return;

      const normalizedText = clipboardText.trim();
      hasClipboardText = Boolean(normalizedText);
      if (
        !normalizedText ||
        normalizedText === lastClipboardTextRef.current ||
        normalizedText === textRef.current
      ) {
        lastClipboardTextRef.current = normalizedText;
        return;
      }

      lastClipboardTextRef.current = normalizedText;
      setText(normalizedText);
    } finally {
      if (initialClipboardReadRef.current) {
        initialClipboardReadRef.current = false;
        setAutoFocusInput(!hasClipboardText);
      }
      readingClipboardRef.current = false;
    }
  }, [autoTranslateClipboard]);

  useEffect(() => {
    translateClipboard();
    if (!isSeparate) return;

    window.addEventListener("focus", translateClipboard);
    return () => window.removeEventListener("focus", translateClipboard);
  }, [isSeparate, translateClipboard]);

  // Wait for settings so the fixed loading state cannot shrink the window.
  useFitSeparateWindow(
    isSeparate && Boolean(setting?.tranboxSetting),
    panelRef
  );

  const serializedTransApis = useMemo(
    () =>
      JSON.stringify(
        resolveApiPromptList(
          setting?.transApis,
          setting?.prompts,
          setting?.subtitleSetting
        )
      ),
    [setting?.transApis, setting?.prompts, setting?.subtitleSetting]
  );
  // Storage updates can recreate JSON objects without changing API settings.
  // Preserve their identity so unrelated settings do not cancel active requests.
  const resolvedTransApis = useMemo(
    () => JSON.parse(serializedTransApis),
    [serializedTransApis]
  );

  const separateWindowHeading = isSeparate ? (
    <div className="kt-popup-window-header">
      <h1 className="kt-popup-window-title">
        {i18n("popup_text_translation")}
      </h1>
      <TranslationPanelHeader
        compact
        simpleStyle={simpleStyle}
        setSimpleStyle={setSimpleStyle}
        simpleStyleDisabled={!text.trim()}
      />
    </div>
  ) : null;

  if (!setting?.tranboxSetting) {
    const loading = <PopupTextSkeleton label={i18n("popup_loading")} />;
    if (!isSeparate) return loading;
    return (
      <div className="kt-popup-text-panel">
        {separateWindowHeading}
        {loading}
      </div>
    );
  }

  const {
    tranboxSetting: {
      enDict,
      enSug,
      apiSlugs,
      fromLang,
      toLang,
      toLang2,
      aiDictApiSlug,
      aiDictPromptSlug,
    },
    langDetector = {},
    prompts = [],
    translateVariants,
    parseLatex,
  } = setting;

  return (
    <div className="kt-popup-text-panel" ref={panelRef}>
      {separateWindowHeading}
      <TranslationPanelSurface embedded>
        <TranslationPanelContent
          text={text}
          setText={setText}
          apiSlugs={apiSlugs}
          fromLang={fromLang}
          toLang={toLang}
          toLang2={toLang2}
          transApis={resolvedTransApis}
          simpleStyle={isSeparate && simpleStyle && Boolean(text.trim())}
          langDetector={langDetector}
          enDict={enDict}
          enSug={enSug}
          aiDictApiSlug={aiDictApiSlug}
          aiDictPromptSlug={aiDictPromptSlug}
          prompts={prompts}
          translateVariants={translateVariants}
          parseLatex={parseLatex}
          autoFocusInput={autoFocusInput}
          syncExternalTextWhileEditing
        />
      </TranslationPanelSurface>
    </div>
  );
}

export default function Popup() {
  const i18n = useI18n();
  const { setting: globalSetting } = useSetting();
  const previewMode =
    process.env.NODE_ENV === "development" &&
    new URLSearchParams(window.location.search).has("preview");
  const [isSeparate] = useState(
    () => !previewMode && window.location.hash.slice(1) === "tranbox"
  );
  const [activeTab, setActiveTab] = useState(() =>
    resolveInitialPopupTab(globalSetting?.popupDefaultView)
  );
  const [hasMountedTextTab, setHasMountedTextTab] = useState(
    () => activeTab === "text"
  );

  const selectTab = useCallback((nextTab) => {
    if (nextTab === "text") setHasMountedTextTab(true);
    setActiveTab(nextTab);
  }, []);

  useEffect(() => {
    if (isSeparate) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("tab") !== activeTab) {
        url.searchParams.set("tab", activeTab);
        window.history.replaceState(null, "", url.toString());
      }
    } catch (error) {
      kissLog("sync popup tab url", error);
    }
  }, [activeTab, isSeparate]);

  const previewData = useMemo(() => {
    if (!previewMode) return null;
    return {
      rule: { ...GLOBLA_RULE, transOpen: "true", textStyle: "dash_line" },
      pageSwitch: "on",
      setting: {
        ...DEFAULT_SETTING,
        uiLang: "zh",
        darkMode: "light",
        tranboxSetting: { ...DEFAULT_SETTING.tranboxSetting, transOpen: true },
        mouseHoverSetting: {
          ...DEFAULT_SETTING.mouseHoverSetting,
          useMouseHover: true,
        },
      },
    };
  }, [previewMode]);
  const { data, tab, generation, isLoading, setRule, markUnavailable } =
    usePopupPage({
      enabled: !isSeparate && !previewData,
      initialData: previewData,
    });
  const {
    rule,
    setting,
    pageSwitch,
    capabilities,
    isTopFrame,
    document: documentInfo,
  } = data || {};
  const popupShellRef = useRef(null);
  const initialPageTabRef = useRef(activeTab === "page");

  useLayoutEffect(() => {
    if (!isSeparate && initialPageTabRef.current) {
      popupShellRef.current?.focus({ preventScroll: true });
    }
  }, [isSeparate]);

  const handleOpenSetting = useCallback(() => {
    sendBgMsg(MSG_OPEN_OPTIONS);
  }, []);

  const openSeparateWindow = useCallback(() => {
    sendBgMsg(MSG_OPEN_SEPARATE_WINDOW);
    window.close();
  }, []);

  const tabs = useMemo(
    () => [
      {
        value: "page",
        label: i18n("popup_page_translation"),
        tabId: "kt-popup-page-tab",
        panelId: "kt-popup-page-panel",
      },
      {
        value: "text",
        label: i18n("popup_text_translation"),
        tabId: "kt-popup-text-tab",
        panelId: "kt-popup-text-panel",
      },
    ],
    [i18n]
  );

  if (isSeparate) {
    return (
      <main
        className="kt-popup-shell kt-popup-shell--window"
        aria-label={i18n("popup_text_translation")}
      >
        <style>{POPUP_STYLES}</style>
        <Trantab isSeparate />
      </main>
    );
  }

  return (
    <main className="kt-popup-shell" ref={popupShellRef} tabIndex={-1}>
      <style>{POPUP_STYLES}</style>
      <div className="kt-popup-chrome">
        <Header
          openSeparateWindow={openSeparateWindow}
          openSettings={handleOpenSetting}
        />
        <Tabs
          className="kt-popup-tabs"
          value={activeTab}
          onChange={(_event, value) => selectTab(value)}
          aria-label={i18n("translate")}
          variant="fullWidth"
        >
          {tabs.map((item) => (
            <Tab
              value={item.value}
              label={item.label}
              id={item.tabId}
              aria-controls={item.panelId}
              key={item.value}
            />
          ))}
        </Tabs>
      </div>
      <div
        id="kt-popup-page-panel"
        role="tabpanel"
        aria-labelledby="kt-popup-page-tab"
        className="kt-popup-scroll"
        hidden={activeTab !== "page"}
      >
        {/* Page actions live as long as this document generation, including
            while the user visits text translation and an action settles. */}
        {rule && setting ? (
          <PopupCont
            key={generation}
            targetTab={tab}
            documentInfo={documentInfo}
            isVisible={activeTab === "page"}
            onPageUnavailable={markUnavailable}
            capabilities={capabilities}
            isTopFrame={isTopFrame}
            rule={rule}
            pageSwitch={pageSwitch}
            setting={setting}
            setRule={setRule}
          />
        ) : isLoading ? (
          <PopupPageSkeleton label={i18n("popup_loading")} />
        ) : (
          <div className="kt-popup-empty">
            <span>{i18n("popup_page_unavailable")}</span>
            <div className="kt-popup-empty__actions">
              <Button
                size="small"
                variant="contained"
                onClick={() => selectTab("text")}
              >
                {i18n("popup_use_text_translation")}
              </Button>
              <Button size="small" variant="text" onClick={handleOpenSetting}>
                {i18n("setting")}
              </Button>
            </div>
          </div>
        )}
      </div>
      <div
        id="kt-popup-text-panel"
        role="tabpanel"
        aria-labelledby="kt-popup-text-tab"
        className="kt-popup-scroll"
        hidden={activeTab !== "text"}
      >
        {hasMountedTextTab && <Trantab />}
      </div>
    </main>
  );
}
