import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Box, ButtonBase, Paper, Portal, Typography } from "@mui/material";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import { limitNumber } from "../../libs/utils";
import { getEditorPortalContainer } from "./portal";

const HEADER_HEIGHT = 48;

// Contain wheel input at each surface, including notifications in a portal.
const containWheel = (event) => {
  const element = event.currentTarget;
  event.stopPropagation();
  const canScroll = event.composedPath().some((node) => {
    if (!(node instanceof Element) || !element.contains(node)) return false;
    const style = getComputedStyle(node);
    return (
      (/(auto|scroll)/.test(style.overflowY) &&
        ((event.deltaY < 0 && node.scrollTop > 0) ||
          (event.deltaY > 0 &&
            node.scrollTop + node.clientHeight < node.scrollHeight - 1))) ||
      (/(auto|scroll)/.test(style.overflowX) &&
        ((event.deltaX < 0 && node.scrollLeft > 0) ||
          (event.deltaX > 0 &&
            node.scrollLeft + node.clientWidth < node.scrollWidth - 1)))
    );
  });
  if (!canScroll && !event.ctrlKey) event.preventDefault();
};

// Shared by the editor and inspector; position is independent of page elements.
export default function FloatingPanel({
  title,
  moveLabel,
  actions,
  children,
  footer,
  notification,
  notificationContainer,
  position,
  onMove,
  onMoveEnd,
  width,
  viewport,
  bodySx,
  scrollResetKey,
}) {
  const panel = useRef(null);
  const bodyRef = useRef(null);
  const origin = useRef(null);
  const lastMove = useRef(null);
  const keyMovePending = useRef(false);
  const keyMoveTimer = useRef(null);
  const onMoveEndRef = useRef(onMoveEnd);
  onMoveEndRef.current = onMoveEnd;
  const [height, setHeight] = useState(0);
  const [notificationElement, setNotificationElement] = useState(null);
  const margin = Math.min(12, viewport.w / 4, viewport.h / 4);
  const panelWidth = Math.min(width, viewport.w - margin * 2);
  const minX = (viewport.x || 0) + margin;
  const minY = (viewport.y || 0) + margin;
  const maxX = minX + viewport.w - panelWidth - margin * 2;
  const maxY = minY + Math.max(0, viewport.h - height - margin * 2);
  const left = limitNumber(position.x, minX, maxX);
  const top = limitNumber(position.y, minY, maxY);

  useLayoutEffect(() => {
    const measure = () =>
      setHeight(panel.current.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    // overscroll-behavior handles scrollable lists. Also consume wheel input
    // over empty lists and fixed controls, where there is no scroll container.
    const elements = [panel.current, notificationElement].filter(Boolean);
    elements.forEach((element) =>
      element.addEventListener("wheel", containWheel, { passive: false })
    );
    return () =>
      elements.forEach((element) =>
        element.removeEventListener("wheel", containWheel)
      );
  }, [notificationElement]);

  const flushKeyMove = useCallback(() => {
    if (keyMoveTimer.current) {
      window.clearTimeout(keyMoveTimer.current);
      keyMoveTimer.current = null;
    }
    if (keyMovePending.current && lastMove.current) {
      const target = lastMove.current;
      keyMovePending.current = false;
      lastMove.current = null;
      onMoveEndRef.current?.(target);
      return;
    }
    keyMovePending.current = false;
  }, []);

  useEffect(() => () => flushKeyMove(), [flushKeyMove]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [scrollResetKey]);

  const move = (x, y) => {
    const next = {
      x: limitNumber(x, minX, maxX),
      y: limitNumber(y, minY, maxY),
    };
    lastMove.current = next;
    onMove(next);
    return next;
  };
  const stopDrag = () => {
    if (origin.current && lastMove.current) onMoveEnd?.(lastMove.current);
    origin.current = null;
    lastMove.current = null;
  };
  return (
    <>
      <Paper
        ref={panel}
        component="aside"
        aria-label={title}
        elevation={0}
        sx={{
          position: "fixed",
          zIndex: 2147483647,
          left,
          top,
          width: panelWidth,
          maxHeight: viewport.h - margin * 2,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          border: "1px solid",
          borderColor: "var(--kt-linev)",
          borderRadius: "var(--kt-radius-panel, 16px)",
          bgcolor: "var(--kt-liquid, var(--kt-sf0))",
          WebkitBackdropFilter: "var(--kt-liquid-blur)",
          backdropFilter: "var(--kt-liquid-blur)",
          color: "var(--kt-on)",
          boxShadow: "var(--kt-shadow-menu)",
          "@media (prefers-reduced-motion: no-preference)": {
            animation:
              "kt-m3-rise var(--kt-dur, 150ms) var(--kt-ease, ease-out)",
          },
        }}
      >
        <Box
          component="header"
          sx={{
            display: "flex",
            alignItems: "center",
            minHeight: HEADER_HEIGHT,
            px: 1.5,
            gap: 1,
            bgcolor: "transparent",
            borderBottom: "1px solid",
            borderColor: "var(--kt-linev)",
            flexShrink: 0,
          }}
        >
          <ButtonBase
            data-rule-editor-move=""
            aria-label={moveLabel}
            title={moveLabel}
            disableRipple
            onPointerDown={(event) => {
              if (event.button !== 0 || event.isPrimary === false) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              origin.current = {
                x: left,
                y: top,
                clientX: event.clientX,
                clientY: event.clientY,
              };
            }}
            onPointerMove={(event) => {
              if (!origin.current) return;
              move(
                origin.current.x + event.clientX - origin.current.clientX,
                origin.current.y + event.clientY - origin.current.clientY
              );
            }}
            onPointerUp={(event) => {
              stopDrag();
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
            onKeyDown={(event) => {
              const directions = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const direction = directions[event.key];
              if (!direction) return;
              event.preventDefault();
              move(left + direction[0] * 24, top + direction[1] * 24);
              keyMovePending.current = true;
              if (keyMoveTimer.current) {
                window.clearTimeout(keyMoveTimer.current);
              }
              keyMoveTimer.current = window.setTimeout(flushKeyMove, 250);
            }}
            onKeyUp={(event) => {
              if (
                ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                  event.key
                )
              ) {
                flushKeyMove();
              }
            }}
            onBlur={flushKeyMove}
            sx={{
              flex: 1,
              minWidth: 0,
              minHeight: 36,
              justifyContent: "flex-start",
              px: 0.5,
              py: 0.5,
              ml: -0.5,
              gap: 0.75,
              borderRadius: "var(--kt-radius-sm, 6px)",
              cursor: "grab",
              userSelect: "none",
              "&:active": { cursor: "grabbing" },
              "&&.Mui-focusVisible": {
                outline: "none",
                boxShadow: "inset 0 0 0 2px var(--kt-pri)",
                "@media (forced-colors: active)": {
                  outline: "2px solid Highlight",
                  outlineOffset: "-2px",
                },
              },
            }}
          >
            <DragIndicatorRoundedIcon
              sx={{ fontSize: 18, flexShrink: 0, color: "var(--kt-onv)" }}
            />
            <Typography
              component="span"
              noWrap
              sx={{
                fontSize: "var(--kt-text-heading, 15px)",
                lineHeight: 1.35,
                fontWeight: 600,
              }}
            >
              {title}
            </Typography>
          </ButtonBase>
          {actions}
        </Box>
        <Box
          ref={bodyRef}
          sx={{
            flex: "1 1 auto",
            overflowY: "auto",
            overscrollBehavior: "contain",
            scrollbarWidth: "auto",
            scrollbarColor: "var(--kt-scrollbar-thumb) transparent",
            minHeight: 0,
            p: 2,
            ...bodySx,
          }}
        >
          {children}
        </Box>
        {footer && (
          <Box
            component="footer"
            sx={{
              p: 1.5,
              bgcolor: "transparent",
              borderTop: "1px solid",
              borderColor: "var(--kt-linev)",
              flexShrink: 0,
              maxHeight: viewport.h * 0.55,
              overflowY: "auto",
              overscrollBehavior: "contain",
              scrollbarWidth: "auto",
              scrollbarColor: "var(--kt-scrollbar-thumb) transparent",
            }}
          >
            {footer}
          </Box>
        )}
      </Paper>
      {notification && (
        <Portal
          container={
            notificationContainer ||
            (() => getEditorPortalContainer(panel.current))
          }
        >
          <Box
            ref={setNotificationElement}
            data-rule-editor-notification=""
            sx={{
              position: "fixed",
              zIndex: 2147483647,
              left: left + 16,
              top: top + HEADER_HEIGHT + 12,
              width: Math.max(0, panelWidth - 32),
              pointerEvents: "none",
            }}
          >
            {notification}
          </Box>
        </Portal>
      )}
    </>
  );
}
