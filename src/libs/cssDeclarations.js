/**
 * Split CSS at declaration boundaries.
 *
 * Semicolons inside strings, parentheses, or comments are part of the value.
 * Preserve them so editing or applying inline CSS cannot truncate values such
 * as `url("data:image/svg+xml;utf8,...")`.
 *
 * @param {string} cssString CSS source.
 * @returns {string[]} Declarations with their original whitespace and comments.
 */
const HEX_ESCAPE_STICKY = /[\da-f]{1,6}(?:\r\n|[ \t\n\r\f])?/iy;
const URL_QUOTED_STICKY = /(?:[ \t\n\r\f]|\/\*[\s\S]*?\*\/)*["']/y;

export const splitCssDeclarations = (
  cssString,
  { stripRuleHeader = false } = {}
) => {
  if (!cssString) return [];

  const parts = [];
  let buffer = "";
  const brackets = [];
  let quote = null;
  let inComment = false;
  let inUnquotedUrl = false;
  let name = "";

  for (let i = 0; i < cssString.length; i++) {
    const char = cssString[i];

    if (inUnquotedUrl) {
      buffer += char;
      if (char === "\\" && i + 1 < cssString.length) {
        buffer += cssString[++i];
      } else if (char === ")") {
        inUnquotedUrl = false;
        if (brackets[brackets.length - 1] === "(") brackets.pop();
      }
      continue;
    }
    if (inComment) {
      buffer += char;
      if (char === "*" && cssString[i + 1] === "/") {
        buffer += cssString[++i];
        inComment = false;
      }
      continue;
    }
    if (quote) {
      buffer += char;
      if (char === "\\" && i + 1 < cssString.length) {
        if (cssString[i + 1] === "\r" && cssString[i + 2] === "\n") {
          buffer += "\r\n";
          i += 2;
        } else {
          buffer += cssString[++i];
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
    if (cssString.startsWith("<!--", i)) {
      buffer += "<!--";
      name = "";
      i += 3;
      continue;
    }
    if (char === "\\" && i + 1 < cssString.length) {
      HEX_ESCAPE_STICKY.lastIndex = i + 1;
      const escape = HEX_ESCAPE_STICKY.exec(cssString);
      if (escape) {
        const codePoint = parseInt(escape[0], 16);
        name +=
          codePoint > 0 &&
          codePoint <= 0x10ffff &&
          (codePoint < 0xd800 || codePoint > 0xdfff)
            ? String.fromCodePoint(codePoint)
            : "\ufffd";
        buffer += char + escape[0];
        i += escape[0].length;
      } else {
        name = /[\n\r\f]/.test(cssString[i + 1]) ? "" : name + cssString[i + 1];
        buffer += char + cssString[++i];
      }
      continue;
    }
    if (char === "/" && cssString[i + 1] === "*") {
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
      brackets.push("(");
      if (name.toLowerCase() === "url") {
        URL_QUOTED_STICKY.lastIndex = i + 1;
        inUnquotedUrl = !URL_QUOTED_STICKY.test(cssString);
      }
    } else if (char === "[" || (!stripRuleHeader && char === "{")) {
      brackets.push(char);
    } else if (
      (char === ")" && brackets[brackets.length - 1] === "(") ||
      (char === "]" && brackets[brackets.length - 1] === "[") ||
      (!stripRuleHeader &&
        char === "}" &&
        brackets[brackets.length - 1] === "{")
    ) {
      brackets.pop();
    }
    name = /[-\w\u0080-\uffff#@]/.test(char) ? name + char : "";

    if (brackets.length === 0) {
      if (stripRuleHeader && char === "{") {
        // `{` 之前是选择器或 at-rule 前导，不是声明。
        buffer = "";
        name = "";
        continue;
      }
      if (char === ";" || (stripRuleHeader && char === "}")) {
        if (!stripRuleHeader || buffer.trim()) {
          parts.push(buffer);
        }
        buffer = "";
        continue;
      }
    }
    buffer += char;
  }

  if (!stripRuleHeader || buffer.trim()) {
    parts.push(buffer);
  }
  return parts;
};

/**
 * Strip CSS comments outside strings and unquoted `url(...)` values.
 *
 * @param {string} cssString CSS text.
 * @returns {string}
 */
export const stripCssComments = (cssString) => {
  const source = String(cssString || "");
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
};

/**
 * Parse a single CSS declaration into `{ property, value }`, skipping CSS
 * comments so colons inside comments cannot hijack the declaration separator.
 *
 * @param {string} declaration Single CSS declaration text.
 * @returns {{ property: string, value: string } | null}
 */
export const parseCssDeclaration = (declaration) => {
  if (!declaration) return null;

  let property = "";
  let inComment = false;

  for (let i = 0; i < declaration.length; i++) {
    const char = declaration[i];

    if (inComment) {
      if (char === "*" && declaration[i + 1] === "/") {
        inComment = false;
        property += " ";
        i += 1;
      }
      continue;
    }

    if (char === "\\" && i + 1 < declaration.length) {
      property += char + declaration[++i];
      continue;
    }

    if (char === "/" && declaration[i + 1] === "*") {
      inComment = true;
      i += 1;
      continue;
    }

    if (char === ":") {
      const normalizedProperty = property.trim();
      if (!normalizedProperty) return null;
      return {
        property: normalizedProperty,
        value: declaration.slice(i + 1).trim(),
      };
    }

    property += char;
  }

  return null;
};
