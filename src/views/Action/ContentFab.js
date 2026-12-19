import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import MenuList from "@mui/material/MenuList";
import Paper from "@mui/material/Paper";
import Popper from "@mui/material/Popper";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import ThemeProvider from "../../hooks/M3Theme";
import Draggable from "./Draggable";
import { SettingProvider } from "../../hooks/Setting";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import {
  DEFAULT_FAB,
  EVENT_KISS_INNER,
  MSG_FAB_TOGGLE,
  MSG_OPEN_OPTIONS,
  MSG_TRANS_CURRULE,
  MSG_TRANS_TOGGLE,
  STOKEY_FAB,
} from "../../config";
import { useI18n } from "../../hooks/I18n";
import { getStorageState } from "../../libs/storageState";
import { kissLog } from "../../libs/log";
import { sendBgMsg } from "../../libs/msg";
import { createMenuKeyDownHandler } from "../../libs/menuFocus";
import useWindowSize from "../../hooks/WindowSize";
import { useFullscreenDetect } from "../../hooks/useFullscreenDetect";
import { ACTION_STYLES } from "./styles";
import {
  normalizeFabAppearance,
  isFabVisible,
  applyFabSitePolicy,
  activeFabSiteList,
  splitFabSites,
  restoreRemovedFabSites,
  holdFabVisibility,
  normalizeFabConfig,
} from "../../config/fab";
import { matchesSiteEntry } from "../../libs/siteMatch";
import FloatingButton from "../../components/FloatingButton";
import FabQuickOptions from "./FabQuickOptions";

// Flip and shift the menu near viewport edges. The FAB can reach any corner,
// so fallback placements cover all sides to prevent clipping.
const FAB_POPPER_MODIFIERS = [
  {
    name: "flip",
    enabled: true,
    options: {
      fallbackPlacements: [
        "top-start",
        "bottom-end",
        "bottom-start",
        "left-start",
        "left-end",
        "right-start",
        "right-end",
        "top",
        "bottom",
        "left",
        "right",
      ],
      boundary: "viewport",
      padding: 12,
    },
  },
  {
    name: "preventOverflow",
    enabled: true,
    options: {
      padding: 12,
      boundary: "viewport",
      altAxis: true,
      tether: false,
    },
  },
  { name: "offset", options: { offset: [0, 10] } },
];

/**
 * Floating translation action button for content pages.
 * Supports dragging, edge snapping, and a Material 3 action menu.
 */
function ContentFabContent({
  fabConfig = {},
  processActions,
  getFabPageState,
}) {
  const i18n = useI18n();
  const {
    x: fabX,
    y: fabY,
    edge: fabEdge,
    fabClickAction = 0,
  } = fabConfig || {};
  const {
    halfHide,
    opacity,
    size: fabSize,
  } = normalizeFabAppearance(fabConfig);
  const opensMenu = fabClickAction !== 1;
  const windowSize = useWindowSize();
  const [showFab, setShowFab] = useState(true);
  const [open, setOpen] = useState(false); // Action menu visibility.
  const [pageRule, setPageRule] = useState(null);
  const [undoToast, setUndoToast] = useState({ open: false, domain: "" });
  const anchorRef = useRef(null);
  const menuRef = useRef(null);
  const popperRef = useRef(null);
  const openedByKeyboardRef = useRef(false);
  const undoTimerRef = useRef(null);
  const suppressDragClickRef = useRef(false);
  const suppressDragClickTimerRef = useRef(null);
  const pendingDomainRef = useRef("");
  const savedConfirmedRef = useRef(false);
  const removedExceptionsRef = useRef([]);
  const holdReleaseRef = useRef(null);
  const handleMenuNavigation = useMemo(
    () => createMenuKeyDownHandler({ shadowOnly: true }),
    []
  );
  const { isVideoFullscreen } = useFullscreenDetect();

  const releaseVisibilityHold = useCallback(() => {
    holdReleaseRef.current?.();
    holdReleaseRef.current = null;
  }, []);

  const clearDragClickSuppression = useCallback(() => {
    suppressDragClickRef.current = false;
    if (suppressDragClickTimerRef.current !== null) {
      window.clearTimeout(suppressDragClickTimerRef.current);
      suppressDragClickTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      clearDragClickSuppression();
      releaseVisibilityHold();
    };
  }, [clearDragClickSuppression, releaseVisibilityHold]);

  useEffect(() => {
    if (!getFabPageState) return undefined;
    let active = true;
    (async () => {
      try {
        const response = await getFabPageState();
        if (active && response?.rule) setPageRule(response.rule);
      } catch {
        // The action list stays usable when the page rule cannot be read.
      }
    })();
    return () => {
      active = false;
    };
  }, [getFabPageState]);

  useEffect(() => {
    const onRule = (event) => {
      if (event.detail?.action !== MSG_TRANS_CURRULE || !event.detail.rule) {
        return;
      }
      setPageRule(event.detail.rule);
    };
    document.addEventListener(EVENT_KISS_INNER, onRule);
    return () => document.removeEventListener(EVENT_KISS_INNER, onRule);
  }, []);

  useEffect(() => {
    setShowFab(!isVideoFullscreen);
    // Close the menu when video fullscreen hides the FAB,
    // preventing an orphaned panel that cannot be reached or dismissed.
    if (isVideoFullscreen) {
      setOpen(false);
    }
  }, [isVideoFullscreen]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) anchorRef.current?.focus();
  }, []);

  const undoStartedAtRef = useRef(0);
  const undoRemainingRef = useRef(4500);
  const [undoPaused, setUndoPaused] = useState(false);

  const finishUndoToast = useCallback(
    (savedConfig) => {
      pendingDomainRef.current = "";
      savedConfirmedRef.current = false;
      setUndoToast({ open: false, domain: "" });
      releaseVisibilityHold();
      void processActions?.({
        action: MSG_FAB_TOGGLE,
        args: savedConfig ? { fabConfig: savedConfig } : {},
      });
    },
    [processActions, releaseVisibilityHold]
  );

  const scheduleUndoFinish = useCallback(
    (savedConfig, delayMs) => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoStartedAtRef.current = Date.now();
      undoRemainingRef.current = delayMs;
      undoTimerRef.current = window.setTimeout(() => {
        finishUndoToast(savedConfig);
      }, delayMs);
    },
    [finishUndoToast]
  );

  const savedConfigRef = useRef(null);

  const handleHideOnSite = useCallback(async () => {
    closeMenu();
    setShowFab(false);
    const domain = window.location?.hostname || "";
    const href = window.location?.href || "";
    pendingDomainRef.current = domain;
    savedConfirmedRef.current = false;
    removedExceptionsRef.current = [];
    let savedConfig;
    let removedEntries = [];
    if (domain) {
      releaseVisibilityHold();
      holdReleaseRef.current = holdFabVisibility();
      try {
        const fabState = getStorageState(STOKEY_FAB, DEFAULT_FAB);
        const receipt = await fabState.save((previous) => {
          const current =
            typeof previous === "object" && previous !== null
              ? previous
              : DEFAULT_FAB;
          const listKey = activeFabSiteList(current);
          const entries = splitFabSites(current?.[listKey]);
          removedEntries = normalizeFabConfig(current).isHide
            ? entries.filter((entry) => matchesSiteEntry(href, entry))
            : [];
          return applyFabSitePolicy(current, href, false);
        });
        if (receipt?.value && typeof receipt.value === "object") {
          savedConfig = receipt.value;
        }
        removedExceptionsRef.current = removedEntries;
      } catch (e) {
        kissLog("hide fab on site error", e);
        pendingDomainRef.current = "";
        releaseVisibilityHold();
        setShowFab(true);
        setUndoToast({ open: true, domain: "", error: true });
        return;
      }
    }
    savedConfigRef.current = savedConfig;
    setUndoPaused(false);
    setUndoToast({ open: true, domain });
    scheduleUndoFinish(savedConfig, 4500);
    if (savedConfig) {
      void processActions?.({
        action: MSG_FAB_TOGGLE,
        args: { fabConfig: savedConfig },
      });
    }
  }, [closeMenu, processActions, releaseVisibilityHold, scheduleUndoFinish]);

  const handleUndoHide = useCallback(async () => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const domain =
      pendingDomainRef.current ||
      undoToast.domain ||
      window.location?.hostname ||
      "";
    const href = window.location?.href || "";
    const removedEntries = removedExceptionsRef.current;
    let restoredConfig;
    if (domain) {
      try {
        const fabState = getStorageState(STOKEY_FAB, DEFAULT_FAB);
        const receipt = await fabState.save((previous) => {
          const current =
            typeof previous === "object" && previous !== null
              ? previous
              : DEFAULT_FAB;
          return restoreRemovedFabSites(current, href, removedEntries);
        });
        if (receipt?.value && typeof receipt.value === "object") {
          restoredConfig = receipt.value;
        }
      } catch (e) {
        kissLog("undo hide fab error", e);
        setUndoToast({ open: true, domain, error: true });
        return;
      }
    }
    pendingDomainRef.current = "";
    savedConfirmedRef.current = false;
    removedExceptionsRef.current = [];
    releaseVisibilityHold();
    setUndoToast({ open: false, domain: "" });
    setShowFab(true);
    if (restoredConfig) {
      void processActions?.({
        action: MSG_FAB_TOGGLE,
        args: { fabConfig: restoredConfig },
      });
    }
  }, [processActions, releaseVisibilityHold, undoToast.domain]);

  useEffect(() => {
    if (!undoToast.open) {
      savedConfirmedRef.current = false;
      return;
    }
    const domain =
      pendingDomainRef.current ||
      undoToast.domain ||
      window.location?.hostname ||
      "";
    if (!domain) return;
    const href = window.location?.href || "";

    const fabStorage = getStorageState(STOKEY_FAB, DEFAULT_FAB);
    return fabStorage.subscribe((snapshot) => {
      if (snapshot?.isLoading || snapshot?.isSaving || snapshot?.isRecovering) {
        return;
      }
      const data = snapshot?.data;
      const isVisibleNow = isFabVisible(href, data);

      if (!isVisibleNow) {
        savedConfirmedRef.current = true;
      } else if (savedConfirmedRef.current) {
        savedConfirmedRef.current = false;
        if (undoTimerRef.current) {
          window.clearTimeout(undoTimerRef.current);
          undoTimerRef.current = null;
        }
        pendingDomainRef.current = "";
        releaseVisibilityHold();
        setUndoToast({ open: false, domain: "" });
        setShowFab(true);
      }
    });
  }, [releaseVisibilityHold, undoToast.domain, undoToast.open]);

  useEffect(() => {
    if (!opensMenu || !open) return;

    const ownerDocument = anchorRef.current.ownerDocument;
    // Draggable surfaces stop bubbling events. Capture native events and use
    // their composed paths to identify the menu and FAB across shadow roots.
    const handleClickAway = (event) => {
      const path = event.composedPath();
      const clickedSelectMenu = path.some(
        (node) =>
          node instanceof Element &&
          node.classList?.contains("kt-m3-select__menu")
      );
      if (
        path.includes(menuRef.current) ||
        path.includes(anchorRef.current) ||
        clickedSelectMenu
      ) {
        return;
      }
      closeMenu();
    };
    ownerDocument.addEventListener("click", handleClickAway, true);
    return () => {
      ownerDocument.removeEventListener("click", handleClickAway, true);
    };
  }, [closeMenu, open, opensMenu]);

  // Popper does not observe the anchor's edge-reveal transform animation.
  const updateMenuPosition = useCallback(() => {
    popperRef.current?.update();
  }, []);

  useEffect(() => {
    if (open) {
      popperRef.current?.update();
    }
  }, [open, windowSize]);

  // Handle the start of a drag without changing ordinary click behavior.
  const handleStart = useCallback(() => {
    clearDragClickSuppression();
  }, [clearDragClickSuppression]);

  // Close the menu before its transformed anchor moves away from it.
  const handleMove = useCallback(() => {
    clearDragClickSuppression();
    suppressDragClickRef.current = true;
    closeMenu(true);
  }, [clearDragClickSuppression, closeMenu]);

  // Reset drag click suppression after pointer end or cancellation so later keyboard clicks work.
  const handleEnd = useCallback(
    ({ dragged = false, cancelled = false } = {}) => {
      if (!dragged || cancelled) {
        clearDragClickSuppression();
        return;
      }
      if (suppressDragClickTimerRef.current !== null) {
        window.clearTimeout(suppressDragClickTimerRef.current);
      }
      // 仅屏蔽紧随拖拽释放后的指针 click；若浏览器未派发尾随 click，在当前任务后自动复位。
      suppressDragClickTimerRef.current = window.setTimeout(() => {
        suppressDragClickRef.current = false;
        suppressDragClickTimerRef.current = null;
      }, 0);
    },
    [clearDragClickSuppression]
  );

  const handleDeactivate = useCallback(() => {
    clearDragClickSuppression();
    closeMenu();
  }, [clearDragClickSuppression, closeMenu]);

  // Run an action and close the menu.
  const runAction = useCallback(
    (action) => {
      processActions({ action });
      closeMenu(true);
    },
    [closeMenu, processActions]
  );

  // Open the extension options page in a new browser tab.
  const openSettings = useCallback(() => {
    // Navigation can synchronously deactivate this page. Do not restore focus
    // afterward, which would reveal the FAB again when returning to this tab.
    closeMenu();
    sendBgMsg(MSG_OPEN_OPTIONS);
  }, [closeMenu]);

  // Ignore pointer clicks immediately trailing a drag while keeping keyboard activation responsive.
  const handleClick = useCallback(
    (event) => {
      if (suppressDragClickRef.current) {
        clearDragClickSuppression();
        if (event?.detail !== 0) {
          return;
        }
      }
      // fabClickAction === 1 keeps the legacy direct translation action.
      if (!opensMenu) {
        runAction(MSG_TRANS_TOGGLE);
        return;
      }
      openedByKeyboardRef.current = event?.detail === 0;
      setOpen((current) => !current);
    },
    [clearDragClickSuppression, opensMenu, runAction]
  );

  // Close the menu on Escape from either the FAB anchor or any control inside the panel.
  const handlePanelKeyDown = useCallback(
    (event) => {
      if (!open || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    },
    [closeMenu, open]
  );

  // Close the menu when keyboard focus leaves both the panel and the FAB anchor.
  // Check the persistent `.kt-fab-draggable` host because MenuList's layout-effect
  // autofocus can blur the button before Popper's child Paper attaches `menuRef`.
  const handlePanelBlur = useCallback(
    (event) => {
      if (!open) return;
      const nextTarget = event.relatedTarget;
      const draggableHost = anchorRef.current?.closest?.(".kt-fab-draggable");
      if (
        !nextTarget ||
        menuRef.current?.contains(nextTarget) ||
        anchorRef.current?.contains(nextTarget) ||
        draggableHost?.contains(nextTarget) ||
        nextTarget.closest?.(".kt-m3-select__menu")
      ) {
        return;
      }
      closeMenu();
    },
    [closeMenu, open]
  );

  // Position the FAB at the viewport edge and vertical center on first load.
  const fabProps = useMemo(
    () => ({
      windowSize,
      width: fabSize,
      height: fabSize,
      left: fabX ?? -fabSize,
      top: fabY ?? windowSize.h / 2,
      edge: fabEdge,
    }),
    [windowSize, fabSize, fabX, fabY, fabEdge]
  );

  const items = [
    {
      label: i18n("popup_translate_page"),
      icon: TranslateRoundedIcon,
      action: () => runAction(MSG_TRANS_TOGGLE),
      pressed: pageRule?.transOpen === "true",
    },
  ];

  return (
    <>
      <Draggable
        key="fab"
        halfHide={halfHide}
        idleOpacity={opacity}
        expanded={opensMenu && open} // Keep the anchor fully revealed while the menu is open.
        {...fabProps}
        show={showFab}
        onStart={handleStart}
        onMove={handleMove}
        onEnd={handleEnd}
        onDeactivate={handleDeactivate}
        onPositionTransitionEnd={updateMenuPosition}
        handler={
          <FloatingButton
            id="kt-content-fab-button"
            ref={anchorRef}
            size={fabSize}
            opensMenu={opensMenu}
            open={open}
            translated={pageRule?.transOpen === "true"}
            aria-expanded={opensMenu ? open : undefined}
            aria-haspopup={opensMenu ? "menu" : undefined}
            aria-controls={
              opensMenu && open ? "kt-content-fab-menu" : undefined
            }
            aria-label={i18n("translate")}
            onClick={handleClick}
            onKeyDown={handlePanelKeyDown}
            onBlur={handlePanelBlur}
          />
        }
      >
        <Popper
          popperRef={popperRef}
          open={opensMenu && open && Boolean(anchorRef.current)}
          anchorEl={anchorRef.current}
          placement="top-end"
          // Render inside the content page's shadow root to retain M3Theme styles;
          // a portal to document.body would escape that root.
          disablePortal
          popperOptions={{ strategy: "fixed" }}
          modifiers={FAB_POPPER_MODIFIERS}
        >
          <Paper
            ref={menuRef}
            className="kt-content-fab-menu"
            elevation={0}
            onKeyDown={handlePanelKeyDown}
            onBlur={handlePanelBlur}
          >
            <MenuList
              id="kt-content-fab-menu"
              className="kt-content-fab-menu__list"
              aria-labelledby="kt-content-fab-button"
              autoFocusItem={openedByKeyboardRef.current}
              onKeyDownCapture={handleMenuNavigation}
            >
              {items.map(
                ({ label, icon: Icon, action, disabled, pressed }, index) => {
                  const isToggle = pressed !== undefined;
                  return (
                    <MenuItem
                      className={`kt-content-fab-menu__item ${
                        index === 0 ? "kt-content-fab-menu__item--hero" : ""
                      }`}
                      role={isToggle ? "menuitemcheckbox" : "menuitem"}
                      disabled={disabled}
                      aria-checked={isToggle ? Boolean(pressed) : undefined}
                      onClick={disabled ? undefined : action}
                      key={label}
                    >
                      <ListItemIcon>
                        <Icon />
                      </ListItemIcon>
                      <ListItemText>{label}</ListItemText>
                    </MenuItem>
                  );
                }
              )}
            </MenuList>
            <FabQuickOptions
              pageRule={pageRule}
              processActions={processActions}
              onPageRule={setPageRule}
              onHideOnSite={handleHideOnSite}
              onOpenSettings={openSettings}
            />
          </Paper>
        </Popper>
      </Draggable>
      {undoToast.open && (
        <Snackbar
          open={undoToast.open}
          autoHideDuration={undoToast.error && !undoToast.domain ? 4500 : null}
          onClose={() => {
            if (undoToast.error && !undoToast.domain) {
              setUndoToast({ open: false, domain: "" });
            }
          }}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
          className="kt-fab-undo-snackbar"
        >
          <div
            className="kt-sonner-toast"
            role={undoToast.error ? "alert" : "status"}
            onMouseEnter={() => {
              if (!undoToast.domain) return;
              if (undoTimerRef.current) {
                window.clearTimeout(undoTimerRef.current);
                undoTimerRef.current = null;
              }
              undoRemainingRef.current = Math.max(
                0,
                undoRemainingRef.current -
                  (Date.now() - undoStartedAtRef.current)
              );
              setUndoPaused(true);
            }}
            onMouseLeave={() => {
              if (!undoToast.domain) return;
              setUndoPaused(false);
              scheduleUndoFinish(
                savedConfigRef.current,
                Math.max(600, undoRemainingRef.current)
              );
            }}
            style={{
              minWidth: 260,
              borderColor: undoToast.error
                ? "var(--kt-err)"
                : "var(--kt-linev)",
            }}
          >
            <span style={{ flex: "1 1 auto" }}>
              {i18n(
                undoToast.error
                  ? "error_got_some_wrong"
                  : "fab_hidden_on_site_toast"
              )}
            </span>
            {undoToast.domain && (
              <Button
                color="primary"
                size="small"
                onClick={handleUndoHide}
                sx={{ flex: "none", minWidth: "auto", px: 1, fontWeight: 600 }}
              >
                {i18n("fab_undo")}
              </Button>
            )}
            {undoToast.domain && (
              <span
                className="kt-sonner-toast__track"
                aria-hidden="true"
                style={{
                  animation: "kt-toast-countdown 4500ms linear forwards",
                  animationPlayState: undoPaused ? "paused" : "running",
                }}
              />
            )}
          </div>
        </Snackbar>
      )}
    </>
  );
}

export default function ContentFab(props) {
  return (
    <SettingProvider context="fab">
      <ThemeProvider isolateRem>
        <style>{ACTION_STYLES}</style>
        <ContentFabContent {...props} />
      </ThemeProvider>
    </SettingProvider>
  );
}
