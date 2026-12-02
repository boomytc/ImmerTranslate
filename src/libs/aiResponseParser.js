const identity = (value) => value;

export const stripThinkBlocks = (content) => {
  if (typeof content !== "string" || !content) return "";
  return content.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "");
};

function parseStrictSegmentId(rawId) {
  if (typeof rawId === "number") {
    return Number.isInteger(rawId) && rawId >= 0 ? rawId : NaN;
  }
  if (typeof rawId === "string") {
    const trimmed = rawId.trim();
    if (!/^\d+$/.test(trimmed)) return NaN;
    const num = Number(trimmed);
    return Number.isInteger(num) && num >= 0 ? num : NaN;
  }
  return NaN;
}

// 所有结构化解析器统一输出 `{ id, translation }`，再按 id 排序。
// `order` 只用于同一个 id 重复出现时保持模型原始输出顺序，不对外暴露。
const sortSegments = (segments) =>
  segments
    .slice()
    .sort((a, b) => a.id - b.id || a.order - b.order)
    .map(({ order, ...segment }) => segment);

export const normalizeTranslationItem = (
  item,
  fallbackId = 0,
  { decodeText = identity } = {}
) => {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }

  // 兼容历史 JSON prompt 与流式 JSON parser 的两种字段名：
  // `text` 是当前默认聚合 JSON prompt 的主字段，`translation` 是部分流式/旧格式的别名。
  const rawText =
    item.text !== undefined
      ? item.text
      : item.translation !== undefined
        ? item.translation
        : undefined;
  if (rawText === undefined || rawText === null) {
    return null;
  }

  // id 必须最终是严格整数。拒绝 "" / "  " / false / true / [] 等隐式强转。
  const rawId = item.id !== undefined ? item.id : fallbackId;
  const id = parseStrictSegmentId(rawId);
  if (!Number.isInteger(id)) {
    return null;
  }

  return {
    id,
    translation: [
      decodeText(String(rawText)),
      // `sourceLanguage` 是 XML/JSON 默认字段，`src` 是自定义接口和旧格式中常见的短字段。
      String(item.sourceLanguage || item.src || ""),
    ],
  };
};

function extractSegmentsFromJson(parsed, { decodeText = identity } = {}) {
  if (!parsed || typeof parsed !== "object") {
    return [];
  }

  // 兼容三类完整 JSON 输出：
  // 1. 数组：[{ id, text }]
  // 2. 包装对象：{ translations: [{ id, text }] }
  // 3. 单对象：{ id, text }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed.translations || (parsed.result ? [parsed.result] : [parsed]);

  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }

  const segments = list
    .map((item, index) => normalizeTranslationItem(item, index, { decodeText }))
    .filter(Boolean)
    .map((segment, order) => ({ ...segment, order }));

  return sortSegments(segments);
}

const MAX_JSON_SCAN_CANDIDATES = 64;

export const parseJsonTranslationSegments = (
  content,
  { decodeText = identity } = {}
) => {
  const cleaned = stripThinkBlocks(content);
  const start = cleaned.search(/[{[]/);
  const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
  if (start < 0 || end < start) return [];

  try {
    const parsed = JSON.parse(cleaned.substring(start, end + 1));
    const segments = extractSegmentsFromJson(parsed, { decodeText });
    if (segments.length > 0) return segments;
  } catch {
    // 前后缀可能包含非 JSON 的 [1] / [Note]，按平衡括号扫描定位合法 JSON。
  }

  const maxSteps = Math.max(cleaned.length * 4, 4096);
  let steps = 0;
  let candidates = 0;

  for (
    let i = start;
    i < cleaned.length &&
    candidates < MAX_JSON_SCAN_CANDIDATES &&
    steps < maxSteps;
    i += 1
  ) {
    const opener = cleaned[i];
    if (opener !== "{" && opener !== "[") continue;
    candidates += 1;
    const closer = opener === "{" ? "}" : "]";
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let j = i; j < cleaned.length && steps < maxSteps; j += 1) {
      steps += 1;
      const ch = cleaned[j];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === opener) {
        depth += 1;
      } else if (ch === closer) {
        depth -= 1;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(cleaned.slice(i, j + 1));
            const segments = extractSegmentsFromJson(parsed, { decodeText });
            if (segments.length > 0) return segments;
          } catch {
            // 非有效翻译载荷，继续向后扫描后续平衡块
          }
          break;
        }
      }
    }
  }
  return [];
};

export const parseXmlTranslationSegments = (content) => {
  const cleaned = stripThinkBlocks(content);
  const segments = [];
  // 仅匹配已经闭合的标签；流式模式下未闭合片段会留到后续 chunk 再解析。
  // 支持 t/item/seg 三种标签名，以兼容不同版本 prompt 或自定义响应格式。
  const tagPattern = /<(t|item|seg)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match;

  while ((match = tagPattern.exec(cleaned)) !== null) {
    const attrs = match[2] || "";
    const idMatch = attrs.match(/\bid\s*=\s*["']?(\d+)["']?/i);
    const sourceMatch = attrs.match(/\bsourceLanguage\s*=\s*["']([^"']*)["']/i);
    const id = idMatch ? Number(idMatch[1]) : segments.length;

    if (!Number.isInteger(id)) {
      continue;
    }

    segments.push({
      id,
      order: segments.length,
      // XML/HTML 片段里的内部标签需要保留给后续渲染，例如译文中包含 <b>React</b>。
      translation: [match[3].trim(), sourceMatch?.[1] || ""],
    });
  }

  return sortSegments(segments);
};

export const parseLineTranslationSegments = (
  content,
  { requireCompleteLine = false, decodeText = identity } = {}
) => {
  const cleaned = stripThinkBlocks(content);
  const endsWithNewline = cleaned.endsWith("\n");
  const lines = cleaned.split("\n");
  const linesToProcess =
    requireCompleteLine && !endsWithNewline ? lines.slice(0, -1) : lines;
  const segments = [];

  for (const line of linesToProcess) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;

    const pipeMatch = trimmedLine.match(/^(\d+)\s*\|\s*(.*)/);
    if (!pipeMatch) continue;

    segments.push({
      id: Number(pipeMatch[1]),
      order: segments.length,
      translation: [
        // 行协议用 <br> 表达译文内部换行，避免模型输出的换行破坏 `id | text` 行结构。
        decodeText(pipeMatch[2].trim().replace(/<br\s*\/?>/gi, "\n")),
        "",
      ],
    });
  }

  return sortSegments(segments);
};

/**
 * 按完整响应的首发格式特征解析结构化翻译结果，避免译文内嵌 `{...}` 或 `<item>` 劫持外层协议。
 */
export const parseCompleteTranslationSegments = (
  content,
  { decodeText = identity } = {}
) => {
  const cleaned = stripThinkBlocks(content).trim();
  if (!cleaned) return [];

  const tryJson = () => parseJsonTranslationSegments(cleaned, { decodeText });
  const tryXml = () => parseXmlTranslationSegments(cleaned);
  const tryLine = () => parseLineTranslationSegments(cleaned, { decodeText });

  // 按最先出现的顶层协议标志决定优先解析顺序
  let order;
  if (/^<(?:root|t|item|seg)\b/i.test(cleaned)) {
    order = [tryXml, tryJson, tryLine];
  } else if (/^\d+\s*\|/.test(cleaned)) {
    order = [tryLine, tryJson, tryXml];
  } else if (/^[{[]/.test(cleaned)) {
    order = [tryJson, tryXml, tryLine];
  } else {
    const markers = [
      { kind: "xml", pos: cleaned.search(/<(?:root|t|item|seg)\b/i) },
      { kind: "line", pos: cleaned.search(/^\d+\s*\|/m) },
      { kind: "json", pos: cleaned.search(/[{[]/) },
    ].filter((m) => m.pos !== -1);
    markers.sort((a, b) => a.pos - b.pos);
    const fnMap = { json: tryJson, xml: tryXml, line: tryLine };
    const seen = new Set();
    order = [];
    for (const m of markers) {
      if (!seen.has(m.kind)) {
        seen.add(m.kind);
        order.push(fnMap[m.kind]);
      }
    }
    for (const kind of ["json", "xml", "line"]) {
      if (!seen.has(kind)) order.push(fnMap[kind]);
    }
  }

  for (const parser of order) {
    const segments = parser();
    if (segments.length > 0) return segments;
  }
  return [];
};
