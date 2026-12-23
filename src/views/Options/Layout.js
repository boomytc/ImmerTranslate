import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import Navigator from "./Navigator";
import CommandPalette from "./CommandPalette";
import { useI18n } from "../../hooks/I18n";
import { useMediaQueryMatch } from "../../hooks/MediaQuery";
import { OPTIONS_STYLES } from "./styles";
import { normalizeOptionsPath } from "./paths";

const WIDE_PAGE_PATHS = new Set([
  "/apis",
  "/rules",
  "/prompts",
  "/styles",
  "/subtitle",
]);

const isWideOptionsPage = (pathname) =>
  WIDE_PAGE_PATHS.has(normalizeOptionsPath(pathname));

export default function Layout() {
  const location = useLocation();
  const pathname = normalizeOptionsPath(location.pathname);
  const i18n = useI18n();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const navigationTriggerRef = useRef(null);
  const returnFocusOnCloseRef = useRef(false);
  const backgroundRef = useRef(null);
  const compact = useMediaQueryMatch("(max-width: 900px)");
  const isWidePage = isWideOptionsPage(pathname);

  const closeNavigation = (restoreFocus = false) => {
    returnFocusOnCloseRef.current = restoreFocus;
    setNavigationOpen(false);
  };

  useEffect(() => {
    returnFocusOnCloseRef.current = false;
    setNavigationOpen(false);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    setHeaderScrolled(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!compact) {
      returnFocusOnCloseRef.current = false;
      setNavigationOpen(false);
      setHeaderScrolled(false);
      return undefined;
    }
    const handleScroll = () => {
      setHeaderScrolled(window.scrollY > 4);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [compact]);

  useLayoutEffect(() => {
    if (!compact || !navigationOpen) return undefined;
    const navigation = document.getElementById("kt-options-navigation");
    if (!navigation) return undefined;
    const scrollStyles = [
      document.documentElement.style,
      document.body.style,
    ].map((style) => {
      const overflowProperties = ["overflow", "overflow-x", "overflow-y"].map(
        (property) => [
          property,
          style.getPropertyValue(property),
          style.getPropertyPriority(property),
        ]
      );
      style.setProperty("overflow", "hidden", "important");
      return { style, overflowProperties };
    });
    const background = backgroundRef.current;
    const backgroundFocusTargets = getNavigationFocusTargets(background).map(
      (element) => [element, element.getAttribute("tabindex")]
    );
    backgroundFocusTargets.forEach(([element]) => {
      element.setAttribute("tabindex", "-1");
    });

    const focusNavigation = (last = false) => {
      const focusTargets = getNavigationFocusTargets(navigation);
      const target = last
        ? focusTargets[focusTargets.length - 1]
        : focusTargets[0];
      (target || navigation).focus();
    };
    focusNavigation();
    background?.setAttribute("aria-hidden", "true");
    background?.setAttribute("inert", "");

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        returnFocusOnCloseRef.current = true;
        setNavigationOpen(false);
        return;
      }
      const focusTargets = getNavigationFocusTargets(navigation);
      if (event.key !== "Tab") return;
      if (focusTargets.length === 0) {
        event.preventDefault();
        navigation.focus();
        return;
      }
      const first = focusTargets[0];
      const last = focusTargets[focusTargets.length - 1];
      if (!navigation.contains(document.activeElement)) {
        event.preventDefault();
        focusNavigation(event.shiftKey);
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        focusNavigation(true);
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        focusNavigation();
      }
    };

    const handleFocusIn = (event) => {
      if (!navigation.contains(event.target)) focusNavigation();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("focusin", handleFocusIn);
      background?.removeAttribute("aria-hidden");
      background?.removeAttribute("inert");
      backgroundFocusTargets.forEach(([element, tabIndex]) => {
        if (tabIndex === null) element.removeAttribute("tabindex");
        else element.setAttribute("tabindex", tabIndex);
      });
      scrollStyles.forEach(({ style, overflowProperties }) => {
        overflowProperties.forEach(([property]) => {
          style.removeProperty(property);
        });
        overflowProperties.forEach(([property, value, priority]) => {
          if (value) style.setProperty(property, value, priority);
        });
      });
      if (returnFocusOnCloseRef.current) {
        returnFocusOnCloseRef.current = false;
        navigationTriggerRef.current?.focus({ preventScroll: true });
      }
    };
  }, [compact, navigationOpen]);

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const activeModals = Array.from(
          document.querySelectorAll(
            '[role="dialog"][aria-modal="true"], .MuiDialog-root [role="dialog"]'
          )
        );
        const hasOtherModal = activeModals.some(
          (node) =>
            !node.classList.contains("kt-cmdk-dialog") &&
            node.getAttribute("aria-hidden") !== "true" &&
            !node.closest('[aria-hidden="true"]')
        );
        if (hasOtherModal) return;
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    const targetId = location.state?.highlightSetting;
    if (!targetId) return undefined;
    const timer = window.setTimeout(() => {
      const target = document.querySelector(`[data-setting-id="${targetId}"]`);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("kt-setting-highlight");
      void target.offsetWidth;
      target.classList.add("kt-setting-highlight");
      window.setTimeout(() => {
        target.classList.remove("kt-setting-highlight");
      }, 1500);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [location.key, location.state?.highlightSetting]);

  const pageTitle = useMemo(() => {
    const pages = {
      "/": i18n("options_general"),
      "/fab": i18n("options_fab"),
      "/styles": i18n("text_style"),
      "/apis": i18n("options_translation_services"),
      "/rules": i18n("options_site_rules"),
      "/prompts": i18n("prompt_management"),
      "/tranbox": i18n("options_selection_panel"),
      "/input": i18n("input_translate"),
      "/mousehover": i18n("paragraph_translate"),
      "/subtitle": i18n("subtitle_translate"),
      "/sync": i18n("options_data_sync"),
      "/about": i18n("about"),
    };
    return pages[pathname] || pages["/"];
  }, [i18n, pathname]);

  return (
    <div className="kt-options-shell">
      <style>{OPTIONS_STYLES}</style>
      <div className="kt-options-background" ref={backgroundRef}>
        <Header
          navigationOpen={navigationOpen}
          scrolled={headerScrolled}
          onDrawerToggle={(event) => {
            navigationTriggerRef.current = event.currentTarget;
            setNavigationOpen(true);
          }}
        />
        <div className="kt-options-layout">
          {!compact && (
            <Navigator
              open={false}
              compact={false}
              onOpenCommandPalette={() => setPaletteOpen(true)}
            />
          )}
          <main className="kt-options-main">
            <div
              className={`kt-options-main__inner ${
                isWidePage ? "kt-options-main__inner--wide" : ""
              }`.trim()}
            >
              <header className="kt-options-page-header">
                <h1>{pageTitle}</h1>
              </header>
              <div className="kt-options-page">
                <Outlet />
              </div>
            </div>
          </main>
        </div>
      </div>
      {compact && (
        <>
          <button
            type="button"
            className={`kt-options-overlay ${
              navigationOpen ? "kt-options-overlay--open" : ""
            }`.trim()}
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => closeNavigation(false)}
          />
          <Navigator
            open={navigationOpen}
            compact
            onClose={(restoreFocus = false) => closeNavigation(restoreFocus)}
            onOpenCommandPalette={() => setPaletteOpen(true)}
          />
        </>
      )}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}

function getNavigationFocusTargets(navigation) {
  if (!navigation) return [];
  return Array.from(
    navigation.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => !element.hasAttribute("hidden"));
}
