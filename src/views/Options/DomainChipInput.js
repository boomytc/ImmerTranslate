import { useRef, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import Button from "@mui/material/Button";
import { useI18n } from "../../hooks/I18n";
import { useAlert } from "../../hooks/Alert";
import { FieldHelpTooltip } from "./SettingsCard";

const MAX_COLLAPSED_CHIPS = 8;

const parseDomainList = (value = "") => {
  const seen = new Set();
  const result = [];
  String(value || "")
    .split(/[\n,]+/)
    .forEach((part) => {
      const token = part.trim();
      if (!token || seen.has(token)) return;
      seen.add(token);
      result.push(token);
    });
  return result;
};

/**
 * 域名与匹配规则芯片输入组件。
 * 对外保持逗号换行字符串格式完全兼容，避免破坏既有黑名单/规则匹配契约。
 */
export default function DomainChipInput({
  value = "",
  onChange,
  label,
  tooltip,
  placeholder,
  ariaLabel,
  disabled = false,
  className = "",
}) {
  const i18n = useI18n();
  const alert = useAlert();
  const inputRef = useRef(null);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const tokens = parseDomainList(value);
  const hasOverflow = tokens.length > MAX_COLLAPSED_CHIPS;
  const isCollapsed = hasOverflow && !expanded;
  const visibleTokens = isCollapsed
    ? tokens.slice(0, MAX_COLLAPSED_CHIPS)
    : tokens;
  const hiddenCount = tokens.length - visibleTokens.length;

  const emitTokens = (nextTokens) => {
    onChange?.(nextTokens.join(",\n"));
  };

  const commitDraft = (rawText = draft) => {
    const incoming = parseDomainList(rawText);
    if (incoming.length === 0) {
      setDraft("");
      return;
    }
    const seen = new Set(tokens);
    const merged = [...tokens];
    incoming.forEach((item) => {
      if (!seen.has(item)) {
        seen.add(item);
        merged.push(item);
      }
    });
    setDraft("");
    if (merged.length !== tokens.length) {
      if (merged.length > MAX_COLLAPSED_CHIPS) {
        setExpanded(true);
      }
      emitTokens(merged);
    }
  };

  const removeToken = (target) => {
    emitTokens(tokens.filter((item) => item !== target));
  };

  const handleClearAll = () => {
    if (tokens.length === 0) return;
    const backup = value;
    const count = tokens.length;
    setExpanded(false);
    emitTokens([]);
    alert.info(i18n("domain_chip_cleared").replace("{count}", String(count)), {
      action: {
        label: i18n("domain_chip_undo"),
        onClick: () => onChange?.(backup),
      },
    });
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitDraft();
      return;
    }
    if (
      event.key === "Backspace" &&
      !draft &&
      !isCollapsed &&
      tokens.length > 0
    ) {
      event.preventDefault();
      removeToken(tokens[tokens.length - 1]);
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData?.getData("text") || "";
    if (/[\n,]/.test(pasted)) {
      event.preventDefault();
      commitDraft(`${draft}\n${pasted}`);
    }
  };

  const effectiveAriaLabel = ariaLabel || label || i18n("blacklist");
  const showFooterActions = hasOverflow || (tokens.length > 0 && !disabled);

  return (
    <div
      className={`kt-domain-chips ${disabled ? "kt-domain-chips--disabled" : ""} ${className}`.trim()}
    >
      {label && (
        <div className="kt-domain-chips__header">
          <div className="kt-settings-row__label-wrap">
            <span className="kt-domain-chips__label">{label}</span>
            {tooltip && (
              <FieldHelpTooltip
                title={tooltip}
                label={typeof label === "string" ? label : undefined}
              />
            )}
          </div>
        </div>
      )}
      <div
        className="kt-domain-chips__box"
        onClick={() => inputRef.current?.focus()}
      >
        {visibleTokens.map((token) => (
          <span key={token} className="kt-domain-chip">
            <span className="kt-domain-chip__text">{token}</span>
            {!disabled && (
              <button
                type="button"
                className="kt-domain-chip__remove"
                aria-label={i18n("domain_chip_remove").replace("{name}", token)}
                onClick={(event) => {
                  event.stopPropagation();
                  removeToken(token);
                }}
              >
                <CloseRoundedIcon />
              </button>
            )}
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          className="kt-domain-chips__input"
          value={draft}
          disabled={disabled}
          aria-label={effectiveAriaLabel}
          placeholder={placeholder || i18n("domain_chip_placeholder")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => commitDraft()}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />
      </div>
      {showFooterActions && (
        <div className="kt-domain-chips__actions">
          {hasOverflow ? (
            <Button
              size="small"
              variant="text"
              onClick={() => setExpanded((prev) => !prev)}
              sx={{ minWidth: "auto", minHeight: 28, px: 0.75, fontSize: 12 }}
            >
              {isCollapsed
                ? i18n("domain_chip_show_more").replace(
                    "{count}",
                    String(hiddenCount)
                  )
                : i18n("domain_chip_show_less")}
            </Button>
          ) : (
            <span />
          )}
          {tokens.length > 0 && !disabled && (
            <Button
              size="small"
              variant="text"
              onClick={handleClearAll}
              sx={{ minWidth: "auto", minHeight: 28, px: 0.75, fontSize: 12 }}
            >
              {i18n("domain_chip_clear_all")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
