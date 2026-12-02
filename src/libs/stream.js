/**
 * @file stream.js
 * @description 流式翻译响应处理模块。包含 SSE 流数据拆包、XML/JSON/行协议的流式解析、异步队列桥接以及实时打字机渲染的解析辅助方法。
 */

import { JSONParser } from "@streamparser/json";
import {
  OPENAI_COMPAT_TYPES,
  OPT_TRANS_GEMINI,
  OPT_TRANS_CLAUDE,
} from "../config";
import {
  normalizeTranslationItem,
  parseLineTranslationSegments,
  parseXmlTranslationSegments,
  stripThinkBlocks,
} from "./aiResponseParser";
import { mapBoundaryItemToCue } from "../subtitle/subtitleBoundaryProtocol";

/**
 * 创建 Server-Sent Events (SSE) 协议数据流解析器
 * 仅对新到 chunk 执行换行归一化（O(B) 线性复杂度），避免大帧分片到达时 O(B²) 全量扫描。
 * @returns {Function} 生成器函数，接收文本块 chunk 字符并 yield 解析出的 data 数据。
 */
export const createSSEParser = () => {
  let buffer = "";
  let pendingCR = false;

  const extractFrameData = (frame) => {
    const dataLines = [];
    for (const line of frame.split("\n")) {
      if (line.startsWith(":")) continue;
      if (!line.startsWith("data:")) continue;

      let data = line.slice(5);
      if (data.startsWith(" ")) data = data.slice(1);
      dataLines.push(data);
    }

    if (!dataLines.length) return null;
    const data = dataLines.join("\n");
    return data.trim() !== "[DONE]" ? data : null;
  };

  function* drainFrames(isFinal = false) {
    let boundaryIndex = buffer.indexOf("\n\n");
    while (boundaryIndex !== -1) {
      const frame = buffer.slice(0, boundaryIndex);
      buffer = buffer.slice(boundaryIndex + 2);

      const data = extractFrameData(frame);
      if (data !== null) {
        yield data;
      }

      boundaryIndex = buffer.indexOf("\n\n");
    }

    if (isFinal && buffer) {
      const frame = buffer;
      buffer = "";
      const data = extractFrameData(frame);
      if (data !== null) {
        yield data;
      }
    }
  }

  const parse = function* (chunk = "") {
    if (chunk) {
      let piece = pendingCR ? `\r${chunk}` : chunk;
      pendingCR = piece.endsWith("\r");
      if (pendingCR) piece = piece.slice(0, -1);
      if (piece) {
        if (piece.includes("\r")) {
          piece = piece.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        }
        buffer += piece;
      }
    }

    yield* drainFrames(false);
  };

  parse.flush = function* () {
    if (pendingCR) {
      pendingCR = false;
      buffer += "\n";
    }
    yield* drainFrames(true);
  };

  return parse;
};

/**
 * 创建异步队列，用于在事件/回调 API 与 ES6 异步生成器 (Async Generator) 之间提供异步迭代桥接。
 * 允许在生产者（如 SSE 监听器回调）和消费者（如 for await...of 循环）之间同步数据。
 * @returns {Object} 队列操作对象，包含 push、finish、error 以及迭代器 iterate。
 */
export const createAsyncQueue = () => {
  const queue = [];
  let resolve = null;
  let done = false;
  let error = null;

  const wake = () => {
    if (resolve) {
      const next = resolve;
      resolve = null;
      next();
    }
  };

  return {
    // 将数据压入队列，并激活等待消费的 Promise
    push: (data) => {
      if (done) return;
      queue.push(data);
      wake();
    },
    // 标记队列写入完毕，通知消费者迭代结束
    finish: () => {
      if (done) return;
      done = true;
      wake();
    },
    // 标记出错，中途强行中断迭代
    error: (e) => {
      if (done) return;
      error = e;
      done = true;
      wake();
    },
    // 消费者调用的异步迭代器，可使用 for await (const item of queue.iterate(signal)) 形式消费
    async *iterate(signal) {
      if (signal?.aborted) {
        throw new DOMException("The operation was aborted.", "AbortError");
      }
      const onAbort = () => {
        wake();
      };
      signal?.addEventListener?.("abort", onAbort, { once: true });
      const setResolve = (r) => {
        resolve = r;
      };
      try {
        while (!done || queue.length > 0) {
          if (signal?.aborted) {
            throw new DOMException("The operation was aborted.", "AbortError");
          }
          if (queue.length > 0) {
            yield queue.shift();
          } else if (!done) {
            await new Promise(setResolve); // 无数据时挂起等待 push、finish 或 abort
          }
        }
        if (error) throw error;
      } finally {
        signal?.removeEventListener?.("abort", onAbort);
      }
    },
  };
};

/**
 * 从不同大语言模型流式响应的原始 JSON 结构中，精准提取当前文本增量 (Delta Content)
 * @param {Object} json 解析后的 SSE JSON 数据
 * @param {string} apiType API 引擎类型
 * @returns {string} 字符增量，无增量则返回空字符串 ""
 */
export function getStreamDelta(json, apiType) {
  if (OPENAI_COMPAT_TYPES.has(apiType)) {
    if (json?.error) {
      const error = new Error(
        json.error?.message ||
          (typeof json.error === "string" ? json.error : "OpenAI stream failed")
      );
      error.isAIStreamTerminal = true;
      throw error;
    }
    // OpenAI 兼容协议的大模型 delta 提取逻辑
    return json.choices?.[0]?.delta?.content || "";
  }

  switch (apiType) {
    case OPT_TRANS_GEMINI: {
      // 两套 Gemini 协议共用同一接口类型：Interactions 带事件类型，generateContent 返回 candidates。
      const eventType = json.event_type || json.type;
      if (eventType === "error") {
        const error = new Error(
          json.error?.message || "Gemini interaction stream failed"
        );
        error.isAIStreamTerminal = true;
        throw error;
      }
      if (
        eventType === "interaction.status_update" &&
        ["failed", "cancelled", "incomplete", "budget_exceeded"].includes(
          json.status
        )
      ) {
        const error = new Error(
          `Gemini interaction stream ended with status: ${json.status}`
        );
        error.isAIStreamTerminal = true;
        throw error;
      }
      if (eventType) {
        return eventType === "step.delta" && json.delta?.type === "text"
          ? json.delta.text || ""
          : "";
      }

      // 谷歌原生 Gemini API 的 delta 提取逻辑 (排除思维链思考过程，合并同帧多个文本 part)
      const parts = json.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts)) return "";
      let text = "";
      for (const part of parts) {
        if (part && !part.thought && typeof part.text === "string") {
          text += part.text;
        }
      }
      return text;
    }
    case OPT_TRANS_CLAUDE:
      // Anthropic Claude 格式 delta 提取逻辑
      if (json.type === "error") {
        const error = new Error(json.error?.message || "Claude stream failed");
        error.isAIStreamTerminal = true;
        throw error;
      }
      if (json.type === "content_block_delta") {
        return json.delta?.text || "";
      }
      return "";
    default:
      return "";
  }
}

/**
 * 核心逻辑：从流式响应的文本中（随着大模型源源不断输出），即时抽取出已匹配完成的网页翻译段落。
 * 兼容两种非 JSON 序列化的极速传输协议：XML 包裹协议与“管道符+换行”行协议。
 * @param {string} content 当前累计接收到的流式文本
 * @param {Set<number>} processedIds 已处理并上屏的段落 ID 集合 (用于去重，防重复上屏)
 * @yields {{ id: number, translation: [string, string] }} 解析出的段落 ID、译文及语种
 */
export function* parseStreamingSegments(
  content,
  processedIds,
  formatOrOptions = null
) {
  if (!content) return;
  const cleaned = stripThinkBlocks(content);
  if (!cleaned) return;

  const explicitFormat =
    typeof formatOrOptions === "string"
      ? formatOrOptions
      : formatOrOptions?.format || null;
  const detected = explicitFormat || detectStreamFormat(cleaned).type;
  if (detected === "xml") {
    for (const { id, translation } of parseXmlTranslationSegments(cleaned)) {
      if (!processedIds.has(id)) {
        processedIds.add(id);
        yield { id, translation };
      }
    }
    return;
  }

  if (detected === "line") {
    for (const { id, translation } of parseLineTranslationSegments(cleaned, {
      requireCompleteLine: true,
    })) {
      if (!processedIds.has(id)) {
        processedIds.add(id);
        yield { id, translation };
      }
    }
    return;
  }

  // Fallback when format is still undetermined
  const xmlSegments = parseXmlTranslationSegments(cleaned);
  if (xmlSegments.length > 0) {
    for (const { id, translation } of xmlSegments) {
      if (!processedIds.has(id)) {
        processedIds.add(id);
        yield { id, translation };
      }
    }
    return;
  }

  for (const { id, translation } of parseLineTranslationSegments(cleaned, {
    requireCompleteLine: true,
  })) {
    if (!processedIds.has(id)) {
      processedIds.add(id);
      yield { id, translation };
    }
  }
}

function createJsonPrefixFilter() {
  let started = false;
  let inThink = false;
  let thinkTail = "";
  let prefixBuffer = "";

  return {
    get started() {
      return started;
    },
    consume(delta) {
      if (!delta) return "";
      if (started) return delta;

      let chunk = delta;
      while (!started && chunk) {
        if (inThink) {
          const combined = thinkTail + chunk;
          const closeMatch = combined.match(/<\/think>/i);
          if (!closeMatch) {
            thinkTail = combined.slice(-16);
            return "";
          }
          inThink = false;
          thinkTail = "";
          chunk = combined.slice(closeMatch.index + closeMatch[0].length);
          continue;
        }

        prefixBuffer += chunk;
        chunk = "";

        const jsonIdx = prefixBuffer.search(/[{[]/);
        const thinkOpenMatch = prefixBuffer.match(/<think\b[^>]*>/i);
        if (
          thinkOpenMatch &&
          (jsonIdx === -1 || thinkOpenMatch.index < jsonIdx)
        ) {
          inThink = true;
          chunk = prefixBuffer.slice(
            thinkOpenMatch.index + thinkOpenMatch[0].length
          );
          prefixBuffer = "";
          continue;
        }

        // 导语中出现未闭合的 `<think ...` 开始标签时暂缓，避免把标签属性误判为正文
        const unclosedTagIdx = prefixBuffer.search(/<think\b[^>]*$/i);
        if (
          unclosedTagIdx !== -1 &&
          (jsonIdx === -1 || unclosedTagIdx < jsonIdx)
        ) {
          prefixBuffer = prefixBuffer.slice(unclosedTagIdx);
          return "";
        }

        if (jsonIdx !== -1) {
          started = true;
          const rest = prefixBuffer.slice(jsonIdx);
          prefixBuffer = "";
          return rest;
        }

        if (prefixBuffer.length > 64) {
          prefixBuffer = prefixBuffer.slice(-64);
        }
      }

      return "";
    },
  };
}

function createThinkStreamStripper() {
  let inThink = false;
  let pending = "";

  return (delta) => {
    if (!delta) return "";
    let input = pending + delta;
    pending = "";
    let out = "";

    while (input) {
      if (inThink) {
        const closeMatch = input.match(/<\/think>/i);
        if (!closeMatch) {
          const ltIdx = input.lastIndexOf("<");
          if (ltIdx !== -1 && input.length - ltIdx < 8) {
            pending = input.slice(ltIdx);
          }
          break;
        }
        inThink = false;
        input = input.slice(closeMatch.index + closeMatch[0].length);
        continue;
      }

      const openMatch = input.match(/<think\b[^>]*>/i);
      if (openMatch) {
        out += input.slice(0, openMatch.index);
        inThink = true;
        input = input.slice(openMatch.index + openMatch[0].length);
        continue;
      }

      const lastLt = input.lastIndexOf("<");
      if (lastLt !== -1) {
        const tail = input.slice(lastLt);
        if (/^<(?:t(?:h(?:i(?:n(?:k(?:\b[^>]*)?)?)?)?)?)?$/i.test(tail)) {
          out += input.slice(0, lastLt);
          pending = tail;
          break;
        }
      }

      out += input;
      break;
    }

    return out;
  };
}

export function createStreamingJsonParser({ decodeText } = {}) {
  const pending = [];
  const emittedIds = new Set();
  const prefixFilter = createJsonPrefixFilter();
  const parser = new JSONParser({
    paths: ["$.translations.*", "$.*", "$"],
    keepStack: false,
  });

  parser.onValue = ({ value }) => {
    const segment = normalizeTranslationItem(
      value,
      NaN,
      decodeText ? { decodeText } : undefined
    );
    if (segment && !emittedIds.has(segment.id)) {
      emittedIds.add(segment.id);
      pending.push(segment);
    }
  };

  parser.onError = () => {};

  return {
    *write(delta) {
      if (!delta) return;
      const chunk = prefixFilter.consume(delta);
      if (!chunk) return;

      try {
        parser.write(chunk);
      } catch {
        // 忽略流式解析中由残缺 JSON 导致的解析错误
      }
      while (pending.length > 0) {
        yield pending.shift();
      }
    },
    *end() {
      if (!prefixFilter.started) return;
      try {
        parser.end();
      } catch {
        // 忽略
      }
      while (pending.length > 0) {
        yield pending.shift();
      }
    },
  };
}

export function createStreamingSubtitleParser(
  events = [],
  { fromLang = "auto" } = {}
) {
  const prefixFilter = createJsonPrefixFilter();
  let buffer = "";
  let jsonStarted = false;
  let rootIsWrapper = false;
  let scanIndex = 0;
  let depth = 0;
  let bracketDepth = 0;
  let inSubtitleArray = false;
  let subtitleArrayBracketDepth = 0;
  let sawTopLevelArray = false;
  let rootStart = -1;
  let objectStart = -1;
  let inString = false;
  let escaped = false;
  const emittedKeys = new Set();
  let nextBoundaryIndex = 0;
  let boundaryStopped = false;

  const ingestDelta = (delta) => {
    if (!delta) return;
    const chunk = prefixFilter.consume(delta);
    if (!chunk) return;
    if (!jsonStarted) {
      rootIsWrapper = chunk[0] === "{";
      buffer = chunk;
      jsonStarted = true;
      scanIndex = 0;
      depth = 0;
      bracketDepth = 0;
      inSubtitleArray = false;
      subtitleArrayBracketDepth = 0;
      sawTopLevelArray = false;
      rootStart = -1;
      objectStart = -1;
      inString = false;
      escaped = false;
      return;
    }
    buffer += chunk;
  };

  // 支持三种根形态：数组 `[{...}]`、包装对象 `{"subtitles": [{...}]}` 以及单字幕对象 `{"e": 5, "t": "..."}`。
  const extractCompletedObjects = () => {
    const objects = [];
    const targetDepth = rootIsWrapper ? 2 : 1;
    const arrayParentDepth = rootIsWrapper ? 1 : 0;
    let lastConsumedEnd = -1;

    for (let i = scanIndex; i < buffer.length; i++) {
      const ch = buffer[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
        continue;
      }

      if (ch === "[") {
        bracketDepth += 1;
        if (!inSubtitleArray && depth === arrayParentDepth) {
          inSubtitleArray = true;
          subtitleArrayBracketDepth = bracketDepth;
          sawTopLevelArray = true;
          rootStart = -1;
        }
        continue;
      }

      if (ch === "]") {
        if (inSubtitleArray && bracketDepth === subtitleArrayBracketDepth) {
          inSubtitleArray = false;
          subtitleArrayBracketDepth = 0;
        }
        if (bracketDepth > 0) {
          bracketDepth -= 1;
        }
        continue;
      }

      if (ch === "{") {
        depth += 1;
        if (rootIsWrapper && depth === 1 && !sawTopLevelArray) {
          rootStart = i;
        } else if (
          inSubtitleArray &&
          bracketDepth === subtitleArrayBracketDepth &&
          depth === targetDepth
        ) {
          objectStart = i;
        }
        continue;
      }

      if (ch === "}") {
        if (
          inSubtitleArray &&
          bracketDepth === subtitleArrayBracketDepth &&
          depth === targetDepth &&
          objectStart !== -1
        ) {
          objects.push(buffer.slice(objectStart, i + 1));
          lastConsumedEnd = i + 1;
          objectStart = -1;
        } else if (
          rootIsWrapper &&
          depth === 1 &&
          !sawTopLevelArray &&
          rootStart !== -1
        ) {
          objects.push(buffer.slice(rootStart, i + 1));
          lastConsumedEnd = i + 1;
          rootStart = -1;
        }
        if (depth > 0) {
          depth -= 1;
        }
      }
    }

    if (lastConsumedEnd !== -1) {
      buffer = buffer.slice(lastConsumedEnd);
      if (objectStart !== -1) {
        objectStart -= lastConsumedEnd;
      }
      if (rootStart !== -1) {
        rootStart -= lastConsumedEnd;
      }
      scanIndex = buffer.length;
    } else {
      scanIndex = buffer.length;
    }

    return objects;
  };

  const repairMissingColon = (rawObj) =>
    rawObj.replace(/"([a-zA-Z0-9_]+)">>/g, '"$1":"');

  const parseSubtitleObject = (rawObj) => {
    try {
      return JSON.parse(rawObj);
    } catch {
      return JSON.parse(repairMissingColon(rawObj));
    }
  };

  const consumeObjects = (objectStrings) => {
    if (boundaryStopped) return [];
    const subtitles = [];

    for (const objectString of objectStrings) {
      try {
        const item = parseSubtitleObject(objectString);
        const subtitle = mapBoundaryItemToCue(
          item,
          events,
          nextBoundaryIndex,
          fromLang
        );
        // 非法边界会使后续游标失去定义。跨 chunk 也必须停，否则下一次 write 会从旧游标继续发句。
        if (!subtitle) {
          boundaryStopped = true;
          break;
        }
        nextBoundaryIndex = subtitle._ei + 1;

        const key = `${subtitle._si}:${subtitle._ei}`;
        if (emittedKeys.has(key)) continue;
        emittedKeys.add(key);
        subtitles.push(subtitle);
      } catch {
        // 单个对象解析失败同样会破坏隐式起始游标，必须停止后续推进。
        boundaryStopped = true;
        break;
      }
    }

    return subtitles;
  };

  return {
    write(delta = "") {
      if (boundaryStopped) return [];
      ingestDelta(delta);
      if (!jsonStarted) return [];

      return consumeObjects(extractCompletedObjects());
    },
    end() {
      if (boundaryStopped) return [];
      if (!jsonStarted) return [];

      return consumeObjects(extractCompletedObjects());
    },
  };
}

export function detectStreamFormat(content) {
  const stripped = stripThinkBlocks(content).trim();
  if (!stripped) {
    return { type: null, isJson: false, detected: false };
  }
  // 仍在未闭合 <think> 内时暂缓判定格式
  if (/^<think\b/i.test(stripped) && !/<\/think>/i.test(stripped)) {
    return { type: null, isJson: false, detected: false };
  }

  // 优先检查根节点起始标志，避免导语中出现 `[1]` 或译文中出现 `{x}` 劫持格式。
  if (/^<(?:root|t|item|seg)\b/i.test(stripped)) {
    return { type: "xml", isJson: false, detected: true };
  }
  if (/^\d+\s*\|/.test(stripped)) {
    return { type: "line", isJson: false, detected: true };
  }
  if (/^[{[]/.test(stripped)) {
    return { type: "json", isJson: true, detected: true };
  }

  const positions = [
    { type: "xml", pos: stripped.search(/<(?:root|t|item|seg)\b/i) },
    { type: "line", pos: stripped.search(/^\d+\s*\|/m) },
    { type: "json", pos: stripped.search(/[{[]/) },
  ].filter((p) => p.pos !== -1);

  if (positions.length === 0) {
    return { type: null, isJson: false, detected: false };
  }

  const first = positions.reduce((a, b) => (a.pos < b.pos ? a : b));
  return {
    type: first.type,
    isJson: first.type === "json",
    detected: true,
  };
}

export function createRealtimeStreamParser() {
  let format = null; // 判定的流格式："xml" | "json" | "line" | null
  let rawBuffer = "";
  let visibleBuffer = "";
  let xmlCursor = 0;
  let lineCursor = 0;
  const stripThink = createThinkStreamStripper();
  const jsonPrefixFilter = createJsonPrefixFilter();
  const pendingJsonItems = [];
  const lastJsonTextById = new Map();
  const partialTextByParent = new WeakMap();
  const jsonParser = new JSONParser({
    paths: [
      "$.translations.*.text",
      "$.translations.*.translation",
      "$.translations.*.id",
      "$.*.text",
      "$.*.translation",
      "$.*.id",
      "$.text",
      "$.translation",
      "$.id",
    ],
    keepStack: true,
    emitPartialTokens: true,
    emitPartialValues: true,
  });

  const emitJsonPartial = (candidate) => {
    const segment = normalizeTranslationItem(candidate, NaN);
    if (!segment) return;

    const [partialText] = segment.translation;
    if (!partialText || lastJsonTextById.get(segment.id) === partialText) {
      return;
    }

    lastJsonTextById.set(segment.id, partialText);
    pendingJsonItems.push({
      id: segment.id,
      partialText,
      isComplete: false,
    });
  };

  jsonParser.onValue = ({ value, key, parent, partial }) => {
    if (value === undefined || !parent || typeof parent !== "object") return;
    if (key === "text" || key === "translation") {
      partialTextByParent.set(parent, value);
      emitJsonPartial({ ...parent, [key]: value });
    } else if (key === "id") {
      if (partial) return;
      const savedText = partialTextByParent.get(parent);
      if (savedText !== undefined) {
        emitJsonPartial({ ...parent, id: value, text: savedText });
      }
    }
  };
  jsonParser.onError = () => {};

  const XML_CLOSED_RE = /<(t|item|seg)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  const XML_OPEN_RE = /<(t|item|seg)\b([^>]*)>([\s\S]*)$/i;
  const XML_ID_ATTR_RE = /\bid\s*=\s*["']?(\d+)["']?/i;

  // 单调游标增量解析 XML：已闭合段落不再重复扫描，复杂度 O(L)
  const parseXml = (content) => {
    const results = [];
    XML_CLOSED_RE.lastIndex = xmlCursor;
    let match;
    while ((match = XML_CLOSED_RE.exec(content)) !== null) {
      const idMatch = (match[2] || "").match(XML_ID_ATTR_RE);
      if (idMatch) {
        results.push({
          id: parseInt(idMatch[1], 10),
          partialText: match[3].trim(),
          isComplete: true,
        });
      }
      xmlCursor = XML_CLOSED_RE.lastIndex;
    }

    const tail = content.slice(xmlCursor);
    const openMatch = XML_OPEN_RE.exec(tail);
    if (openMatch) {
      const idMatch = (openMatch[2] || "").match(XML_ID_ATTR_RE);
      if (idMatch) {
        const partialText = openMatch[3].replace(/<\/[^>]*$/, "");
        results.push({
          id: parseInt(idMatch[1], 10),
          partialText,
          isComplete: false,
        });
      }
    }
    return results;
  };

  // 单调游标增量解析行协议：已完成行不再重复切分，复杂度 O(L)
  const parseLine = (content) => {
    const results = [];
    let nl = content.indexOf("\n", lineCursor);
    while (nl !== -1) {
      const trimmed = content.slice(lineCursor, nl).trim();
      const pipeMatch = trimmed.match(/^(\d+)\s*\|\s*(.*)/);
      if (pipeMatch) {
        results.push({
          id: parseInt(pipeMatch[1], 10),
          partialText: pipeMatch[2].trim().replace(/<br\s*\/?>/gi, "\n"),
          isComplete: true,
        });
      }
      lineCursor = nl + 1;
      nl = content.indexOf("\n", lineCursor);
    }

    if (lineCursor < content.length) {
      const trimmed = content.slice(lineCursor).trim();
      const pipeMatch = trimmed.match(/^(\d+)\s*\|\s*(.*)/);
      if (pipeMatch) {
        results.push({
          id: parseInt(pipeMatch[1], 10),
          partialText: pipeMatch[2].trim().replace(/<br\s*\/?>/gi, "\n"),
          isComplete: false,
        });
      }
    }
    return results;
  };

  const parseJson = (delta) => {
    const chunk = jsonPrefixFilter.consume(delta);
    if (!chunk) return [];
    try {
      jsonParser.write(chunk);
    } catch {
      // 最终 JSON 解析与非流式回退仍会处理协议异常；实时预览不应中断请求。
    }

    return pendingJsonItems.splice(0);
  };

  return {
    write(delta) {
      if (!delta) return [];
      if (format === "json") {
        return parseJson(delta);
      }

      const visible = stripThink(delta);
      if (!format) {
        rawBuffer += delta;
        visibleBuffer += visible;
        format = detectStreamFormat(visibleBuffer).type;
        if (!format) return [];
        if (format === "json") {
          const initial = rawBuffer;
          rawBuffer = "";
          return parseJson(initial);
        }
        rawBuffer = "";
      } else {
        visibleBuffer += visible;
      }

      switch (format) {
        case "xml":
          return parseXml(visibleBuffer);
        case "line":
          return parseLine(visibleBuffer);
        default:
          return [];
      }
    },
  };
}
