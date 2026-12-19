import { useState, useEffect, useRef } from "react";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import { limitNumber, limitFloat } from "../libs/utils";
import { useI18n } from "./I18n";

function getDecimalPlaces(step) {
  const text = String(step);
  const dotIndex = text.indexOf(".");
  return dotIndex === -1 ? 0 : text.length - dotIndex - 1;
}

function clampNumber(num, min, max, isFloat) {
  const boundedMin = min !== undefined ? min : -Infinity;
  const boundedMax = max !== undefined ? max : Infinity;
  return isFloat
    ? limitFloat(num, boundedMin, boundedMax)
    : limitNumber(num, boundedMin, boundedMax);
}

/**
 * 带输入数值验证的文本框 React 组件。
 * 输入中仅拦截非法字符（不对越界中间态提前爆红）；失焦时校验并钳位，短显调整反馈。
 */
function ValidationInput({
  value,
  onChange,
  onBlur,
  onKeyDown,
  name,
  min,
  max,
  isFloat = false,
  endAdornment,
  inputProps,
  InputProps,
  error,
  helperText,
  ...props
}) {
  const i18n = useI18n();
  const [localValue, setLocalValue] = useState(() =>
    value === undefined || value === null ? "" : String(value)
  );
  const [validationError, setValidationError] = useState("");
  const [clampNotice, setClampNotice] = useState("");
  const lastEmittedRef = useRef(undefined);
  const noticeTimerRef = useRef(null);
  const { step: propStep, ...restInputProps } = inputProps || {};
  const allowNegative = min === undefined || min < 0;

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (Object.is(lastEmittedRef.current, value)) {
      lastEmittedRef.current = undefined;
      return;
    }
    lastEmittedRef.current = undefined;
    setLocalValue(value === undefined || value === null ? "" : String(value));
    setValidationError("");
  }, [value]);

  const showClampNotice = (msg) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setClampNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      setClampNotice("");
      noticeTimerRef.current = null;
    }, 2500);
  };

  const formatRangeError = () => {
    if (min !== undefined && max !== undefined) {
      return i18n("validation_range")
        .replace("{min}", min)
        .replace("{max}", max);
    }
    if (min !== undefined) {
      return i18n("validation_min").replace("{min}", min);
    }
    if (max !== undefined) {
      return i18n("validation_max").replace("{max}", max);
    }
    return "";
  };

  const emitValue = (nextValue) => {
    lastEmittedRef.current = nextValue;
    onChange({
      target: {
        name,
        value: nextValue,
      },
      preventDefault: () => {},
    });
  };

  const handleLocalChange = (e) => {
    const raw = e.target.value;
    setLocalValue(raw);
    if (clampNotice) setClampNotice("");

    const trimmed = raw.trim();
    if (trimmed === "") {
      setValidationError("");
      return;
    }

    if (trimmed === "-") {
      if (allowNegative) {
        setValidationError("");
      } else {
        setValidationError(
          formatRangeError() || i18n("validation_number_invalid")
        );
      }
      return;
    }

    if (isFloat && (trimmed === "." || (allowNegative && trimmed === "-."))) {
      setValidationError("");
      return;
    }

    if (!isFloat && /^[+-]?\d+\.\d*$/.test(trimmed)) {
      setValidationError(i18n("validation_integer_only"));
      return;
    }

    const numValue = Number(trimmed);
    if (!Number.isFinite(numValue)) {
      setValidationError(i18n("validation_number_invalid"));
      return;
    }

    if (!isFloat && !Number.isInteger(numValue)) {
      setValidationError(i18n("validation_integer_only"));
      return;
    }

    setValidationError("");
    const belowMin = min !== undefined && numValue < min;
    const aboveMax = max !== undefined && numValue > max;
    if (belowMin || aboveMax) {
      return;
    }

    if (!Object.is(numValue, value)) {
      emitValue(numValue);
    }
  };

  const handleKeyDown = (e) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || props.disabled || restInputProps.readOnly) {
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") {
      return;
    }
    e.preventDefault();

    const trimmed = String(localValue ?? "").trim();
    const parsed = trimmed !== "" ? Number(trimmed) : NaN;
    const propTrimmed =
      value === null || value === undefined ? "" : String(value).trim();
    const parsedProp = propTrimmed !== "" ? Number(propTrimmed) : NaN;
    const fallback = Number.isFinite(parsedProp) ? parsedProp : (min ?? 0);
    const base = Number.isFinite(parsed) ? parsed : fallback;
    const parsedStep = Number(propStep);
    const step =
      Number.isFinite(parsedStep) && parsedStep > 0
        ? parsedStep
        : isFloat
          ? 0.1
          : 1;
    const delta = e.key === "ArrowUp" ? step : -step;
    const decimals = isFloat
      ? Math.max(getDecimalPlaces(step), getDecimalPlaces(base))
      : 0;
    const rawNext = isFloat
      ? Number((base + delta).toFixed(decimals))
      : Math.trunc(base + delta);
    const nextValue = clampNumber(rawNext, min, max, isFloat);

    setValidationError("");
    setLocalValue(String(nextValue));
    if (!Object.is(nextValue, value)) {
      emitValue(nextValue);
    }
  };

  const handleBlur = (e) => {
    onBlur?.(e);
    const trimmed = String(localValue ?? "").trim();
    if (trimmed === "") {
      setLocalValue(value === undefined || value === null ? "" : String(value));
      setValidationError("");
      return;
    }

    const numValue = Number(trimmed);
    if (!Number.isFinite(numValue)) {
      setLocalValue(value === undefined || value === null ? "" : String(value));
      setValidationError("");
      return;
    }

    const validatedValue = clampNumber(numValue, min, max, isFloat);
    if (min !== undefined && numValue < min) {
      showClampNotice(i18n("validation_clamped_min").replace("{min}", min));
    } else if (max !== undefined && numValue > max) {
      showClampNotice(i18n("validation_clamped_max").replace("{max}", max));
    }

    setValidationError("");
    setLocalValue(String(validatedValue));

    if (!Object.is(validatedValue, value)) {
      emitValue(validatedValue);
    }
  };

  const mergedInputProps = endAdornment
    ? {
        ...InputProps,
        endAdornment: (
          <InputAdornment
            position="end"
            sx={{ color: "var(--kt-onv)", fontSize: "var(--kt-text-sm, 13px)" }}
          >
            {endAdornment}
          </InputAdornment>
        ),
      }
    : InputProps;

  return (
    <TextField
      {...props}
      type="text"
      name={name}
      value={localValue}
      error={Boolean(error || validationError)}
      helperText={validationError || clampNotice || helperText}
      onChange={handleLocalChange}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      InputProps={mergedInputProps}
      inputProps={{
        inputMode: isFloat ? "decimal" : "numeric",
        ...restInputProps,
      }}
    />
  );
}

export default ValidationInput;
