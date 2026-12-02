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
