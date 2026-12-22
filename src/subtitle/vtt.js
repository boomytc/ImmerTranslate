import { decodeHTMLEntities } from "../libs/html.js";

const VTT_TIMESTAMP_REGEX = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?$/;
const VTT_TIMING_LINE_REGEX = /^\s*([0-9:.,]+)\s*-->\s*([0-9:.,]+)(?:\s+.*)?$/;
const VTT_INLINE_TIMESTAMP_TAG_REGEX = /<\d+:\d{2}(?::\d{2})?(?:[.,]\d+)?>/g;
// 匹配标准 WebVTT 行内标签（c/v/i/b/u/ruby/rt/lang 等）及平台自定义标签（如 X 的 <X-word-ms ...>）
const VTT_INLINE_TAG_REGEX = /<\/?[a-zA-Z][a-zA-Z0-9._:-]*(?:[\s.:/][^<>]*)?>/g;

/**
 * 将毫秒数转换为标准 VTT 时间戳格式的字符串 (HH:MM:SS.mmm)。
 *
 * @param {number} ms - 总毫秒数
 * @returns {string} - 格式化后的 VTT 时间戳字符串 (HH:MM:SS.mmm)
 */
function formatMillisecondsToTimestamp(ms) {
  const numeric = Number(ms);
  const totalMs = Number.isFinite(numeric)
    ? Math.max(0, Math.round(numeric))
    : 0;
  const milliseconds = String(totalMs % 1000).padStart(3, "0");
  const totalSeconds = Math.floor(totalMs / 1000);

  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");

  return `${hours}:${minutes}:${seconds}.${milliseconds}`;
}

function sanitizeVttPayload(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .join("\n");
}

/**
 * 解析 WebVTT 时间戳（支持 HH:MM:SS.mmm、MM:SS.mmm 与逗号小数分隔符）为毫秒整数。
 *
 * @param {string} rawTimestamp - 原始时间戳字符串
 * @returns {number|null} 毫秒数；格式非法时返回 null
 */
function parseVttTimestamp(rawTimestamp) {
  if (typeof rawTimestamp !== "string") return null;
  const match = rawTimestamp.trim().match(VTT_TIMESTAMP_REGEX);
  if (!match) return null;

  const hasHours = match[1] !== undefined;
  const hours = hasHours ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fraction = match[4] ? Math.round(Number(`0.${match[4]}`) * 1000) : 0;

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    seconds >= 60 ||
    (hasHours && minutes >= 60)
  ) {
    return null;
  }

  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + fraction;
}

/**
 * 解析单条 VTT 时间轴行，忽略尾部 cue settings（如 align:start position:0%）。
 *
 * @param {string} line - 候选时间轴文本行
 * @returns {{start: number, end: number}|null}
 */
function parseVttTimingLine(line) {
  if (typeof line !== "string" || !line.includes("-->")) return null;
  const match = line.match(VTT_TIMING_LINE_REGEX);
  if (!match) return null;

  const start = parseVttTimestamp(match[1]);
  const end = parseVttTimestamp(match[2]);
  if (start === null || end === null || end <= start) {
    return null;
  }

  return { start, end };
}

/**
 * 清洗单条 VTT cue 文本：剥离行内标签与时间戳标签、解码 HTML 实体、移除零宽空格并折叠多余空白。
 * 先剥离 VTT 标签再解码 HTML 实体，避免误删经转义的字面量尖括号文本。
 *
 * @param {string} rawText - 原始 cue 文本
 * @returns {string}
 */
function cleanVttCueText(rawText) {
  if (rawText == null) return "";
  const stripped = String(rawText)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(VTT_INLINE_TIMESTAMP_TAG_REGEX, "")
    .replace(VTT_INLINE_TAG_REGEX, "");

  return decodeHTMLEntities(stripped)
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 将原始字幕 cue 数组标准化为严格单调、无重叠的 `{ start, end, text }` 毫秒区间列表，
 * 保证 BilingualSubtitleManager 二分查找在任意播放时刻都不会漏命中有效字幕。
 *
 * @param {Array<{start: number, end: number, text: string}>} cues - 毫秒时间轴字幕数组
 * @param {object} [options]
 * @param {boolean} [options.cleanText=true] - 是否对 cue 文本执行 VTT 标签清洗与实体解码
 * @returns {Array<{start: number, end: number, text: string}>}
 */
export function normalizeSubtitleCues(cues, { cleanText = true } = {}) {
  if (!Array.isArray(cues) || cues.length === 0) {
    return [];
  }

  const validCues = [];
  for (const cue of cues) {
    if (!cue || cue.start == null || cue.end == null) continue;
    if (cue.start === "" || cue.end === "") continue;

    const rawStart = Number(cue.start);
    const rawEnd = Number(cue.end);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue;

    const start = Math.max(0, Math.round(rawStart));
    const end = Math.round(rawEnd);
    if (end <= start) continue;

    const text = cleanText
      ? cleanVttCueText(cue.text)
      : String(cue.text ?? "")
          .replace(/[\u200B\uFEFF]/g, "")
          .replace(/\s+/g, " ")
          .trim();
    if (!text) continue;

    validCues.push({ start, end, text });
  }

  if (validCues.length === 0) {
    return [];
  }

  // ES2019+ 稳定排序：相同 start 时保留原有行序，便于同时刻多行字幕自然拼接
  validCues.sort((a, b) => a.start - b.start);

  const normalized = [];
  let prevMergedParts = new Set();

  for (const next of validCues) {
    const prev = normalized[normalized.length - 1];
    if (!prev) {
      normalized.push({ start: next.start, end: next.end, text: next.text });
      prevMergedParts = new Set([next.text]);
      continue;
    }

    // 1. 同一起点：去重并合并同时刻多行/多说话人字幕，取较大结束时间
    if (next.start === prev.start) {
      prev.end = Math.max(prev.end, next.end);
      if (next.text === prev.text || prevMergedParts.has(next.text)) {
        continue;
      }
      if (next.text.startsWith(prev.text)) {
        prev.text = next.text;
        prevMergedParts.add(next.text);
      } else if (!prev.text.startsWith(next.text)) {
        prev.text = `${prev.text} ${next.text}`;
        prevMergedParts.add(next.text);
      }
      continue;
    }

    // 2. 相邻或重叠且文本完全一致（常见于 HLS 分片边界重复）：合并为单个连续区间
    if (next.text === prev.text && next.start <= prev.end) {
      prev.end = Math.max(prev.end, next.end);
      continue;
    }

    // 3. 滚动/重叠字幕（next.start > prev.start && next.start < prev.end）：
    // 截断前一条的结束时间到新字幕起点，维持严格单调无重叠区间
    if (next.start < prev.end) {
      prev.end = next.start;
    }

    normalized.push({ start: next.start, end: next.end, text: next.text });
    prevMergedParts = new Set([next.text]);
  }

  return normalized;
}

/**
 * 解析标准及 HLS WebVTT 字幕文本，返回有序、去重且无重叠的 `{ start, end, text }` 毫秒数组。
 *
 * @param {string} vttText - 原始 WebVTT 文本内容
 * @returns {Array<{start: number, end: number, text: string}>}
 */
export function parseVtt(vttText) {
  if (typeof vttText !== "string" || !vttText.trim()) {
    return [];
  }

  const normalizedText = vttText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalizedText.split(/\n[ \t]*\n+/);
  const rawCues = [];

  for (const rawBlock of blocks) {
    const trimmedBlock = rawBlock.trim();
    if (!trimmedBlock) continue;
    const lines = trimmedBlock.split("\n");
    const firstTrimmed = lines[0]?.trim() || "";
    if (!firstTrimmed) continue;

    // 按 WebVTT 规范跳过 NOTE / STYLE / REGION 元数据块
    if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(firstTrimmed)) {
      continue;
    }

    let currentTiming = null;
    let currentPayloadLines = [];

    const flushCue = () => {
      if (!currentTiming) return;
      if (currentPayloadLines.length > 0) {
        rawCues.push({
          start: currentTiming.start,
          end: currentTiming.end,
          text: currentPayloadLines.join("\n"),
        });
      }
      currentTiming = null;
      currentPayloadLines = [];
    };

    for (const line of lines) {
      const timing = parseVttTimingLine(line);
      if (timing) {
        flushCue();
        currentTiming = timing;
      } else if (currentTiming) {
        currentPayloadLines.push(line);
      }
    }

    flushCue();
  }

  return normalizeSubtitleCues(rawCues, { cleanText: true });
}

/**
 * 把字幕 cue 构造成标准双语 VTT。
 *
 * @param {Array<Object>} cues - 包含 start, end, text, translation 属性的字幕对象数组
 * @returns {string} - 重构后的标准 VTT 字幕文件内容文本
 */
export function buildBilingualVtt(cues) {
  if (!Array.isArray(cues)) {
    return "WEBVTT";
  }

  const header = "WEBVTT";

  // 将每一项字幕数据转换为标准的 VTT 字幕块格式
  const cueBlocks = cues.map((cue, index) => {
    const startTime = formatMillisecondsToTimestamp(cue.start);
    const endTime = formatMillisecondsToTimestamp(cue.end);

    const cueIndex = index + 1; // 字幕块序号从 1 开始
    const timestampLine = `${startTime} --> ${endTime}`;

    const payload = [
      sanitizeVttPayload(cue.text),
      sanitizeVttPayload(cue.translation),
    ]
      .filter(Boolean)
      .join("\n");

    // 每一块按: 序号 \n 时间轴 \n 原文 \n 译文 结构拼接（省略空行防止截断 VTT cue 块）
    return payload
      ? `${cueIndex}\n${timestampLine}\n${payload}`
      : `${cueIndex}\n${timestampLine}`;
  });

  // 使用双换行符拼接文件头和各个字幕块
  return [header, ...cueBlocks].join("\n\n");
}
