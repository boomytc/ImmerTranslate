import { useState } from "react";
import TextField from "@mui/material/TextField";
import { useI18n } from "../../hooks/I18n";
import { M3_TEXT_BODY } from "../../styles/m3";

export function isValidCssText(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return true;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "{") depth += 1;
    else if (trimmed[i] === "}") depth -= 1;
    if (depth < 0) return false;
  }
  if (depth !== 0) return false;
  if (!trimmed.includes("{") && !trimmed.includes(":")) {
    return false;
  }
  return true;
}

function validateCodeText(text, mode, i18n) {
  const trimmed = String(text || "").trim();
  if (!trimmed || !mode) return "";
  if (mode === "json") {
    try {
      const candidate = trimmed.startsWith("{") ? trimmed : `{${trimmed}}`;
      const parsed = JSON.parse(candidate);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return i18n("code_invalid_json");
      }
      return "";
    } catch {
      return i18n("code_invalid_json");
    }
  }
  if (mode === "css") {
    return isValidCssText(trimmed) ? "" : i18n("code_invalid_css");
  }
  return "";
}

/**
 * 等宽字体代码文本编辑器组件。
 * 默认关闭拼写检查与自动大写，支持 Tab 插入两空格及失焦 JSON/CSS 基础校验。
 */
export default function CodeField({
  InputProps,
  inputProps,
  validateMode,
  onChange,
  onBlur,
  onKeyDown,
  error,
  helperText,
  ...rest
}) {
  const i18n = useI18n();
  const [validationError, setValidationError] = useState("");

  const handleChange = (event) => {
    if (validationError) setValidationError("");
    onChange?.(event);
  };

  const handleBlur = (event) => {
    if (validateMode) {
      setValidationError(
        validateCodeText(event.target.value, validateMode, i18n)
      );
    }
    onBlur?.(event);
  };

  const handleKeyDown = (event) => {
    if (
      event.key === "Tab" &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const target = event.target;
      if (target && typeof target.selectionStart === "number") {
        event.preventDefault();
        const start = target.selectionStart;
        const end = target.selectionEnd;
        const val = target.value;
        const nextVal = `${val.slice(0, start)}  ${val.slice(end)}`;
        target.value = nextVal;
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
        handleChange({
          target,
          currentTarget: target,
          preventDefault: () => {},
        });
        return;
      }
    }
    onKeyDown?.(event);
  };

  return (
    <TextField
      multiline
      {...rest}
      error={Boolean(error || validationError)}
      helperText={validationError || helperText}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      inputProps={{
        spellCheck: false,
        autoCapitalize: "off",
        autoCorrect: "off",
        ...inputProps,
      }}
      InputProps={{
        ...InputProps,
        sx: {
          fontFamily: "var(--kt-font-mono)",
          fontSize: M3_TEXT_BODY,
          ...(InputProps?.sx || {}),
        },
      }}
    />
  );
}
