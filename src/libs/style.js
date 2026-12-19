import {
  OPT_STYLE_NONE,
  OPT_STYLE_SOFT,
  OPT_STYLE_LEFT_BORDER,
  OPT_STYLE_SUBTLE_CARD,
  OPT_STYLE_LINE,
  OPT_STYLE_DOTLINE,
  OPT_STYLE_DASHLINE,
  OPT_STYLE_WAVYLINE,
  OPT_STYLE_DASHBOX,
  OPT_STYLE_FUZZY,
  OPT_STYLE_HIGHLIGHT,
  OPT_STYLE_BLOCKQUOTE,
  OPT_STYLE_GRADIENT,
  OPT_STYLE_BLINK,
  OPT_STYLE_GLOW,
  OPT_STYLE_COLORFUL,
  DEFAULT_COLOR,
  OPT_STYLE_MARKER,
  OPT_STYLE_GRADIENT_MARKER,
  OPT_STYLE_DASHBOX_BOLD,
  OPT_STYLE_DASHLINE_BOLD,
  OPT_STYLE_WAVYLINE_BOLD,
} from "../config";

const GRADIENT_FLOW_BODY = `
  to {
    background-position: 200% center;
  }
`;

const BLINK_BODY = `
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
`;

const GLOW_BODY = `
  from {
    text-shadow: 0 0 10px #fff,
    0 0 20px #fff,
    0 0 30px #0073e6,
    0 0 40px #0073e6;
  }
  to {
    text-shadow: 0 0 20px #fff,
    0 0 30px #ff4da6,
    0 0 40px #ff4da6,
    0 0 50px #ff4da6;
  }
`;

const KEYFRAMES_CSS = `
@keyframes kt-ts-gradient-flow {${GRADIENT_FLOW_BODY}}
@keyframes kt-ts-blink {${BLINK_BODY}}
@keyframes kt-ts-glow {${GLOW_BODY}}
`;

const genLineStyle = (style, color, thickness = 1) => `
  text-decoration-line: underline;
  text-decoration-style: ${style};
  text-decoration-color: ${color};
  text-decoration-thickness: ${thickness}px;
  text-underline-offset: 0.3em;
  -webkit-text-decoration-line: underline;
  -webkit-text-decoration-style: ${style};
  -webkit-text-decoration-color: ${color};
  -webkit-text-decoration-thickness: ${thickness}px;
  -webkit-text-underline-offset: 0.3em;

  opacity: 0.85;
  -webkit-opacity: 0.85;
  &:hover {
    opacity: 1;
    -webkit-opacity: 1;
  }
`;

const genBuiltinStyles = (color = DEFAULT_COLOR) => ({
  // 纯净继承
  [OPT_STYLE_NONE]: ``,
  // 柔和弱化（自动跟随亮暗宿主色）
  [OPT_STYLE_SOFT]: `
    color: color-mix(in srgb, currentColor 76%, transparent);
    &:hover {
      color: currentColor;
    }
  `,
  // 轻左细线（自动跟随亮暗宿主色）
  [OPT_STYLE_LEFT_BORDER]: `
    display: block;
    padding-inline-start: 0.65em;
    border-inline-start: 2px solid color-mix(in srgb, currentColor 28%, transparent);
  `,
  // 轻底色块（自动跟随亮暗宿主色）
  [OPT_STYLE_SUBTLE_CARD]: `
    display: block;
    padding: 0.2em 0.45em;
    border-radius: 4px;
    background: color-mix(in srgb, currentColor 6%, transparent);
  `,
  // 下划线
  [OPT_STYLE_LINE]: genLineStyle("solid", color),
  // 点状线
  [OPT_STYLE_DOTLINE]: genLineStyle("dotted", color),
  // 虚线
  [OPT_STYLE_DASHLINE]: genLineStyle("dashed", color),
  // 虚线加粗
  [OPT_STYLE_DASHLINE_BOLD]: genLineStyle("dashed", color, 2),
  // 波浪线
  [OPT_STYLE_WAVYLINE]: genLineStyle("wavy", color),
  // 波浪线加粗
  [OPT_STYLE_WAVYLINE_BOLD]: genLineStyle("wavy", color, 2),
  // 虚线框
  [OPT_STYLE_DASHBOX]: `
    border: 1px dashed ${color};
    display: block;
    padding: 0.2em 0.3em;
    box-sizing: border-box;
  `,
  // 虚线框加粗
  [OPT_STYLE_DASHBOX_BOLD]: `
    border: 2px dashed ${color};
    display: block;
    padding: 0.2em 0.3em;
    box-sizing: border-box;
  `,
  // 马克笔
  [OPT_STYLE_MARKER]: `
    background: linear-gradient(to top, color-mix(in srgb, ${color} 28%, transparent) 50%, transparent 50%);
  `,
  // 渐变马克笔
  [OPT_STYLE_GRADIENT_MARKER]: `
    background: linear-gradient(to top, transparent, color-mix(in srgb, ${color} 26%, transparent) 20%, transparent 60%);
  `,
  // 模糊
  [OPT_STYLE_FUZZY]: `
    filter: blur(0.2em);
    -webkit-filter: blur(0.2em);
    transition: filter 160ms cubic-bezier(0.22, 1, 0.36, 1);
    &:hover, &:focus-visible {
      filter: none;
      -webkit-filter: none;
      outline: none;
    }
  `,
  // 高亮
  [OPT_STYLE_HIGHLIGHT]: `
    color: #fff;
    background-color: ${color};
    border-radius: 3px;
    padding-inline: 0.2em;
  `,
  // 引用
  [OPT_STYLE_BLOCKQUOTE]: `
    opacity: 0.85;
    -webkit-opacity: 0.85;
    display: block;
    padding: 0.25em 0.6em;
    border-inline-start: 0.25em solid ${color};
    background: color-mix(in srgb, ${color} 12%, transparent);
    &:hover {
      opacity: 1;
      -webkit-opacity: 1;
    }
  `,
  // 渐变
  [OPT_STYLE_GRADIENT]: `
    background-image: linear-gradient(
      90deg,
      #3b82f6,
      #9333ea,
      #ec4899,
      #3b82f6
    );
    background-size: 200% auto;
    color: transparent;
    -webkit-background-clip: text;
    background-clip: text;
    animation: kt-ts-gradient-flow 4s linear infinite;
    & * {
      background-color: transparent !important;
    }
  `,
  // 闪现
  [OPT_STYLE_BLINK]: `
    animation: kt-ts-blink 1s infinite;
  `,
  // 发光
  [OPT_STYLE_GLOW]: `
    animation: kt-ts-glow 2s ease-in-out infinite alternate;
  `,
  // 多彩
  [OPT_STYLE_COLORFUL]: `
    color: #333;
    background: linear-gradient(
      45deg,
      LightGreen 20%,
      LightPink 20% 40%,
      LightSalmon 40% 60%,
      LightSeaGreen 60% 80%,
      LightSkyBlue 80%
    );
    &:hover {
      color: #111;
    }
  `,
});

const sanitizeClassToken = (slug) =>
  `kt-ts-${String(slug || "").replace(/[^a-zA-Z0-9_-]/g, "_")}`;

/**
 * 生成确定性 CSS 类名映射与单份样式表字符串，供 adoptedStyleSheets 同时注入文档与 Shadow DOM，
 * 避免通过 @emotion/css 向宿主 <head> 重复插入 <style>。
 *
 * @param {Array} customStyles - 用户自定义样式表
 * @returns {Array} [textClass, textStyles]
 */
export const genTextClass = (customStyles = []) => {
  const styles = genBuiltinStyles();
  customStyles.forEach((style) => {
    if (style?.styleSlug) {
      styles[style.styleSlug] = style.styleCode || "";
    }
  });

  const textClass = {};
  let textStyles = KEYFRAMES_CSS;
  Object.entries(styles).forEach(([k, v]) => {
    const className = sanitizeClassToken(k);
    textClass[k] = className;
    if (String(v || "").trim()) {
      textStyles += `\n.${className} {\n${v}\n}\n`;
    }
  });

  return [textClass, textStyles];
};

export const builtinStylesMap = genBuiltinStyles();
