import { useRef, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import Button from "@mui/material/Button";
import { useI18n } from "../../hooks/I18n";
import { useAlert } from "../../hooks/Alert";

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

const isWildcardPattern = (pattern) =>
  pattern.includes("*") || pattern.includes("/") || pattern.includes(":");

/**
 * 域名与匹配规则芯片输入组件。
 * 对外保持逗号换行字符串格式完全兼容，避免破坏既有黑名单/规则匹配契约。
 */
export default function DomainChipInput({
  value = "",
  onChange,
  label,
  helperText,
  placeholder,
  ariaLabel,
  disabled = false,
  className = "",
}) {
  const i18n = useI18n();
  const alert = useAlert();
  const inputRef = useRef(null);
  const [draft, setDraft] = useState("");
  const tokens = parseDomainList(value);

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
    if (event.key === "Backspace" && !draft && tokens.length > 0) {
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

  return (
    <div
      className={`kt-domain-chips ${disabled ? "kt-domain-chips--disabled" : ""} ${className}`.trim()}
    >
      {(label || tokens.length > 0) && (
        <div className="kt-domain-chips__header">
          {label ? (
            <span className="kt-domain-chips__label">{label}</span>
          ) : (
            <span />
          )}
          {tokens.length > 0 && (
            <div className="kt-domain-chips__meta">
              <span className="kt-domain-chips__count">
                {i18n("domain_chip_count").replace(
                  "{count}",
                  String(tokens.length)
                )}
              </span>
              {!disabled && (
                <Button
                  size="small"
                  variant="text"
                  onClick={handleClearAll}
                  sx={{ minWidth: "auto", px: 0.75, py: 0, fontSize: 12 }}
                >
                  {i18n("domain_chip_clear_all")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <div
        className="kt-domain-chips__box"
        onClick={() => inputRef.current?.focus()}
      >
        {tokens.map((token) => {
          const wildcard = isWildcardPattern(token);
          return (
            <span key={token} className="kt-domain-chip">
              <span
                className={`kt-domain-chip__kind ${
                  wildcard ? "kt-domain-chip__kind--wild" : ""
                }`.trim()}
                title={i18n(
                  wildcard ? "domain_chip_wildcard" : "domain_chip_exact"
                )}
              >
                {wildcard ? "*" : "·"}
              </span>
              <span className="kt-domain-chip__text">{token}</span>
              {!disabled && (
                <button
                  type="button"
                  className="kt-domain-chip__remove"
                  aria-label={i18n("domain_chip_remove").replace(
                    "{name}",
                    token
                  )}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeToken(token);
                  }}
                >
                  <CloseRoundedIcon />
                </button>
              )}
            </span>
          );
        })}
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
      {helperText && <p className="kt-domain-chips__helper">{helperText}</p>}
    </div>
  );
}
