import { APP_LCNAME } from "../config/app";
import { parseCssDeclaration, splitCssDeclarations } from "./cssDeclarations";

/**
 * Page bilingual nodes must follow the source paragraph's typography.
 * Site rules such as `* { font-size }` or `font { font-size }` set a used
 * value on the inserted element and stop inheritance. Declaring `inherit`
 * inline beats author rules while still tracking dynamic theme / hover
 * changes on the host instead of freezing static computed RGB values.
 */

export const BILINGUAL_TYPOGRAPHY_PROPERTIES = [
  "font-size",
  "font-weight",
  "line-height",
  "color",
  "font-family",
  "letter-spacing",
  "font-style",
  "text-transform",
];

const FONT_SHORTHAND_PROPERTIES = new Set([
  "font-style",
  "font-variant",
  "font-weight",
  "font-stretch",
  "font-size",
  "line-height",
  "font-family",
]);

export const PAGE_TRANSLATION_CHROME_STYLE_ID = `${APP_LCNAME}-page-chrome`;

// Glass / frost stays on the extension shell. Page translations stay flat.
export const PAGE_TRANSLATION_CHROME_CSS = `
${APP_LCNAME}.${APP_LCNAME}-wrapper,
.${APP_LCNAME}-wrapper {
  background-color: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
}
${APP_LCNAME}.${APP_LCNAME}-wrapper > .${APP_LCNAME}-inner,
.${APP_LCNAME}-wrapper > .${APP_LCNAME}-inner {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
}
`;

const OWNED_PROPERTIES_CACHE_LIMIT = 256;
const ownedPropertiesCache = new Map();

const URL_QUOTED_STICKY = /(?:[ \t\n\r\f]|\/\*[\s\S]*?\*\/)*["']/y;
const CSS_PROPERTY_NAME_RE = /^[a-z_-][a-z0-9_-]*$/i;

function stripCssComments(text) {
  const source = String(text || "");
  if (!source.includes("/*")) return source;

  let out = "";
  let quote = null;
  let inComment = false;
  let inUnquotedUrl = false;
  let name = "";

  for (let i = 0; i < source.length; i++) {
    const char = source[i];

    if (inComment) {
      if (char === "*" && source[i + 1] === "/") {
        inComment = false;
        out += " ";
        i += 1;
      }
      continue;
    }

    if (inUnquotedUrl) {
      out += char;
      if (char === "\\" && i + 1 < source.length) {
        out += source[++i];
      } else if (char === ")") {
        inUnquotedUrl = false;
      }
      continue;
    }

    if (quote) {
      out += char;
      if (char === "\\" && i + 1 < source.length) {
        if (source[i + 1] === "\r" && source[i + 2] === "\n") {
          out += "\r\n";
          i += 2;
        } else {
          out += source[++i];
        }
      } else if (
        char === quote ||
        char === "\n" ||
        char === "\r" ||
        char === "\f"
      ) {
        quote = null;
      }
      continue;
    }

    if (char === "\\" && i + 1 < source.length) {
      out += char + source[++i];
      name = "";
      continue;
    }

    if (char === "/" && source[i + 1] === "*") {
      inComment = true;
      name = "";
      i += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      name = "";
      out += char;
      continue;
    }

    if (char === "(") {
      if (name.toLowerCase() === "url") {
        URL_QUOTED_STICKY.lastIndex = i + 1;
        inUnquotedUrl = !URL_QUOTED_STICKY.test(source);
      }
      name = "";
      out += char;
      continue;
    }

    name = /[-\w\u0080-\uffff#@]/.test(char) ? name + char : "";
    out += char;
  }

  return out;
}

/**
 * 按 CSS 词法提取声明片段：跳过字符串、注释与 url(...)，丢弃 `{` 前的选择器/at-rule 前导，
 * 避免 `font:hover { ... }` 等伪类选择器被误判为 `font:` 简写声明。
 */
function extractCssDeclarationParts(styleCode) {
  const source = String(styleCode || "");
  if (!source) return [];

  const parts = [];
  let buffer = "";
  let parenDepth = 0;
  let quote = null;
  let inComment = false;
  let inUnquotedUrl = false;
  let name = "";

  for (let i = 0; i < source.length; i++) {
    const char = source[i];

    if (inComment) {
      buffer += char;
      if (char === "*" && source[i + 1] === "/") {
        buffer += source[++i];
        inComment = false;
      }
      continue;
    }

    if (inUnquotedUrl) {
      buffer += char;
      if (char === "\\" && i + 1 < source.length) {
        buffer += source[++i];
      } else if (char === ")") {
        inUnquotedUrl = false;
        if (parenDepth > 0) parenDepth -= 1;
      }
      continue;
    }

    if (quote) {
      buffer += char;
      if (char === "\\" && i + 1 < source.length) {
        if (source[i + 1] === "\r" && source[i + 2] === "\n") {
          buffer += "\r\n";
          i += 2;
        } else {
          buffer += source[++i];
        }
      } else if (
        char === quote ||
        char === "\n" ||
        char === "\r" ||
        char === "\f"
      ) {
        quote = null;
      }
      continue;
    }

    if (char === "\\" && i + 1 < source.length) {
      buffer += char + source[++i];
      name = "";
      continue;
    }

    if (char === "/" && source[i + 1] === "*") {
      inComment = true;
      name = "";
      buffer += "/*";
      i += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      name = "";
      buffer += char;
      continue;
    }

    if (char === "(") {
      parenDepth += 1;
      if (name.toLowerCase() === "url") {
        URL_QUOTED_STICKY.lastIndex = i + 1;
        inUnquotedUrl = !URL_QUOTED_STICKY.test(source);
      }
      name = "";
      buffer += char;
      continue;
    }

    if (char === ")") {
      if (parenDepth > 0) parenDepth -= 1;
      name = "";
      buffer += char;
      continue;
    }

    if (parenDepth === 0) {
      if (char === "{") {
        // `{` 之前是选择器或 at-rule 前导，不是声明。
        buffer = "";
        name = "";
        continue;
      }
      if (char === ";" || char === "}") {
        if (buffer.trim()) parts.push(buffer);
        buffer = "";
        name = "";
        continue;
      }
    }

    name = /[-\w\u0080-\uffff#@]/.test(char) ? name + char : "";
    buffer += char;
  }

  if (buffer.trim()) parts.push(buffer);
  return parts;
}

function getOwnedProperties(styleCode) {
  if (ownedPropertiesCache.has(styleCode)) {
    return ownedPropertiesCache.get(styleCode);
  }
  const owned = new Set();
  for (const part of extractCssDeclarationParts(styleCode)) {
    const parsed = parseCssDeclaration(part);
    if (parsed && CSS_PROPERTY_NAME_RE.test(parsed.property)) {
      owned.add(parsed.property.toLowerCase());
    }
  }
  if (ownedPropertiesCache.size >= OWNED_PROPERTIES_CACHE_LIMIT) {
    ownedPropertiesCache.delete(ownedPropertiesCache.keys().next().value);
  }
  ownedPropertiesCache.set(styleCode, owned);
  return owned;
}

export function styleOwnsProperty(styleCode, property) {
  if (!styleCode || !property) return false;
  const prop = property.toLowerCase();
  const owned = getOwnedProperties(styleCode);
  if (
    prop !== "font" &&
    FONT_SHORTHAND_PROPERTIES.has(prop) &&
    owned.has("font")
  ) {
    return true;
  }
  return owned.has(prop);
}

/**
 * 读取宿主容器的弹性/网格布局特征，避免在横向 flex 或 grid 中强行换行或撑破列布局。
 */
export function getHostLayoutContext(source) {
  const fallback = {
    isHorizontalFlex: false,
    isFlexWrap: false,
    isGrid: false,
  };
  if (!source || typeof window.getComputedStyle !== "function") {
    return fallback;
  }
  let computed;
  try {
    computed = window.getComputedStyle(source);
  } catch {
    return fallback;
  }
  if (!computed) return fallback;

  const display = computed.display || "";
  const isFlex = display === "flex" || display === "inline-flex";
  const flexDirection = computed.flexDirection || "row";
  const flexWrap = computed.flexWrap || "nowrap";
  const isHorizontalFlex =
    isFlex && flexDirection !== "column" && flexDirection !== "column-reverse";
  const isGrid = display === "grid" || display === "inline-grid";

  return {
    isHorizontalFlex,
    isFlexWrap: isHorizontalFlex && flexWrap !== "nowrap",
    isGrid,
  };
}

/**
 * 为译文容器设置与宿主布局兼容的结构样式。
 * 返回是否适合在容器内使用 `<br>` 换行（横向 nowrap flex 或 grid 中禁用 `<br>`，防止错位）。
 */
export function applyWrapperLayout(
  wrapper,
  source,
  { blockDisplay = false, preferNewline = false } = {}
) {
  const layout = getHostLayoutContext(source);
  if (!wrapper?.style?.setProperty) {
    return { useNewline: preferNewline, isBlockWrapper: blockDisplay };
  }

  if (layout.isHorizontalFlex) {
    wrapper.style.setProperty("min-width", "0");
    wrapper.style.setProperty("max-width", "100%");
    if (layout.isFlexWrap && (blockDisplay || preferNewline)) {
      wrapper.style.setProperty("flex-basis", "100%");
      if (blockDisplay) {
        wrapper.style.setProperty("margin", "8px 0");
        wrapper.style.setProperty("box-sizing", "border-box");
      }
      return { useNewline: false, isBlockWrapper: true };
    }
    // 横向不换行 flex 容器中保持行内收缩，不插入 <br> 破坏行对齐
    return { useNewline: false, isBlockWrapper: false };
  }

  if (layout.isGrid) {
    wrapper.style.setProperty("min-width", "0");
    wrapper.style.setProperty("max-width", "100%");
    return { useNewline: false, isBlockWrapper: false };
  }

  if (blockDisplay) {
    wrapper.style.display = "block";
    wrapper.style.margin = "8px 0";
    wrapper.style.boxSizing = "border-box";
    return { useNewline: false, isBlockWrapper: true };
  }

  return { useNewline: preferNewline, isBlockWrapper: false };
}

export function applySourceTypography(node, source, styleCode = "") {
  if (!node?.style?.setProperty || !source) {
    return;
  }

  BILINGUAL_TYPOGRAPHY_PROPERTIES.forEach((property) => {
    if (styleOwnsProperty(styleCode, property)) return;
    try {
      // 使用 inherit 而非静态计算值和 !important，既可覆盖站点 font/* 规则，
      // 又能在站点切换暗色模式或链接 hover 时动态跟随宿主颜色与字形。
      node.style.setProperty(property, "inherit");
    } catch {
      // Ignore a declaration the browser cannot parse.
    }
  });

  if (
    !styleOwnsProperty(styleCode, "color") &&
    !styleOwnsProperty(styleCode, "-webkit-text-fill-color")
  ) {
    try {
      node.style.setProperty("-webkit-text-fill-color", "currentcolor");
    } catch {
      // Older engines can reject the prefixed property.
    }
  }
}

export function clearInlineCss(node, cssText) {
  if (!cssText || !node?.style?.removeProperty) return;
  splitCssDeclarations(cssText).forEach((part) => {
    const parsed = parseCssDeclaration(part);
    if (!parsed) return;
    try {
      node.style.removeProperty(parsed.property);
    } catch {
      // Ignore invalid property names.
    }
  });
}

export function applyInlineCss(node, cssText) {
  if (!cssText || !node?.style?.setProperty) return;
  splitCssDeclarations(cssText).forEach((part) => {
    const parsed = parseCssDeclaration(part);
    if (!parsed || !parsed.value) return;
    const value = stripCssComments(parsed.value)
      .replace(/!\s*important\s*$/i, "")
      .trim();
    if (!value) return;
    try {
      node.style.setProperty(parsed.property, value, "important");
    } catch {
      // A bad user declaration must not drop the rest of the rule.
    }
  });
}

export function clearPageTranslationChrome(node, { surface = false } = {}) {
  if (!node?.style?.setProperty) return;
  const declarations = [
    ["backdrop-filter", "none"],
    ["-webkit-backdrop-filter", "none"],
    ["box-shadow", "none"],
  ];
  if (surface) {
    declarations.push(
      ["background-color", "transparent"],
      ["background-image", "none"]
    );
  }
  declarations.forEach(([property, value]) => {
    try {
      node.style.setProperty(property, value, "important");
    } catch {
      // Keep translating if a prefix is unsupported.
    }
  });
}

export function ensurePageTranslationChromeStyle(doc = document) {
  if (!doc?.getElementById || !doc.createElement) return;
  if (doc.getElementById(PAGE_TRANSLATION_CHROME_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = PAGE_TRANSLATION_CHROME_STYLE_ID;
  style.textContent = PAGE_TRANSLATION_CHROME_CSS;
  (doc.head || doc.documentElement)?.appendChild(style);
}
