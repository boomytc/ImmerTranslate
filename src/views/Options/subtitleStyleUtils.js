import {
  parseCssDeclaration,
  splitCssDeclarations,
} from "../../libs/cssDeclarations";

const NAMED_COLORS = {
  white: "#ffffff",
  black: "#000000",
  red: "#ff0000",
  green: "#00ff00",
  blue: "#0000ff",
  yellow: "#ffff00",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  gray: "#808080",
  grey: "#808080",
  orange: "#ffa500",
  transparent: "#ffffff",
};

/**
 * 将 CSS 字符串解析成键值对 JavaScript 对象
 */
export const parseCssToObject = (cssString) => {
  const result = {};
  if (!cssString) return result;

  const properties = splitCssDeclarations(cssString).filter((p) => p.trim());
  properties.forEach((prop) => {
    const parsed = parseCssDeclaration(prop);
    if (parsed) {
      result[parsed.property] = parsed.value;
    }
  });
  return result;
};

/**
 * 将 JavaScript CSS 样式对象转换回标准 CSS 字符串
 */
export const objectToCss = (obj) => {
  const entries = Object.entries(obj).filter(
    ([, value]) => value !== undefined && value !== ""
  );
  if (entries.length === 0) {
    return "";
  }
  return entries.map(([key, value]) => `${key}: ${value}`).join(";\n") + ";";
};

/**
 * 提取并解析 rgba() 或 rgb() 颜色字符串的 R、G、B、A 属性
 */
export const parseRgba = (rgbaString) => {
  const commaMatch = rgbaString?.match(
    /rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i
  );
  if (commaMatch) {
    const a = commaMatch[4] !== undefined ? parseFloat(commaMatch[4]) : 1;
    return {
      r: parseInt(commaMatch[1], 10),
      g: parseInt(commaMatch[2], 10),
      b: parseInt(commaMatch[3], 10),
      a: Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1,
    };
  }
  const spaceMatch = rgbaString?.match(
    /rgba?\s*\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+%?))?\s*\)/i
  );
  if (spaceMatch) {
    const rawAlpha = spaceMatch[4];
    const a =
      rawAlpha === undefined
        ? 1
        : rawAlpha.endsWith("%")
          ? parseFloat(rawAlpha) / 100
          : parseFloat(rawAlpha);
    return {
      r: parseInt(spaceMatch[1], 10),
      g: parseInt(spaceMatch[2], 10),
      b: parseInt(spaceMatch[3], 10),
      a: Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1,
    };
  }
  return null;
};

/**
 * 将 RGB 十进制数值转换为 Hex 十六进制颜色代码
 */
export const rgbToHex = (r, g, b) => {
  return (
    "#" +
    [r, g, b]
      .map((x) => {
        let v = Number(x);
        if (Number.isNaN(v)) v = 0;
        v = Math.min(255, Math.max(0, Math.round(v)));
        return v.toString(16).padStart(2, "0");
      })
      .join("")
  );
};

/**
 * 严格解析 3 位或 6 位 Hex 颜色字符串（允许省略前导 #）
 */
export const parseHexColor = (input) => {
  if (!input) return null;
  const cleaned = String(input)
    .replace(/\s*!\s*important\s*$/i, "")
    .trim()
    .toLowerCase();
  const shortMatch = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(cleaned);
  if (shortMatch) {
    const r = parseInt(shortMatch[1] + shortMatch[1], 16);
    const g = parseInt(shortMatch[2] + shortMatch[2], 16);
    const b = parseInt(shortMatch[3] + shortMatch[3], 16);
    return { r, g, b, hex: rgbToHex(r, g, b) };
  }
  const fullMatch = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(cleaned);
  if (fullMatch) {
    const r = parseInt(fullMatch[1], 16);
    const g = parseInt(fullMatch[2], 16);
    const b = parseInt(fullMatch[3], 16);
    return { r, g, b, hex: rgbToHex(r, g, b) };
  }
  return null;
};

/**
 * 将 Hex 十六进制颜色代码转换成 RGB 十进制颜色对象
 */
export const hexToRgb = (hex) => {
  const parsed = parseHexColor(hex);
  return parsed
    ? { r: parsed.r, g: parsed.g, b: parsed.b }
    : { r: 0, g: 0, b: 0 };
};

/**
 * 将常见 CSS 颜色值（rgba/rgb/hex/命名色）解析为带透明度的 RGBA 对象
 */
export const parseColorToRgba = (
  colorStr,
  fallback = { r: 0, g: 0, b: 0, a: 0.5 }
) => {
  if (!colorStr) return fallback;
  const cleaned = String(colorStr)
    .replace(/\s*!\s*important\s*$/i, "")
    .trim()
    .toLowerCase();
  if (!cleaned) return fallback;
  if (cleaned === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  const rgba = parseRgba(cleaned);
  if (rgba) return rgba;

  const hex = parseHexColor(cleaned);
  if (hex) return { r: hex.r, g: hex.g, b: hex.b, a: 1 };

  if (NAMED_COLORS[cleaned]) {
    const rgb = hexToRgb(NAMED_COLORS[cleaned]);
    return { ...rgb, a: 1 };
  }
  return fallback;
};

/**
 * 解析背景色输入框内容（支持 Hex 或 rgb/rgba），保留现有透明度并输出标准化 CSS 声明值
 */
export const parseBackgroundColorInput = (input, currentAlpha = 0.5) => {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  const hex = parseHexColor(trimmed);
  if (hex) {
    return {
      hex: hex.hex,
      cssValue: `rgba(${hex.r}, ${hex.g}, ${hex.b}, ${currentAlpha})`,
    };
  }

  const rgba = parseRgba(trimmed);
  if (rgba) {
    const hasExplicitAlpha =
      trimmed.includes("/") || (trimmed.match(/,/g) || []).length >= 3;
    const alpha = hasExplicitAlpha ? rgba.a : currentAlpha;
    return {
      hex: rgbToHex(rgba.r, rgba.g, rgba.b),
      cssValue: `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${alpha})`,
    };
  }

  return null;
};

/**
 * 从 CSS 字体大小声明中解析出滑块参数，保留非标准单位避免粗暴截断
 */
export const parseFontSize = (fontSizeStr) => {
  if (!fontSizeStr) {
    return {
      mode: "clamp",
      min: 1,
      preferred: 2,
      max: 3,
      unit: "rem",
      preferredUnit: "cqw",
      sliderMin: 0.5,
      sliderMax: 5,
      step: 0.1,
      raw: "",
    };
  }

  const trimmed = String(fontSizeStr)
    .replace(/\s*!\s*important\s*$/i, "")
    .trim();
  const clampMatch = trimmed.match(
    /^clamp\s*\(\s*(\d+(?:\.\d+)?|\.\d+)([a-z%]+)\s*,\s*(\d+(?:\.\d+)?|\.\d+)([a-z%]+)\s*,\s*(\d+(?:\.\d+)?|\.\d+)([a-z%]+)\s*\)$/i
  );
  if (clampMatch) {
    const preferred = parseFloat(clampMatch[3]);
    const preferredUnit = clampMatch[4].toLowerCase();
    const isFluidScale = preferredUnit === "cqw" || preferredUnit === "rem";
    return {
      mode: isFluidScale ? "clamp" : "custom",
      min: parseFloat(clampMatch[1]),
      preferred,
      max: parseFloat(clampMatch[5]),
      unit: clampMatch[2].toLowerCase(),
      preferredUnit,
      sliderMin: 0.5,
      sliderMax: Math.max(5, preferred),
      step: 0.1,
      raw: trimmed,
    };
  }

  const simpleMatch = trimmed.match(/^(\d+(?:\.\d+)?|\.\d+)([a-z%]+)$/i);
  if (simpleMatch) {
    const value = parseFloat(simpleMatch[1]);
    const unit = simpleMatch[2].toLowerCase();
    if (unit === "cqw" || unit === "rem" || unit === "em") {
      return {
        mode: "unit",
        min: value * 0.5,
        preferred: value,
        max: value * 1.5,
        unit,
        preferredUnit: unit,
        sliderMin: 0.5,
        sliderMax: Math.max(5, value),
        step: 0.1,
        raw: trimmed,
      };
    }
    if (unit === "%") {
      return {
        mode: "unit",
        min: 50,
        preferred: value,
        max: Math.max(300, value),
        unit,
        preferredUnit: unit,
        sliderMin: 50,
        sliderMax: Math.max(300, value),
        step: 5,
        raw: trimmed,
      };
    }
    if (unit === "px") {
      return {
        mode: "unit",
        min: 10,
        preferred: value,
        max: Math.max(64, value),
        unit,
        preferredUnit: unit,
        sliderMin: 10,
        sliderMax: Math.max(64, value),
        step: 1,
        raw: trimmed,
      };
    }
    return {
      mode: "custom",
      min: 0,
      preferred: value,
      max: value,
      unit,
      preferredUnit: unit,
      sliderMin: 0,
      sliderMax: value,
      step: 0.1,
      raw: trimmed,
    };
  }

  return {
    mode: "custom",
    min: 1,
    preferred: 2,
    max: 3,
    unit: "rem",
    preferredUnit: "cqw",
    sliderMin: 0.5,
    sliderMax: 5,
    step: 0.1,
    raw: trimmed,
  };
};

export const formatFontSizeFromSlider = (fontSize, val) => {
  if (fontSize.mode === "unit") {
    return `${val}${fontSize.unit}`;
  }
  const p = fontSize.preferred || 1;
  const minRatio = fontSize.min / p;
  const maxRatio = fontSize.max / p;
  const nextMin = Math.max(0.1, val * minRatio);
  const nextMax = Math.max(nextMin, val * maxRatio);
  return `clamp(${nextMin.toFixed(2)}${fontSize.unit}, ${val}${fontSize.preferredUnit}, ${nextMax.toFixed(2)}${fontSize.unit})`;
};

/**
 * 将解析后的字号转换为面向用户的滑块参数（相对比例 % 或 px），屏蔽 clamp/cqw 等 CSS 术语
 */
export const getFontSizeSliderConfig = (fontSize) => {
  if (!fontSize || fontSize.mode === "custom") {
    return null;
  }

  if (
    (fontSize.mode === "clamp" && fontSize.preferredUnit === "cqw") ||
    (fontSize.mode === "unit" && fontSize.unit === "cqw")
  ) {
    const value = Math.round(fontSize.preferred * 50);
    return {
      value,
      min: Math.round(fontSize.sliderMin * 50),
      max: Math.max(250, Math.round(fontSize.sliderMax * 50), value),
      step: 5,
      unit: "%",
      toCss: (sliderVal) =>
        formatFontSizeFromSlider(fontSize, Number((sliderVal / 50).toFixed(2))),
    };
  }

  if (
    (fontSize.mode === "clamp" && fontSize.preferredUnit === "rem") ||
    (fontSize.mode === "unit" &&
      (fontSize.unit === "rem" || fontSize.unit === "em"))
  ) {
    const value = Math.round(fontSize.preferred * 100);
    return {
      value,
      min: Math.round(fontSize.sliderMin * 100),
      max: Math.max(300, Math.round(fontSize.sliderMax * 100), value),
      step: 5,
      unit: "%",
      toCss: (sliderVal) =>
        formatFontSizeFromSlider(
          fontSize,
          Number((sliderVal / 100).toFixed(2))
        ),
    };
  }

  if (fontSize.mode === "unit" && fontSize.unit === "%") {
    const value = Math.round(fontSize.preferred);
    return {
      value,
      min: 50,
      max: Math.max(300, value),
      step: 5,
      unit: "%",
      toCss: (sliderVal) => `${sliderVal}%`,
    };
  }

  if (fontSize.mode === "unit" && fontSize.unit === "px") {
    const value = Math.round(fontSize.preferred);
    return {
      value,
      min: 10,
      max: Math.max(64, value),
      step: 1,
      unit: " px",
      toCss: (sliderVal) => `${sliderVal}px`,
    };
  }

  return null;
};

const buildPaddingRange = (vertical, horizontal, unit) => {
  const normalizedUnit = String(unit || "em").toLowerCase();
  if (normalizedUnit === "px") {
    return {
      vertical,
      horizontal,
      unit: normalizedUnit,
      verticalMax: Math.max(32, vertical),
      horizontalMax: Math.max(48, horizontal),
      step: 1,
    };
  }
  if (normalizedUnit === "%") {
    return {
      vertical,
      horizontal,
      unit: normalizedUnit,
      verticalMax: Math.max(10, vertical),
      horizontalMax: Math.max(15, horizontal),
      step: 0.5,
    };
  }
  return {
    vertical,
    horizontal,
    unit: normalizedUnit,
    verticalMax: Math.max(2, vertical),
    horizontalMax: Math.max(3, horizontal),
    step: 0.05,
  };
};

/**
 * 从 CSS 的 padding 声明中解析出上下和左右内边距及滑块范围
 */
export const parsePadding = (paddingStr) => {
  if (!paddingStr) return buildPaddingRange(0.5, 1, "em");

  const normalized = String(paddingStr)
    .replace(/\s*!\s*important\s*$/i, "")
    .trim();
  if (!normalized) return buildPaddingRange(0.5, 1, "em");

  const parts = normalized.split(/\s+/);
  const parseToken = (token) => {
    const match = token.match(/^(\d+(?:\.\d+)?|\.\d+)([a-z%]*)$/i);
    if (!match) return null;
    const value = parseFloat(match[1]);
    if (!Number.isFinite(value)) return null;
    const unit = match[2] ? match[2].toLowerCase() : "";
    if (!unit && value !== 0) return null;
    return { value, unit };
  };

  if (parts.length === 1) {
    const parsed = parseToken(parts[0]);
    if (parsed) {
      return buildPaddingRange(parsed.value, parsed.value, parsed.unit || "em");
    }
  } else if (parts.length === 2) {
    const v = parseToken(parts[0]);
    const h = parseToken(parts[1]);
    if (v && h && (!v.unit || !h.unit || v.unit === h.unit)) {
      return buildPaddingRange(v.value, h.value, v.unit || h.unit || "em");
    }
  }
  return buildPaddingRange(0.5, 1, "em");
};

/**
 * 将常见的 CSS 颜色值规范为 `<input type="color">` 可接受的 7 位十六进制颜色代码
 */
export const colorToHex = (colorStr) => {
  if (!colorStr) return "#ffffff";
  const lower = String(colorStr)
    .replace(/\s*!\s*important\s*$/i, "")
    .toLowerCase()
    .trim();
  if (NAMED_COLORS[lower]) return NAMED_COLORS[lower];
  if (lower.startsWith("#")) {
    if (/^#[0-9a-f]{3}$/.test(lower) || /^#[0-9a-f]{4}$/.test(lower)) {
      return `#${lower[1]}${lower[1]}${lower[2]}${lower[2]}${lower[3]}${lower[3]}`;
    }
    if (/^#[0-9a-f]{6}$/.test(lower)) {
      return lower;
    }
    if (/^#[0-9a-f]{8}$/.test(lower)) {
      return lower.slice(0, 7);
    }
    return "#ffffff";
  }
  const rgba = parseRgba(lower);
  if (rgba) return rgbToHex(rgba.r, rgba.g, rgba.b);
  return "#ffffff";
};
