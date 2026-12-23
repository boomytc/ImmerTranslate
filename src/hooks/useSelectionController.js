import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { sleep, limitNumber } from "../libs/utils";
import {
  detectLangFast,
  isPureNumberText,
  normalizeZhLang,
  quickDetectLang,
} from "../libs/detectFast";
import useAutoHideTranBtn from "./useAutoHideTranBtn";
import {
  APP_CONSTS,
  OPT_TRANBOX_BTN_POSITION_FIXED,
  OPT_TRANBOX_BTN_POSITION_MOUSE,
  OPT_TRANBOX_TRIGGER_HOVER,
  OPT_TRANBOX_TRIGGER_SELECT,
  OPT_TRANBOX_TRIGGER_DBLCLICK,
  OPT_TRANBOX_INTERACT_CLICK,
  OPT_TRANBOX_INTERACT_DBLCLICK,
} from "../config";
import {
  getMaxTranBoxX,
  getMaxTranBoxY,
  getTranBoxOuterHeight,
} from "../libs/tranboxPosition";
import { DEFAULT_FAB, normalizeFabAppearance } from "../config/fab";

// Keep in sync with .KT-tranbtn width/height in views/Selection/styles.js.
const TRANBTN_SIZE = DEFAULT_FAB.size;
// Leaves room for the ring and drop shadow so the button is not flush-cut at the viewport edge.
const TRANBTN_VIEWPORT_INSET = 8;
const TRANBTN_MOUSE_GAP = 12;

function getPointerPosition(e) {
  const clientX = e?.clientX;
  const clientY = e?.clientY;
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
    return {
      x: clientX,
      y: clientY,
    };
  }

  const pageX = e?.pageX;
  const pageY = e?.pageY;
  if (Number.isFinite(pageX) && Number.isFinite(pageY)) {
    return {
      x: pageX - window.scrollX,
      y: pageY - window.scrollY,
    };
  }

  return null;
}

function limitButtonPosition(value, min, max) {
  const safeMax = Math.max(min, max);
  return Math.min(Math.max(value, min), safeMax);
}

function toFiniteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function getVisibleViewportBounds() {
  const visualViewport = window.visualViewport;
  const left = visualViewport?.offsetLeft || 0;
  const top = visualViewport?.offsetTop || 0;
  const width =
    visualViewport?.width ||
    document.documentElement?.clientWidth ||
    window.innerWidth;
  const height =
    visualViewport?.height ||
    document.documentElement?.clientHeight ||
    window.innerHeight;

  return { left, top, right: left + width, bottom: top + height };
}

function axisInset(span, size, inset) {
  if (span >= size + inset * 2) return inset;
  return Math.max(0, (span - size) / 2);
}

function clampButtonPosition(left, top, buttonSize = TRANBTN_SIZE) {
  const viewport = getVisibleViewportBounds();
  const insetX = axisInset(
    viewport.right - viewport.left,
    buttonSize,
    TRANBTN_VIEWPORT_INSET
  );
  const insetY = axisInset(
    viewport.bottom - viewport.top,
    buttonSize,
    TRANBTN_VIEWPORT_INSET
  );
  return {
    x: limitButtonPosition(
      left,
      viewport.left + insetX,
      viewport.right - buttonSize - insetX
    ),
    y: limitButtonPosition(
      top,
      viewport.top + insetY,
      viewport.bottom - buttonSize - insetY
    ),
  };
}

function getPointerButtonPosition(
  pointerPosition,
  btnOffsetX = 0,
  btnOffsetY = 0,
  buttonSize = TRANBTN_SIZE
) {
  if (!pointerPosition) return null;

  const offsetX = toFiniteNumber(btnOffsetX);
  const offsetY = toFiniteNumber(btnOffsetY);
  const viewport = getVisibleViewportBounds();

  let left = pointerPosition.x + TRANBTN_MOUSE_GAP + offsetX;
  let top = pointerPosition.y + TRANBTN_MOUSE_GAP + offsetY;

  if (left + buttonSize > viewport.right) {
    left = pointerPosition.x - TRANBTN_MOUSE_GAP - buttonSize + offsetX;
  }
  if (top + buttonSize > viewport.bottom) {
    top = pointerPosition.y - TRANBTN_MOUSE_GAP - buttonSize + offsetY;
  }

  return clampButtonPosition(left, top, buttonSize);
}

function getEventPath(e) {
  return typeof e?.composedPath === "function" ? e.composedPath() : [];
}

function getOriginalEventTarget(e) {
  return getEventPath(e)?.[0] || e?.target;
}

function getSelectionRootFromEvent(e) {
  const target = getOriginalEventTarget(e);
  const root = target?.getRootNode?.();
  return root?.getSelection ? root : document;
}

function isTranboxEvent(e) {
  return getEventPath(e).some(
    (node) =>
      node?.id === APP_CONSTS.boxID ||
      node?.classList?.contains?.(`${APP_CONSTS.boxID}_wrapper`)
  );
}

function isPanelInteractiveTarget(target) {
  return Boolean(
    target?.closest?.(
      'button, input, textarea, select, [role="tab"], [role="button"], [role="option"], [role="listbox"], .kt-m3-select__menu'
    )
  );
}

function isPanelInteractiveEvent(e) {
  return getEventPath(e).some((node) => isPanelInteractiveTarget(node));
}

function isTranButtonEvent(e) {
  return getEventPath(e).some((node) =>
    node?.classList?.contains?.("KT-tranbtn")
  );
}

function isUsableRect(rect) {
  if (!rect) return false;
  return Boolean(
    rect.width ||
      rect.height ||
      rect.left ||
      rect.right ||
      rect.top ||
      rect.bottom
  );
}

function getSelectionRects(selection) {
  try {
    if (!selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const rects = range.getClientRects();
    return {
      rect,
      lastRect: rects.length > 0 ? rects[rects.length - 1] : rect,
    };
  } catch {
    return null;
  }
}

function getSelectionButtonPosition(
  rect,
  btnOffsetX = 0,
  btnOffsetY = 0,
  buttonSize = TRANBTN_SIZE
) {
  if (!rect) return null;

  const offsetX = toFiniteNumber(btnOffsetX);
  const offsetY = toFiniteNumber(btnOffsetY);
  return clampButtonPosition(
    rect.right + offsetX,
    rect.bottom + offsetY,
    buttonSize
  );
}

/**
 * 计算翻译框跟随选区时的最佳显示位置。
 * 默认显示在选区下方，若下方空间不足则智能翻转到上方。若选区过大导致上下均无空间，则停靠在视口顶部。
 */
function getFollowBoxPosition(rect, boxOffsetX, boxOffsetY, boxSize) {
  const x = (rect.left + rect.right) / 2 + boxOffsetX;
  const bottomY = rect.bottom + boxOffsetY;
  const maxY = getMaxTranBoxY(boxSize.h);
  const y =
    bottomY + getTranBoxOuterHeight(boxSize.h) > window.innerHeight
      ? rect.top - getTranBoxOuterHeight(boxSize.h) - boxOffsetY
      : bottomY;

  return {
    x: limitNumber(x, 0, getMaxTranBoxX(boxSize.w)),
    y: limitNumber(y, 0, maxY),
  };
}

function getTargetContext(target) {
  const element =
    target?.nodeType === Node.ELEMENT_NODE ? target : target?.parentElement;
  const container = element?.closest?.(
    "p, li, blockquote, article, section, main, div"
  );
  return (container?.textContent || element?.textContent || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1000);
}

function getSelectionContext(selection) {
  try {
    if (!selection || selection.rangeCount === 0) return "";
    const node = selection.getRangeAt(0).commonAncestorContainer;
    const element =
      node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const container = element?.closest?.(
      "p, li, blockquote, article, section, main, div"
    );
    if (!container) return "";
    return (container?.textContent || element?.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1000);
  } catch {
    return "";
  }
}

export default function useSelectionController({
  tranboxSetting,
  followSelection,
  boxOffsetX,
  boxOffsetY,
  boxSize,
  setBoxPosition,
  hideClickAway,
  fabSize,
}) {
  const effectiveBtnSize =
    typeof fabSize === "number" && Number.isFinite(fabSize)
      ? normalizeFabAppearance({ size: fabSize }).size
      : TRANBTN_SIZE;

  const {
    hideTranBtn = false,
    triggerMode,
    btnPositionMode = OPT_TRANBOX_BTN_POSITION_FIXED,
    btnOffsetX = 0,
    btnOffsetY = 0,
    tranboxInteractMode = "-",
    skipLangs = [],
  } = tranboxSetting;

  const [showBox, setShowBox] = useState(false);
  const [showBtn, setShowBtn] = useState(false);
  const [selectedText, setSelText] = useState("");
  const [text, setText] = useState("");
  const [textContext, setTextContext] = useState("");
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const selectionRootRef = useRef(document);
  const pendingSelectionRef = useRef(null);
  const selectionTaskIdRef = useRef(0);

  useEffect(
    () => () => {
      selectionTaskIdRef.current += 1;
    },
    []
  );

  const getActiveSelection = useCallback(
    () => selectionRootRef.current?.getSelection?.() || window.getSelection(),
    []
  );

  useAutoHideTranBtn(showBtn, setShowBtn, getActiveSelection);

  useEffect(() => {
    if (!showBtn) return;

    const keepButtonInViewport = () => {
      setPosition((current) =>
        clampButtonPosition(current.x, current.y, effectiveBtnSize)
      );
    };
    const visualViewport = window.visualViewport;
    window.addEventListener("resize", keepButtonInViewport);
    visualViewport?.addEventListener("resize", keepButtonInViewport);
    return () => {
      window.removeEventListener("resize", keepButtonInViewport);
      visualViewport?.removeEventListener("resize", keepButtonInViewport);
    };
  }, [effectiveBtnSize, showBtn]);

  const updateShowBox = useCallback((next) => {
    selectionTaskIdRef.current += 1;
    setShowBox(next);
  }, []);

  const commitSelectionSnapshot = useCallback((snapshot) => {
    if (!snapshot?.text) return;

    selectionTaskIdRef.current += 1;
    pendingSelectionRef.current = snapshot;
    setSelText(snapshot.text);
    setTextContext(snapshot.context);
    setShowBtn(false);
    setText(snapshot.text);
    setShowBox(true);
  }, []);

  const handleOpenTranbox = useCallback(
    (inputText) => {
      const pending = pendingSelectionRef.current;
      const snapshot =
        inputText && pending?.text !== inputText
          ? { text: inputText, context: "", source: "manual" }
          : pending || { text: selectedText, context: "", source: "manual" };

      commitSelectionSnapshot(snapshot);
    },
    [commitSelectionSnapshot, selectedText]
  );

  const createSelectionSnapshot = useCallback(
    (selection, pointerPosition, source, target) => {
      const currentSelectedText = selection?.toString()?.trim() || "";
      if (!currentSelectedText) return null;
      const selectionRects = getSelectionRects(selection);
      const rect = isUsableRect(selectionRects?.rect)
        ? selectionRects.rect
        : null;
      const lastRect = isUsableRect(selectionRects?.lastRect)
        ? selectionRects.lastRect
        : rect;

      return {
        text: currentSelectedText,
        context: getSelectionContext(selection) || getTargetContext(target),
        pointerPosition,
        source,
        rect,
        lastRect,
      };
    },
    []
  );

  // 判断当前划词是否应被拦截 (不弹出翻译按钮/翻译框)。
  // 命中条件：纯数字、或与目标语言匹配 (简体/繁体统一视为 zh)。
  const shouldSuppressSelection = useCallback(
    async (text) => {
      if (isPureNumberText(text)) return true;
      if (typeof text !== "string" || !text.trim()) return false;

      // 先进行同步字符集快判（零开销），能明确识别的语言直接走判定
      const quickLang = quickDetectLang(text);
      // 短文本：只有字符集能明确识别时才继续判定（避免拉丁短词误判）
      if (text.length < 4 && !quickLang) return false;

      // 快判有结果则直接用，否则对较长文本走完整异步检测
      const lang = quickLang || (await detectLangFast(text));
      if (!lang) return false;

      const normLang = normalizeZhLang(lang);
      if (skipLangs.includes(normLang)) {
        return true;
      }
      return false;
    },
    [skipLangs]
  );

  const processSelectionSnapshot = useCallback(
    async (snapshot, taskId = ++selectionTaskIdRef.current) => {
      if (taskId !== selectionTaskIdRef.current) return;
      if (!snapshot?.text) {
        setShowBtn(false);
        return;
      }

      pendingSelectionRef.current = snapshot;
      setSelText(snapshot.text);

      // 目标语言/纯数字命中时，禁用划词按钮弹出，但不强行关闭已打开的翻译框
      const suppressed = await shouldSuppressSelection(snapshot.text);
      if (taskId !== selectionTaskIdRef.current) return;
      if (suppressed) {
        setShowBtn(false);
        return;
      }

      // 翻译框内交互模式：拦截面板内选区，等待用户单击/双击触发
      if (snapshot.source === "panel" && tranboxInteractMode !== "-") {
        return;
      }

      if (snapshot.rect && followSelection) {
        setBoxPosition(
          getFollowBoxPosition(snapshot.rect, boxOffsetX, boxOffsetY, boxSize)
        );
      }

      if (
        triggerMode === OPT_TRANBOX_TRIGGER_SELECT ||
        triggerMode === OPT_TRANBOX_TRIGGER_DBLCLICK
      ) {
        commitSelectionSnapshot(snapshot);
        return;
      }

      if (hideTranBtn) {
        setShowBtn(false);
        return;
      }

      const buttonPosition =
        btnPositionMode === OPT_TRANBOX_BTN_POSITION_MOUSE &&
        snapshot.pointerPosition
          ? getPointerButtonPosition(
              snapshot.pointerPosition,
              btnOffsetX,
              btnOffsetY,
              effectiveBtnSize
            )
          : getSelectionButtonPosition(
              snapshot.lastRect,
              btnOffsetX,
              btnOffsetY,
              effectiveBtnSize
            ) ||
            getPointerButtonPosition(
              snapshot.pointerPosition,
              btnOffsetX,
              btnOffsetY,
              effectiveBtnSize
            );

      if (buttonPosition) {
        setShowBtn(true);
        setPosition(buttonPosition);
      } else {
        setShowBtn(false);
      }
    },
    [
      hideTranBtn,
      triggerMode,
      tranboxInteractMode,
      btnPositionMode,
      btnOffsetX,
      btnOffsetY,
      followSelection,
      boxOffsetX,
      boxOffsetY,
      commitSelectionSnapshot,
      boxSize,
      setBoxPosition,
      shouldSuppressSelection,
      effectiveBtnSize,
    ]
  );

  const handleSelectionEvent = useCallback(
    async (e) => {
      if (e.button === 2) return;
      if (isTranButtonEvent(e)) return;

      const isFromTranbox = isTranboxEvent(e);
      if (isFromTranbox && isPanelInteractiveEvent(e)) return;
      const target = getOriginalEventTarget(e);

      // 必须在 await 释放事件循环前获取 selectionRoot，否则 e.composedPath() 会被清空
      const selectionRoot = isFromTranbox
        ? getSelectionRootFromEvent(e)
        : document;

      const pointerPosition = getPointerPosition(e);
      const taskId = ++selectionTaskIdRef.current;
      await sleep(isFromTranbox ? 0 : 200);
      if (taskId !== selectionTaskIdRef.current) return;

      selectionRootRef.current = selectionRoot;

      const selection = isFromTranbox
        ? selectionRoot.getSelection?.()
        : window.getSelection();
      const snapshot = createSelectionSnapshot(
        selection,
        pointerPosition,
        isFromTranbox ? "panel" : "page",
        target
      );

      await processSelectionSnapshot(snapshot, taskId);
    },
    [createSelectionSnapshot, processSelectionSnapshot]
  );

  const handleToggleTranbox = useCallback(() => {
    setShowBtn(false);

    let selection = window.getSelection();
    let snapshot = createSelectionSnapshot(selection, null, "page");

    // 尝试读取当前激活的根节点（如 ShadowRoot）中的选区
    if (!snapshot?.text && selectionRootRef.current) {
      selection =
        selectionRootRef.current.getSelection?.() || window.getSelection();
      snapshot = createSelectionSnapshot(selection, null, "page");
    }

    // 尝试使用最后一次合法的划词快照
    if (!snapshot?.text && pendingSelectionRef.current?.text) {
      snapshot = pendingSelectionRef.current;
    }

    if (!snapshot?.text) {
      selectionTaskIdRef.current += 1;
      setShowBox((pre) => !pre);
      return;
    }

    selectionRootRef.current = document;

    if (snapshot.rect && followSelection) {
      setBoxPosition(
        getFollowBoxPosition(snapshot.rect, boxOffsetX, boxOffsetY, boxSize)
      );
    }

    commitSelectionSnapshot(snapshot);
  }, [
    followSelection,
    boxOffsetX,
    boxOffsetY,
    setBoxPosition,
    boxSize,
    createSelectionSnapshot,
    commitSelectionSnapshot,
  ]);

  const btnEvent = useMemo(() => {
    return triggerMode === OPT_TRANBOX_TRIGGER_HOVER
      ? "onMouseOver"
      : "onMouseUp";
  }, [triggerMode]);

  useEffect(() => {
    // 双击触发模式下监听 dblclick：仅在浏览器双击自动选词时触发，
    // 拖拽选择不会派发 dblclick，从而避免复制等操作时的误触。
    const eventName =
      triggerMode === OPT_TRANBOX_TRIGGER_DBLCLICK ? "dblclick" : "mouseup";

    window.addEventListener(eventName, handleSelectionEvent);
    return () => {
      window.removeEventListener(eventName, handleSelectionEvent);
    };
  }, [handleSelectionEvent, triggerMode]);

  useEffect(() => {
    if (!hideClickAway) return;

    const handleHideBox = (event) => {
      if (isTranboxEvent(event) || isTranButtonEvent(event)) {
        return;
      }
      const selection = window.getSelection();
      if (selection && selection.toString().trim() !== "") {
        return; // Ignore click away if user is selecting text on the page
      }
      setShowBox(false);
    };
    window.addEventListener("click", handleHideBox);
    return () => {
      window.removeEventListener("click", handleHideBox);
    };
  }, [hideClickAway]);

  // 监听翻译框内交互事件（单击/双击选中文本触发新翻译）
  useEffect(() => {
    if (
      tranboxInteractMode !== OPT_TRANBOX_INTERACT_CLICK &&
      tranboxInteractMode !== OPT_TRANBOX_INTERACT_DBLCLICK
    ) {
      return;
    }

    const eventName =
      tranboxInteractMode === OPT_TRANBOX_INTERACT_DBLCLICK
        ? "dblclick"
        : "mouseup";

    function handleInteract(e) {
      if (!isTranboxEvent(e)) return;
      if (isPanelInteractiveEvent(e)) return;
      const target = getOriginalEventTarget(e);
      const selectionRoot = getSelectionRootFromEvent(e);
      const selection = selectionRoot.getSelection?.() || window.getSelection();
      const snapshot = createSelectionSnapshot(
        selection,
        getPointerPosition(e),
        "panel",
        target
      );
      commitSelectionSnapshot(snapshot);
    }

    document.addEventListener(eventName, handleInteract, true);
    return () => {
      document.removeEventListener(eventName, handleInteract, true);
    };
  }, [tranboxInteractMode, createSelectionSnapshot, commitSelectionSnapshot]);

  return {
    showBox,
    setShowBox: updateShowBox,
    showBtn,
    setShowBtn,
    selectedText,
    setSelText,
    text,
    setText,
    textContext,
    position,
    setPosition,
    handleOpenTranbox,
    handleToggleTranbox,
    btnEvent,
  };
}
