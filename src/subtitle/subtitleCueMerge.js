/**
 * 字幕条目时间轴就地合并工具。
 * 保持底层字幕数组引用不变，以便 BilingualSubtitleManager 的在途翻译追踪与渲染状态持续一致。
 */

/**
 * 按时间轴合并断句流水线产出的字幕条目（供 YouTube 与 X 提供者复用）。
 * 同 key 命中时就地更新原对象引用以保护在途翻译状态与已完成译文；
 * 整块提交或规则降级时清除同 chunk 区间内不再匹配的旧流式句并通知调用方中止其在途翻译。
 *
 * @param {Array<object>} targetSubtitles 目标字幕数组（就地修改）。
 * @param {Array<object>} incomingSubtitles 新返回的字幕条目。
 * @param {object} [options={}] 分块提交元信息与回调。
 * @param {number} [options.chunkIndex] 当前分块索引。
 * @param {{start: number, end: number}|null} [options.chunkRange=null] 当前分块时间区间。
 * @param {boolean} [options.isFinalChunk=false] 是否为整块最终提交或降级结果。
 * @param {boolean} [options.replaceAll=false] 是否全量替换已有字幕。
 * @param {Function} [options.onCancelSubtitles] 需要中止在途翻译时的回调。
 * @returns {Array<object>} 本次新增或更新后的字幕条目引用。
 */
export function upsertProcessedSubtitles(
  targetSubtitles,
  incomingSubtitles,
  {
    chunkIndex,
    chunkRange = null,
    isFinalChunk = false,
    replaceAll = false,
    onCancelSubtitles,
  } = {}
) {
  if (!Array.isArray(targetSubtitles)) return [];

  const incomingList = Array.isArray(incomingSubtitles)
    ? incomingSubtitles
    : [];
  const incomingKeys = new Set(
    incomingList.map((subtitle) => `${subtitle.start}:${subtitle.end}`)
  );

  if (isFinalChunk || replaceAll) {
    const belongsToChunk = (sub) => {
      if (replaceAll) return true;
      if (Number.isInteger(chunkIndex) && Number.isInteger(sub._chunkIndex)) {
        return sub._chunkIndex === chunkIndex;
      }
      if (
        chunkRange &&
        Number.isFinite(chunkRange.start) &&
        Number.isFinite(chunkRange.end)
      ) {
        return sub.start >= chunkRange.start && sub.end <= chunkRange.end;
      }
      return false;
    };

    const removedSubtitles = [];
    for (let i = targetSubtitles.length - 1; i >= 0; i -= 1) {
      const current = targetSubtitles[i];
      const key = `${current.start}:${current.end}`;
      if (belongsToChunk(current) && !incomingKeys.has(key)) {
        removedSubtitles.push(current);
        targetSubtitles.splice(i, 1);
      }
    }
    if (removedSubtitles.length > 0) {
      onCancelSubtitles?.(removedSubtitles);
    }
  }

  if (!incomingList.length) {
    return [];
  }

  const existed = new Map(
    targetSubtitles.map((sub, index) => [`${sub.start}:${sub.end}`, index])
  );
  const changed = [];

  for (const subtitle of incomingList) {
    const key = `${subtitle.start}:${subtitle.end}`;
    const index = existed.get(key);
    if (index !== undefined) {
      // 就地更新既有对象引用，避免破坏 BilingualSubtitleManager 的在途 Map 追踪与 isTranslating 状态。
      const target = targetSubtitles[index];
      const textChanged = target.text !== subtitle.text;

      if (Number.isInteger(chunkIndex)) {
        target._chunkIndex = chunkIndex;
      } else if (Number.isInteger(subtitle._chunkIndex)) {
        target._chunkIndex = subtitle._chunkIndex;
      }
      if (chunkRange) {
        target._chunkRange = chunkRange;
      } else if (subtitle._chunkRange) {
        target._chunkRange = subtitle._chunkRange;
      }
      if (Number.isInteger(subtitle._si)) target._si = subtitle._si;
      if (Number.isInteger(subtitle._ei)) target._ei = subtitle._ei;

      if (textChanged) {
        onCancelSubtitles?.([target]);
        target.text = subtitle.text;
        target.translation = subtitle.translation || "";
        target._translateFailed = false;
        target._isDraftTranslation = Boolean(subtitle._isDraftTranslation);
      } else {
        const hasCompletedTranslation =
          Boolean(target.translation) &&
          !target._translateFailed &&
          !target._isDraftTranslation;

        // 保护正在翻译中的条目和已完成非草稿译文不被 chunk 草稿/空译文覆盖。
        if (!target.isTranslating && !hasCompletedTranslation) {
          if (subtitle.translation) {
            target.translation = subtitle.translation;
            target._translateFailed = false;
            target._isDraftTranslation = Boolean(subtitle._isDraftTranslation);
          } else if (subtitle._isDraftTranslation !== undefined) {
            target._isDraftTranslation = Boolean(subtitle._isDraftTranslation);
          }
        }
      }

      changed.push(target);
    } else {
      const entry = {
        ...subtitle,
        ...(Number.isInteger(chunkIndex) ? { _chunkIndex: chunkIndex } : {}),
        ...(chunkRange ? { _chunkRange: chunkRange } : {}),
      };
      existed.set(key, targetSubtitles.length);
      targetSubtitles.push(entry);
      changed.push(entry);
    }
  }

  targetSubtitles.sort((a, b) => a.start - b.start || a.end - b.end);
  return changed;
}

/**
 * 将已标准化的无重叠 cue 列表就地同步进目标字幕数组。
 * 优先复用相同 start/end/text 或相同 start/text 的既有对象以保留已完成译文与在途状态。
 *
 * @param {Array<object>} targetSubtitles 目标字幕数组（就地修改）。
 * @param {Array<{start: number, end: number, text: string}>} normalizedCues 已标准化的单调无重叠 cue 列表。
 * @param {object} [options={}]
 * @param {Function} [options.onCancelSubtitles] 被移除字幕条目的中止回调。
 * @returns {Array<object>} 更新后的目标字幕数组。
 */
export function mergeTimelineCuesInPlace(
  targetSubtitles,
  normalizedCues,
  { onCancelSubtitles } = {}
) {
  if (!Array.isArray(targetSubtitles)) return [];

  const exactMap = new Map();
  const byStartTextMap = new Map();
  for (const sub of targetSubtitles) {
    const exactKey = `${sub.start}:${sub.end}:${sub.text}`;
    if (!exactMap.has(exactKey)) exactMap.set(exactKey, sub);
    const startTextKey = `${sub.start}:${sub.text}`;
    if (!byStartTextMap.has(startTextKey)) {
      byStartTextMap.set(startTextKey, sub);
    }
  }

  const reusedSet = new Set();
  const nextSubtitles = [];
  for (const cue of normalizedCues || []) {
    const exactKey = `${cue.start}:${cue.end}:${cue.text}`;
    const startTextKey = `${cue.start}:${cue.text}`;
    let reusable = exactMap.get(exactKey);
    if (reusable && reusedSet.has(reusable)) reusable = null;
    if (!reusable) {
      const candidate = byStartTextMap.get(startTextKey);
      if (candidate && !reusedSet.has(candidate)) {
        reusable = candidate;
        reusable.end = cue.end;
      }
    }

    if (reusable) {
      reusedSet.add(reusable);
      nextSubtitles.push(reusable);
    } else {
      nextSubtitles.push({
        start: cue.start,
        end: cue.end,
        text: cue.text,
        translation: "",
      });
    }
  }

  const droppedSubtitles = targetSubtitles.filter((sub) => !reusedSet.has(sub));
  if (droppedSubtitles.length > 0) {
    onCancelSubtitles?.(droppedSubtitles);
  }

  targetSubtitles.splice(0, targetSubtitles.length, ...nextSubtitles);
  return targetSubtitles;
}
