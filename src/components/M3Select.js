import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

const M3_SELECT_CSS = String.raw`
.kt-m3-select {
  position: relative;
  display: inline-flex;
  min-width: 0;
  width: 100%;
  font-family: var(--kt-font-sans);
}

.kt-m3-select__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border-radius: var(--kt-radius-control, 10px);
  border: 1px solid var(--kt-line);
  background: var(--kt-sf0);
  color: var(--kt-on);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out),
    box-shadow var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.kt-m3-select--compact .kt-m3-select__trigger {
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
}

.kt-m3-select__trigger:hover:not(:disabled) {
  border-color: var(--kt-line);
  background: var(--kt-sf1);
}

.kt-m3-select__trigger:focus-visible,
.kt-m3-select[data-open="true"] .kt-m3-select__trigger {
  outline: none;
  border-color: var(--kt-pri);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--kt-pri) 18%, transparent);
}

.kt-m3-select__trigger:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.kt-m3-select__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
}

.kt-m3-select__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-m3-select__label--placeholder {
  color: var(--kt-onv);
}

.kt-m3-select__chevron {
  flex: none;
  color: var(--kt-onv);
  font-size: 18px;
  transition: transform var(--kt-dur, 150ms) var(--kt-ease, ease-out);
}

.kt-m3-select[data-open="true"] .kt-m3-select__chevron {
  transform: rotate(180deg);
}

.kt-m3-select__menu {
  position: fixed;
  z-index: 2147483647;
  display: flex;
  flex-direction: column;
  min-width: 140px;
  padding: 4px;
  border-radius: var(--kt-radius-surface, 12px);
  border: 1px solid var(--kt-line);
  background: var(--kt-sf0);
  color: var(--kt-on);
  box-shadow: var(--kt-shadow-menu);
  transform-origin: top center;
  animation: kt-m3-select-in 140ms var(--kt-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.kt-m3-select__menu[data-placement="top"] {
  transform-origin: bottom center;
}

@keyframes kt-m3-select-in {
  from { opacity: 0; transform: scale(0.97) translateY(-4px); }
  to { opacity: 1; transform: none; }
}

.kt-m3-select__search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--kt-linev);
  color: var(--kt-onv);
}

.kt-m3-select__search input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--kt-on);
  font: inherit;
  font-size: var(--kt-text-sm, 13px);
}

.kt-m3-select__list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kt-m3-select__group {
  padding: 6px 8px 3px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--kt-onv);
}

.kt-m3-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
  padding: 5px 8px;
  border-radius: 7px;
  font-size: var(--kt-text-sm, 13px);
  font-weight: 500;
  line-height: 1.35;
  color: var(--kt-on);
  cursor: pointer;
  user-select: none;
  transition: background-color 110ms var(--kt-ease, ease-out);
}

.kt-m3-select__option[data-active="true"] {
  background: var(--kt-sf1);
}

.kt-m3-select__option[aria-selected="true"] {
  background: var(--kt-pric);
  color: var(--kt-onpric);
}

.kt-m3-select__option[aria-disabled="true"] {
  opacity: 0.45;
  cursor: not-allowed;
}

.kt-m3-select__option-copy {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt-m3-select__option-check {
  flex: none;
  font-size: 15px;
  color: var(--kt-pri);
}

.kt-m3-select__empty {
  padding: 12px 8px;
  text-align: center;
  font-size: var(--kt-text-sm, 13px);
  color: var(--kt-onv);
}

@media (prefers-reduced-motion: reduce) {
  .kt-m3-select__menu {
    animation: none;
  }
  .kt-m3-select__trigger,
  .kt-m3-select__chevron,
  .kt-m3-select__option {
    transition: none;
  }
}
`;

function normalizeOptions(options = []) {
  return options.map((option) =>
    typeof option === "object" && option !== null
      ? {
          value: option.value,
          label: option.label ?? String(option.value ?? ""),
          icon: option.icon ?? null,
          group: option.group || "",
          disabled: Boolean(option.disabled),
          keywords: option.keywords || "",
        }
      : {
          value: option,
          label: String(option),
          icon: null,
          group: "",
          disabled: false,
          keywords: "",
        }
  );
}

/**
 * Shadow-DOM 安全且支持视口上下自动翻转的轻量 M3 浮层选择器。
 * 替代原生 <select> 在 Popup、ContentFab 与 Shadow DOM 中的外观割裂与裁切问题。
 */
export default function M3Select({
  value,
  onChange,
  options = [],
  placeholder = "",
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  multiple = false,
  disabled = false,
  searchable = false,
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  compact = false,
  className = "",
  id,
  renderValue,
  menuMinWidth,
  menuMaxHeight = 260,
}) {
  const listboxId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);
  const optionRefs = useRef([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState({});
  const [placement, setPlacement] = useState("bottom");

  const normalized = useMemo(() => normalizeOptions(options), [options]);
  const selectedValues = useMemo(
    () => (multiple ? (Array.isArray(value) ? value : []) : []),
    [multiple, value]
  );
  const selectedOption = useMemo(
    () =>
      multiple ? null : normalized.find((item) => item.value === value) || null,
    [multiple, normalized, value]
  );
  const selectedOptions = useMemo(
    () =>
      multiple
        ? normalized.filter((item) => selectedValues.includes(item.value))
        : [],
    [multiple, normalized, selectedValues]
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return normalized;
    return normalized.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmed) ||
        String(item.value ?? "")
          .toLowerCase()
          .includes(trimmed) ||
        item.keywords.toLowerCase().includes(trimmed)
    );
  }, [normalized, query]);

  const grouped = useMemo(() => {
    const sections = [];
    const seen = new Map();
    filtered.forEach((option, flatIndex) => {
      const key = option.group || "__default__";
      if (!seen.has(key)) {
        const section = { label: option.group || "", items: [] };
        seen.set(key, section);
        sections.push(section);
      }
      seen.get(key).items.push({ option, flatIndex });
    });
    return sections;
  }, [filtered]);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return undefined;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportWidth = window.innerWidth || 0;
      const viewportHeight = window.innerHeight || 0;
      const gap = 4;
      const margin = 8;
      const spaceBelow = viewportHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const shouldFlip = spaceBelow < 160 && spaceAbove > spaceBelow;
      const availHeight = Math.max(100, shouldFlip ? spaceAbove : spaceBelow);
      const maxH = Math.min(menuMaxHeight, availHeight);
      const width = Math.min(
        Math.max(rect.width, menuMinWidth || 140),
        Math.max(140, viewportWidth - margin * 2)
      );
      let left = rect.left;
      if (left + width > viewportWidth - margin) {
        left = Math.max(margin, viewportWidth - margin - width);
      }
      if (left < margin) left = margin;

      setPlacement(shouldFlip ? "top" : "bottom");
      setMenuStyle(
        shouldFlip
          ? {
              left: `${left}px`,
              bottom: `${viewportHeight - rect.top + gap}px`,
              width: `${width}px`,
              maxHeight: `${maxH}px`,
            }
          : {
              left: `${left}px`,
              top: `${rect.bottom + gap}px`,
              width: `${width}px`,
              maxHeight: `${maxH}px`,
            }
      );
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [menuMaxHeight, menuMinWidth, open]);

  useEffect(() => {
    if (!open) return undefined;
    const initialIndex = filtered.findIndex(
      (item) =>
        !item.disabled &&
        (multiple ? selectedValues.includes(item.value) : item.value === value)
    );
    const firstEnabled = filtered.findIndex((item) => !item.disabled);
    setActiveIndex(initialIndex >= 0 ? initialIndex : firstEnabled);

    if (searchable) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [open, searchable]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      const path =
        typeof event.composedPath === "function" ? event.composedPath() : [];
      const inside =
        (rootRef.current && path.includes(rootRef.current)) ||
        (menuRef.current && path.includes(menuRef.current)) ||
        rootRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target);
      if (!inside) closeMenu(false);
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeMenu(true);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const moveActive = (step) => {
    if (!filtered.length) return;
    let next = activeIndex;
    for (let i = 0; i < filtered.length; i += 1) {
      next = (next + step + filtered.length) % filtered.length;
      if (!filtered[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const commitOption = (option) => {
    if (!option || option.disabled) return;
    if (multiple) {
      const exists = selectedValues.includes(option.value);
      const nextValues = exists
        ? selectedValues.filter((item) => item !== option.value)
        : [...selectedValues, option.value];
      onChange?.(nextValues);
      return;
    }
    onChange?.(option.value);
    closeMenu(true);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;
    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      commitOption(filtered[activeIndex]);
    } else if (event.key === "Tab") {
      closeMenu(false);
    }
  };

  const hasSelection = multiple
    ? selectedValues.length > 0
    : Boolean(selectedOption);
  const displayLabel = renderValue
    ? renderValue(multiple ? selectedOptions : selectedOption)
    : multiple
      ? selectedOptions.length > 0
        ? selectedOptions.map((item) => item.label).join(", ")
        : placeholder
      : selectedOption?.label || placeholder;

  const portalTarget =
    typeof document !== "undefined"
      ? rootRef.current?.closest?.(".kt-m3-root") || document.body
      : null;

  const menuNode = open ? (
    <div
      ref={menuRef}
      className="kt-m3-select__menu"
      data-placement={placement}
      style={menuStyle}
      onWheel={(event) => event.stopPropagation()}
    >
      <style>{M3_SELECT_CSS}</style>
      {searchable && (
        <div className="kt-m3-select__search">
          <SearchRoundedIcon fontSize="small" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
      )}

      <ul
        id={listboxId}
        role="listbox"
        aria-multiselectable={multiple ? "true" : undefined}
        className="kt-m3-select__list"
        tabIndex={-1}
      >
        {filtered.length === 0 ? (
          <li className="kt-m3-select__empty" role="presentation">
            {emptyText}
          </li>
        ) : (
          grouped.map((section, sectionIndex) => (
            <li
              key={section.label || `group-${sectionIndex}`}
              role="presentation"
            >
              {section.label && (
                <div className="kt-m3-select__group">{section.label}</div>
              )}
              {section.items.map(({ option, flatIndex }) => {
                const selected = multiple
                  ? selectedValues.includes(option.value)
                  : option.value === value;
                const active = flatIndex === activeIndex;
                return (
                  <div
                    key={String(option.value)}
                    ref={(el) => {
                      optionRefs.current[flatIndex] = el;
                    }}
                    role="option"
                    aria-selected={selected}
                    aria-disabled={option.disabled}
                    data-active={active ? "true" : "false"}
                    className="kt-m3-select__option"
                    onMouseEnter={() => {
                      if (!option.disabled) setActiveIndex(flatIndex);
                    }}
                    onClick={() => commitOption(option)}
                  >
                    {option.icon && (
                      <span className="kt-m3-select__icon" aria-hidden="true">
                        {option.icon}
                      </span>
                    )}
                    <span className="kt-m3-select__option-copy">
                      {option.label}
                    </span>
                    {selected && (
                      <CheckRoundedIcon
                        className="kt-m3-select__option-check"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </li>
          ))
        )}
      </ul>
    </div>
  ) : null;

  return (
    <div
      ref={rootRef}
      className={`kt-m3-select ${compact ? "kt-m3-select--compact" : ""} ${className}`.trim()}
      data-open={open ? "true" : "false"}
    >
      <style>{M3_SELECT_CSS}</style>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        className="kt-m3-select__trigger"
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={handleKeyDown}
      >
        {!multiple && selectedOption?.icon && (
          <span className="kt-m3-select__icon" aria-hidden="true">
            {selectedOption.icon}
          </span>
        )}
        <span
          className={`kt-m3-select__label ${
            !hasSelection && placeholder
              ? "kt-m3-select__label--placeholder"
              : ""
          }`.trim()}
        >
          {displayLabel}
        </span>
        <KeyboardArrowDownRoundedIcon
          className="kt-m3-select__chevron"
          aria-hidden="true"
        />
      </button>

      {menuNode && portalTarget
        ? createPortal(menuNode, portalTarget)
        : menuNode}
    </div>
  );
}
