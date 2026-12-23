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
    if (!open) return;
    setActiveIndex((prev) => {
      if (filtered.length === 0) return -1;
      if (prev >= 0 && prev < filtered.length && !filtered[prev].disabled) {
        return prev;
      }
      return filtered.findIndex((item) => !item.disabled);
    });
  }, [filtered, open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const moveActive = (step) => {
    if (!filtered.length) return;
    let next =
      activeIndex < 0 || activeIndex >= filtered.length
        ? step > 0
          ? -1
          : filtered.length
        : activeIndex;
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

  const activeOptionId =
    open &&
    activeIndex >= 0 &&
    activeIndex < filtered.length &&
    !filtered[activeIndex]?.disabled
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  const menuNode = open ? (
    <div
      ref={menuRef}
      className="kt-m3-select__menu"
      data-placement={placement}
      style={menuStyle}
      onWheel={(event) => event.stopPropagation()}
    >
      {searchable && (
        <div className="kt-m3-select__search">
          <SearchRoundedIcon fontSize="small" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            role="combobox"
            value={query}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              const trimmed = nextQuery.trim().toLowerCase();
              const nextFiltered = trimmed
                ? normalized.filter(
                    (item) =>
                      item.label.toLowerCase().includes(trimmed) ||
                      String(item.value ?? "")
                        .toLowerCase()
                        .includes(trimmed) ||
                      item.keywords.toLowerCase().includes(trimmed)
                  )
                : normalized;
              setActiveIndex(nextFiltered.findIndex((item) => !item.disabled));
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
                    id={`${listboxId}-option-${flatIndex}`}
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
      <button
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={!searchable ? activeOptionId : undefined}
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
