import { logger } from "../libs/log.js";
import { fetchData } from "../libs/fetch.js";
import { normalizeSubtitleCues, parseVtt } from "./vtt.js";
import { isNonSpeechSegment } from "./subtitleTextClassification.js";
import { isSameLang } from "./youtubeCaptionTracks.js";
import { getFromLang } from "./youtubeSubtitleProcessing.js";

/**
 * X.com (Twitter) 字幕轨道识别、HLS/VTT 解析、受限并发抓取与有界缓存注册表。
 * 只负责字幕源采集与标准化，不操作播放器 DOM，也不发起翻译请求。
 */

const TWIMG_HOST_RE = /(?:^|\.)twimg\.com$/i;
const SUBTITLE_RESOURCE_PATH_RE = /\.(?:m3u8|vtt|srt)$/i;
const VTT_PATH_RE = /\.(?:vtt|srt)$/i;
const NON_VIDEO_IMG_PATH_RE = /\/(?:profile_images|profile_banners|emoji)\//i;
const MEDIA_ID_PRIMARY_RE =
  /(?:ext_tw_video|amplify_video|tweet_video|media_subtitles)(?:_thumb)?\/(\d{10,})/i;
const MEDIA_ID_FALLBACK_RE = /(?:^|\/)(\d{15,})(?:\/|$)/;
const HLS_ATTR_RE = /([A-Z0-9-]+)=("([^"]*)"|([^,]*))/g;
const URL_LANG_RE = /\/subtitles\/([a-z]{2,3}(?:-[a-z0-9]{2,4})?)(?:\/|\.|$)/i;

const MAX_MEDIA_ENTRIES = 50;
const MAX_SUB_URL_MAP_ENTRIES = 600;
const MAX_SEEN_URLS = 1000;
const MAX_UNASSIGNED_VTTS = 15;
const MAX_UNASSIGNED_MASTERS = 8;
const MAX_VTT_SEGMENTS = 300;
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;
const DEFAULT_FETCH_CONCURRENCY = 4;
const MAX_BOOTSTRAP_URLS = 30;
const CUE_FINGERPRINT_TIME_TOLERANCE_MS = 2000;

/**
 * 有界 FIFO 写入单个 mediaId 的 VTT 文本缓存，防止长视频或重复分片无限增长。
 *
 * @param {Map<string, string>|undefined} vttPayloads 目标缓存 Map。
 * @param {string} url VTT 分片 URL。
 * @param {string} text VTT 文本内容。
 */
function cacheVttPayload(vttPayloads, url, text) {
  if (!vttPayloads || !url || !text) return;
  if (vttPayloads.has(url)) {
    vttPayloads.delete(url);
  }
  vttPayloads.set(url, text);
  while (vttPayloads.size > MAX_VTT_SEGMENTS) {
    const oldestKey = vttPayloads.keys().next().value;
    if (oldestKey === undefined) break;
    vttPayloads.delete(oldestKey);
  }
}

/**
 * 解析并校验 URL 是否为受信任的 HTTPS twimg.com 地址。
 *
 * @param {string} rawUrl 候选 URL（支持相对路径）。
 * @param {string} [baseUrl] 用于解析相对路径的基准 URL。
 * @returns {string|null} 规范化后的 HTTPS URL；不合法返回 null。
 */
function resolveTwimgUrl(rawUrl, baseUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (!TWIMG_HOST_RE.test(parsed.hostname)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * 校验 URL 是否为合法的 HTTPS twimg.com 地址。
 *
 * @param {string} rawUrl 候选 URL。
 * @param {string} [baseUrl] 可选基准 URL。
 * @returns {boolean}
 */
export function isValidTwimgUrl(rawUrl, baseUrl) {
  return resolveTwimgUrl(rawUrl, baseUrl) !== null;
}

/**
 * 从 URL 字符串中提取 X 视频/媒体的数字 mediaId。
 *
 * @param {string} rawUrl 媒体、缩略图或字幕 URL。
 * @param {object} [options={}]
 * @param {boolean} [options.allowFallback=true] 是否允许兜底匹配任意 15 位以上路径数字段。
 * @returns {string|null} 提取到的数字 ID；未匹配返回 null。
 */
function extractMediaIdFromUrl(rawUrl, { allowFallback = true } = {}) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;

  let target = rawUrl.trim();
  try {
    const parsed = new URL(target);
    if (parsed.protocol === "blob:" || parsed.protocol === "data:") {
      return null;
    }
    target = parsed.pathname;
  } catch {
    // 相对路径或非完整 URL 直接按原始串匹配
  }

  const primary = target.match(MEDIA_ID_PRIMARY_RE);
  if (primary?.[1]) return primary[1];

  if (allowFallback) {
    const fallback = target.match(MEDIA_ID_FALLBACK_RE);
    if (fallback?.[1]) return fallback[1];
  }

  return null;
}

/**
 * 按优先级从 `<video>` 元素及其播放器容器周边 DOM 提取 mediaId。
 * 优先在全部候选 URL 上执行精确路径正则匹配（排除头像/横幅/表情图），
 * 仅对 video.poster / currentSrc / src / `<track src>` 启用数字段兜底正则。
 *
 * @param {HTMLVideoElement|null} videoEl 目标视频元素。
 * @returns {string|null}
 */
export function extractMediaIdFromVideo(videoEl) {
  if (!videoEl) return null;

  const directCandidates = [];
  if (videoEl.poster) directCandidates.push(videoEl.poster);
  if (videoEl.currentSrc && !videoEl.currentSrc.startsWith("blob:")) {
    directCandidates.push(videoEl.currentSrc);
  }
  if (videoEl.src && !videoEl.src.startsWith("blob:")) {
    directCandidates.push(videoEl.src);
  }

  const tracks = videoEl.querySelectorAll?.("track[src]");
  if (tracks) {
    for (const track of tracks) {
      const trackSrc = track.src || track.getAttribute("src");
      if (trackSrc) directCandidates.push(trackSrc);
    }
  }

  const imgCandidates = [];
  const container =
    videoEl.closest?.('[data-testid="videoComponent"]') ||
    videoEl.closest?.('[data-testid="videoPlayer"]');
  if (container) {
    const imgs = container.querySelectorAll("img");
    for (const img of imgs) {
      for (const imgUrl of [img.currentSrc, img.src]) {
        if (!imgUrl || NON_VIDEO_IMG_PATH_RE.test(imgUrl)) continue;
        imgCandidates.push(imgUrl);
      }
    }
  }

  // 第一轮：优先使用带媒体路径前缀的精确正则扫描全部候选
  for (const url of directCandidates) {
    const id = extractMediaIdFromUrl(url, { allowFallback: false });
    if (id) return id;
  }
  for (const url of imgCandidates) {
    const id = extractMediaIdFromUrl(url, { allowFallback: false });
    if (id) return id;
  }

  // 第二轮：仅对视频自身及显式 <track src> 应用兜底数字段匹配，绝不误用旁路图片 ID
  for (const url of directCandidates) {
    const id = extractMediaIdFromUrl(url, { allowFallback: true });
    if (id) return id;
  }

  return null;
}

/**
 * 保守地从字幕 URL 中提取语言编码（仅识别明确参数或 /subtitles/<lang>/ 路径）。
 *
 * @param {string} rawUrl 字幕资源 URL。
 * @returns {string} 语言编码，未识别时返回空字符串。
 */
function extractLangFromUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl) return "";
  try {
    const parsed = new URL(rawUrl);
    const paramLang = parsed.searchParams.get("lang");
    if (paramLang) return paramLang.trim();
    const pathMatch = parsed.pathname.match(URL_LANG_RE);
    if (pathMatch?.[1]) return pathMatch[1];
  } catch {
    // 忽略非法 URL
  }
  return "";
}

/**
 * 引号感知解析 HLS 标签属性列表（如 `#EXT-X-MEDIA:...` 的冒号后部分）。
 *
 * @param {string} attrString 属性字符串。
 * @returns {Record<string, string>} 大写属性名到去引号值的映射。
 */
function parseHlsAttributes(attrString) {
  const attrs = {};
  if (typeof attrString !== "string" || !attrString) return attrs;

  HLS_ATTR_RE.lastIndex = 0;
  let match;
  while ((match = HLS_ATTR_RE.exec(attrString)) !== null) {
    const key = match[1];
    const value = match[3] !== undefined ? match[3] : (match[4] || "").trim();
    attrs[key] = value;
  }
  return attrs;
}

/**
 * 判断 m3u8 文本是否为主播放列表（Master Playlist）。
 *
 * @param {string} m3u8Text 播放列表文本。
 * @returns {boolean}
 */
function isMasterPlaylist(m3u8Text) {
  if (typeof m3u8Text !== "string") return false;
  return (
    m3u8Text.includes("#EXT-X-STREAM-INF") || m3u8Text.includes("#EXT-X-MEDIA")
  );
}

/**
 * 预过滤 m3u8 文本是否与字幕轨道相关，排除纯视频/音频分片列表。
 *
 * @param {string} m3u8Text 播放列表文本。
 * @returns {boolean}
 */
function isSubtitleRelatedM3u8(m3u8Text) {
  if (typeof m3u8Text !== "string" || !m3u8Text) return false;
  return (
    m3u8Text.includes("TYPE=SUBTITLES") ||
    m3u8Text.includes("TYPE=CLOSED-CAPTIONS") ||
    /\.(?:vtt|srt)(?:$|[?#\s])/i.test(m3u8Text)
  );
}

/**
 * 预过滤 VTT/SRT 文本是否包含合法字幕标记。
 *
 * @param {string} vttText 字幕文本。
 * @returns {boolean}
 */
function isValidVttPayload(vttText) {
  if (typeof vttText !== "string" || !vttText) return false;
  return vttText.includes("WEBVTT") || vttText.includes("-->");
}

/**
 * 解析 HLS Master Playlist 中的字幕轨道与内嵌 Closed Captions 标记。
 *
 * @param {string} m3u8Text Master Playlist 文本。
 * @param {string} baseUrl 该播放列表的完整 URL。
 * @returns {{ subtitleTracks: Array<{uri: string, language: string, name: string, isDefault: boolean, autoSelect: boolean}>, hasClosedCaptions: boolean }}
 */
function parseMasterPlaylist(m3u8Text, baseUrl) {
  const subtitleTracks = [];
  const seenUris = new Set();
  let hasClosedCaptions = false;

  if (typeof m3u8Text !== "string" || !m3u8Text) {
    return { subtitleTracks, hasClosedCaptions };
  }

  const lines = m3u8Text.replace(/\r\n?/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("#EXT-X-MEDIA:")) continue;

    const attrs = parseHlsAttributes(line.slice("#EXT-X-MEDIA:".length));
    const mediaType = (attrs.TYPE || "").toUpperCase();

    if (mediaType === "CLOSED-CAPTIONS") {
      hasClosedCaptions = true;
      continue;
    }

    if (mediaType !== "SUBTITLES" || !attrs.URI) continue;

    const resolvedUri = resolveTwimgUrl(attrs.URI, baseUrl);
    if (!resolvedUri || seenUris.has(resolvedUri)) continue;
    seenUris.add(resolvedUri);

    subtitleTracks.push({
      uri: resolvedUri,
      language: (
        attrs.LANGUAGE ||
        extractLangFromUrl(resolvedUri) ||
        ""
      ).trim(),
      name: (attrs.NAME || "").trim(),
      isDefault: (attrs.DEFAULT || "").toUpperCase() === "YES",
      autoSelect: (attrs.AUTOSELECT || "").toUpperCase() === "YES",
    });
  }

  return { subtitleTracks, hasClosedCaptions };
}

/**
 * 解析 HLS 字幕 Media Playlist，返回按播放顺序去重的 `.vtt` 分片 HTTPS URL 列表（上限 300）。
 *
 * @param {string} m3u8Text 字幕 Media Playlist 文本。
 * @param {string} baseUrl 该播放列表的完整 URL。
 * @param {number} [maxSegments=300] 最大分片数上限。
 * @returns {Array<string>}
 */
function parseSubtitlePlaylist(
  m3u8Text,
  baseUrl,
  maxSegments = MAX_VTT_SEGMENTS
) {
  if (typeof m3u8Text !== "string" || !m3u8Text) return [];

  const cap = Math.max(
    1,
    Math.min(MAX_VTT_SEGMENTS, Number(maxSegments) || 300)
  );
  const segmentUrls = [];
  const seen = new Set();
  const lines = m3u8Text.replace(/\r\n?/g, "\n").split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const resolved = resolveTwimgUrl(line, baseUrl);
    if (!resolved || seen.has(resolved)) continue;

    try {
      const parsed = new URL(resolved);
      if (!VTT_PATH_RE.test(parsed.pathname)) continue;
    } catch {
      continue;
    }

    seen.add(resolved);
    segmentUrls.push(resolved);
    if (segmentUrls.length >= cap) break;
  }

  return segmentUrls;
}

/**
 * 从候选字幕轨列表中选择默认优先轨道。
 * 当多轨并存且默认轨道语言与目标语言相同时，优先选择另一条不同语言的轨道，避免无谓跳过。
 *
 * @param {Array<object>} tracks Master Playlist 解析出的字幕轨列表。
 * @param {object} [options={}]
 * @param {string} [options.toLang=""] 目标翻译语言编码。
 * @param {boolean} [options.translateVariants=true] 是否区分同语言变体。
 * @returns {object|null}
 */
export function selectPreferredSubtitleTrack(
  tracks,
  { toLang = "", translateVariants = true } = {}
) {
  if (!Array.isArray(tracks) || tracks.length === 0) return null;
  const preferred =
    tracks.find((track) => track.isDefault) ||
    tracks.find((track) => track.autoSelect) ||
    tracks[0];

  if (tracks.length > 1 && toLang) {
    const isTrackSameAsTarget = (track) => {
      const rawLang = track?.language || "";
      if (!rawLang) return false;
      const fromLang = getFromLang(rawLang);
      return (
        fromLang !== "auto" && isSameLang(fromLang, toLang, translateVariants)
      );
    };

    if (isTrackSameAsTarget(preferred)) {
      const alternative =
        tracks.find(
          (track) =>
            track !== preferred &&
            track.autoSelect &&
            Boolean(track.language) &&
            !isTrackSameAsTarget(track)
        ) ||
        tracks.find(
          (track) =>
            track !== preferred &&
            Boolean(track.language) &&
            !isTrackSameAsTarget(track)
        ) ||
        tracks.find(
          (track) =>
            track !== preferred &&
            track.autoSelect &&
            !isTrackSameAsTarget(track)
        ) ||
        tracks.find(
          (track) => track !== preferred && !isTrackSameAsTarget(track)
        );
      if (alternative) {
        return alternative;
      }
    }
  }

  return preferred;
}

/**
 * 将标准化 VTT cue 数组转换为兼容既有断句/AI 流水线的 `events` 与 `flatEvents`。
 * 自动过滤纯非语音片段（如 `[Music]`），保证与 YouTube 流水线语义一致。
 *
 * @param {Array<{start: number, end: number, text: string}>} cues 毫秒时间轴字幕数组。
 * @returns {{ events: Array<object>, flatEvents: Array<{start: number, end: number, text: string}> }}
 */
export function cuesToSubtitleEvents(cues) {
  const normalized = normalizeSubtitleCues(cues, { cleanText: false });
  const events = [];
  const flatEvents = [];

  for (const cue of normalized) {
    if (!cue.text || isNonSpeechSegment(cue.text)) continue;
    const duration = cue.end - cue.start;
    if (!Number.isFinite(duration) || duration <= 0) continue;

    flatEvents.push({
      text: cue.text,
      start: cue.start,
      end: cue.end,
    });
    events.push({
      tStartMs: cue.start,
      dDurationMs: duration,
      segs: [{ utf8: cue.text, tOffsetMs: 0 }],
    });
  }

  return { events, flatEvents };
}

/**
 * 对字幕文本做去标点小写归一化，用于跨源 cue 指纹匹配。
 *
 * @param {string} text 原始字幕文本。
 * @returns {string}
 */
function normalizeCueFingerprintText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * 判断两个归一化字幕样本是否存在时间与文本上的指纹匹配。
 *
 * @param {Array<{start: number, end: number, text: string}>} sampleCues 待匹配的视频 TextTrack cues。
 * @param {Array<{start: number, end: number, text: string}>} candidateCues 候选未归属 VTT cues。
 * @returns {boolean}
 */
function matchCueFingerprint(sampleCues, candidateCues) {
  if (
    !Array.isArray(sampleCues) ||
    !sampleCues.length ||
    !Array.isArray(candidateCues) ||
    !candidateCues.length
  ) {
    return false;
  }

  const normalizedSamples = sampleCues
    .slice(0, 8)
    .map((cue) => ({
      start: Number(cue.start),
      norm: normalizeCueFingerprintText(cue.text),
    }))
    .filter((item) => Number.isFinite(item.start) && item.norm.length >= 4);

  if (!normalizedSamples.length) return false;

  const normalizedCandidates = candidateCues
    .map((cue) => ({
      start: Number(cue.start),
      norm: normalizeCueFingerprintText(cue.text),
    }))
    .filter((item) => Number.isFinite(item.start) && item.norm.length >= 4);

  if (!normalizedCandidates.length) return false;

  let matchedCount = 0;
  for (const sample of normalizedSamples) {
    const matched = normalizedCandidates.some((candidate) => {
      if (
        Math.abs(candidate.start - sample.start) >
        CUE_FINGERPRINT_TIME_TOLERANCE_MS
      ) {
        return false;
      }
      if (candidate.norm === sample.norm) return true;
      const minLen = Math.min(candidate.norm.length, sample.norm.length);
      return (
        minLen >= 8 &&
        (candidate.norm.includes(sample.norm) ||
          sample.norm.includes(candidate.norm))
      );
    });

    if (matched) {
      matchedCount += 1;
      if (sample.norm.length >= 10 || matchedCount >= 2) {
        return true;
      }
    }
  }

  return normalizedSamples.length === 1 && matchedCount === 1;
}

/**
 * 通过扩展后台请求通道安全抓取 twimg.com 纯文本资源，支持 AbortSignal 与大小保护。
 *
 * @param {string} url 目标 HTTPS twimg.com URL。
 * @param {AbortSignal} [signal] 取消信号。
 * @returns {Promise<string>}
 */
async function fetchTwimgText(url, signal) {
  const safeUrl = resolveTwimgUrl(url);
  if (!safeUrl) return "";
  if (signal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }

  const text = await fetchData(
    safeUrl,
    { method: "GET" },
    { expect: "text", signal }
  );

  if (typeof text !== "string" || text.length > MAX_PAYLOAD_BYTES) {
    return "";
  }
  return text;
}

/**
 * 以受限并发（默认 4）抓取有序 VTT 分片，优先复用已拦截缓存并保持原始顺序。
 *
 * @param {Array<string>} segmentUrls 有序 `.vtt` URL 列表。
 * @param {object} [options={}]
 * @param {Map<string, string>} [options.cachedPayloads] 已拦截的 URL -> VTT 文本缓存。
 * @param {number} [options.concurrency=4] 最大并发请求数。
 * @param {AbortSignal} [options.signal] 取消信号。
 * @returns {Promise<Array<string>>} 与输入顺序一一对应的 VTT 文本数组。
 */
async function fetchVttSegments(
  segmentUrls,
  { cachedPayloads, concurrency = DEFAULT_FETCH_CONCURRENCY, signal } = {}
) {
  if (!Array.isArray(segmentUrls) || segmentUrls.length === 0) return [];

  const cappedUrls = segmentUrls.slice(0, MAX_VTT_SEGMENTS);
  const results = new Array(cappedUrls.length).fill("");
  const limit = Math.max(
    1,
    Math.min(DEFAULT_FETCH_CONCURRENCY, Number(concurrency) || 4)
  );
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < cappedUrls.length) {
      if (signal?.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      const currentIndex = nextIndex;
      nextIndex += 1;
      const url = cappedUrls[currentIndex];

      const cached = cachedPayloads?.get(url);
      if (typeof cached === "string" && cached) {
        results[currentIndex] = cached;
        continue;
      }

      try {
        const text = await fetchTwimgText(url, signal);
        if (text && isValidVttPayload(text)) {
          results[currentIndex] = text;
          cacheVttPayload(cachedPayloads, url, text);
        }
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted) {
          throw err;
        }
        logger.debug("X Provider: fetch VTT segment failed:", url, err);
      }
    }
  };

  const workerCount = Math.min(limit, cappedUrls.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (signal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }

  return results;
}

/**
 * 增量加载指定直链 `.vtt` URL 列表并解析为标准化 cues，优先复用已缓存载荷。
 *
 * @param {Array<string>} vttUrls 新增的直链 `.vtt` URL 列表。
 * @param {object} [options={}]
 * @param {object|null} [options.entry] `SubtitleSourceRegistry` 媒体记录。
 * @param {AbortSignal} [options.signal] 取消信号。
 * @returns {Promise<Array<{start: number, end: number, text: string}>>}
 */
export async function loadDirectVttCues(vttUrls, { entry, signal } = {}) {
  if (!Array.isArray(vttUrls) || vttUrls.length === 0) return [];
  const segmentTexts = await fetchVttSegments(vttUrls, {
    cachedPayloads: entry?.vttPayloads,
    concurrency: DEFAULT_FETCH_CONCURRENCY,
    signal,
  });
  const combinedCues = [];
  for (const segText of segmentTexts) {
    if (!segText) continue;
    const parsed = parseVtt(segText);
    if (parsed.length) {
      combinedCues.push(...parsed);
    }
  }
  return normalizeSubtitleCues(combinedCues, { cleanText: false });
}

/**
 * 加载某条 HLS/VTT 字幕轨的完整时间轴 cues。
 * 支持单个直链 `.vtt`、单个字幕 `.m3u8` 播放列表，以及按 mediaId 收集的直链 `.vtt` 列表。
 *
 * @param {object} options
 * @param {object|null} [options.track] 选中的 Master/Media 字幕轨 `{ uri, language, name }`。
 * @param {object|null} [options.entry] `SubtitleSourceRegistry` 中对应的 mediaId 记录。
 * @param {AbortSignal} [options.signal] 取消信号。
 * @returns {Promise<{ cues: Array<{start: number, end: number, text: string}>, language: string, trackKey: string }>}
 */
export async function loadHlsSubtitleTrack({ track, entry, signal } = {}) {
  const cachedPayloads = entry?.vttPayloads;

  if (track?.uri) {
    const trackUrl = resolveTwimgUrl(track.uri);
    if (!trackUrl) {
      return { cues: [], language: track.language || "", trackKey: "" };
    }

    let isDirectVtt = false;
    try {
      isDirectVtt = VTT_PATH_RE.test(new URL(trackUrl).pathname);
    } catch {
      isDirectVtt = false;
    }

    if (isDirectVtt) {
      let vttText = cachedPayloads?.get(trackUrl) || "";
      if (!vttText) {
        vttText = await fetchTwimgText(trackUrl, signal);
        if (vttText && isValidVttPayload(vttText)) {
          cacheVttPayload(cachedPayloads, trackUrl, vttText);
        }
      }
      const cues = parseVtt(vttText);
      return {
        cues,
        language: track.language || extractLangFromUrl(trackUrl),
        trackKey: trackUrl,
      };
    }

    // 字幕 Media Playlist (.m3u8)
    let playlistRecord = entry?.mediaPlaylists?.get(trackUrl);
    if (!playlistRecord?.segmentUrls?.length) {
      const playlistText = await fetchTwimgText(trackUrl, signal);
      const segmentUrls = parseSubtitlePlaylist(
        playlistText,
        trackUrl,
        MAX_VTT_SEGMENTS
      );
      if (segmentUrls.length) {
        playlistRecord = { text: playlistText, segmentUrls };
        entry?.mediaPlaylists?.set(trackUrl, playlistRecord);
      }
    }

    const segmentUrls = playlistRecord?.segmentUrls || [];
    if (!segmentUrls.length) {
      return {
        cues: [],
        language: track.language || extractLangFromUrl(trackUrl),
        trackKey: trackUrl,
      };
    }

    const segmentTexts = await fetchVttSegments(segmentUrls, {
      cachedPayloads,
      concurrency: DEFAULT_FETCH_CONCURRENCY,
      signal,
    });

    const combinedCues = [];
    for (const segText of segmentTexts) {
      if (!segText) continue;
      const parsed = parseVtt(segText);
      if (parsed.length) {
        combinedCues.push(...parsed);
      }
    }

    return {
      cues: normalizeSubtitleCues(combinedCues, { cleanText: false }),
      language: track.language || extractLangFromUrl(trackUrl),
      trackKey: trackUrl,
    };
  }

  // 兜底：仅有同 mediaId 的直链 VTT 文件，无 Master/Media m3u8
  if (entry?.directVttUrls?.length) {
    const segmentTexts = await fetchVttSegments(entry.directVttUrls, {
      cachedPayloads,
      concurrency: DEFAULT_FETCH_CONCURRENCY,
      signal,
    });
    const combinedCues = [];
    for (const segText of segmentTexts) {
      if (!segText) continue;
      const parsed = parseVtt(segText);
      if (parsed.length) {
        combinedCues.push(...parsed);
      }
    }
    const firstUrl = entry.directVttUrls[0];
    return {
      cues: normalizeSubtitleCues(combinedCues, { cleanText: false }),
      language: extractLangFromUrl(firstUrl),
      trackKey: `direct:${entry.mediaId}:${entry.directVttUrls.length}`,
    };
  }

  return { cues: [], language: "", trackKey: "" };
}

/**
 * 有界 LRU 字幕源注册表。
 * 维护 mediaId -> 字幕清单/分片缓存（最多 50 个 mediaId）、子资源 URL -> mediaId 反查表，
 * 以及最多 15 条未归属 VTT 的环形缓冲区（供 TextTrack cue 指纹关联升级）。
 */
export class SubtitleSourceRegistry {
  #entries = new Map();
  #subUrlToMediaId = new Map();
  #unassignedVtts = [];
  #unassignedMasters = [];
  #seenUrls = new Set();

  #touchEntry(mediaId) {
    const existing = this.#entries.get(mediaId);
    if (existing) {
      this.#entries.delete(mediaId);
      existing.routeHref = document?.location?.href || existing.routeHref || "";
      existing.updatedAt = Date.now();
      this.#entries.set(mediaId, existing);
      return existing;
    }

    const entry = {
      mediaId,
      masterUrl: null,
      subtitleTracks: [],
      hasClosedCaptions: false,
      mediaPlaylists: new Map(),
      vttPayloads: new Map(),
      directVttUrls: [],
      routeHref: document?.location?.href || "",
      updatedAt: Date.now(),
    };
    this.#entries.set(mediaId, entry);
    this.#evictIfNeeded();
    return entry;
  }

  #evictIfNeeded() {
    while (this.#entries.size > MAX_MEDIA_ENTRIES) {
      const oldestKey = this.#entries.keys().next().value;
      if (oldestKey === undefined) break;
      const evictedEntry = this.#entries.get(oldestKey);
      this.#entries.delete(oldestKey);

      if (evictedEntry) {
        if (evictedEntry.masterUrl) {
          this.#seenUrls.delete(evictedEntry.masterUrl);
        }
        for (const track of evictedEntry.subtitleTracks) {
          if (track?.uri) this.#seenUrls.delete(track.uri);
        }
        for (const playlistUrl of evictedEntry.mediaPlaylists.keys()) {
          this.#seenUrls.delete(playlistUrl);
        }
        for (const vttUrl of evictedEntry.vttPayloads.keys()) {
          this.#seenUrls.delete(vttUrl);
        }
        for (const directUrl of evictedEntry.directVttUrls) {
          this.#seenUrls.delete(directUrl);
        }
      }

      for (const [subUrl, ownerMediaId] of this.#subUrlToMediaId.entries()) {
        if (ownerMediaId === oldestKey) {
          this.#subUrlToMediaId.delete(subUrl);
          this.#seenUrls.delete(subUrl);
        }
      }
    }
  }

  #recordSubUrl(subUrl, mediaId) {
    if (!subUrl || !mediaId) return;
    if (this.#subUrlToMediaId.has(subUrl)) {
      this.#subUrlToMediaId.delete(subUrl);
    }
    this.#subUrlToMediaId.set(subUrl, mediaId);
    while (this.#subUrlToMediaId.size > MAX_SUB_URL_MAP_ENTRIES) {
      const oldestUrl = this.#subUrlToMediaId.keys().next().value;
      if (oldestUrl === undefined) break;
      this.#subUrlToMediaId.delete(oldestUrl);
    }
  }

  #mergeSubtitleTrack(entry, track) {
    const existing = entry.subtitleTracks.find(
      (item) => item.uri === track.uri
    );
    if (existing) {
      if (!existing.language && track.language) {
        existing.language = track.language;
      }
      if (!existing.name && track.name) {
        existing.name = track.name;
      }
      existing.isDefault = existing.isDefault || track.isDefault;
      existing.autoSelect = existing.autoSelect || track.autoSelect;
    } else {
      entry.subtitleTracks.push(track);
    }
  }

  /**
   * 将已检查过的 URL 记入有界 LRU 去重集（含非字幕 m3u8、无效 VTT 与失败请求），
   * 避免冷启动扫描或后续重复拉取非字幕资源。
   *
   * @param {string} rawUrl 资源 URL。
   */
  markSeenUrl(rawUrl) {
    const url = resolveTwimgUrl(rawUrl);
    if (!url) return;
    if (this.#seenUrls.has(url)) {
      this.#seenUrls.delete(url);
    }
    this.#seenUrls.add(url);
    while (this.#seenUrls.size > MAX_SEEN_URLS) {
      const oldestUrl = this.#seenUrls.keys().next().value;
      if (oldestUrl === undefined) break;
      this.#seenUrls.delete(oldestUrl);
    }
  }

  /**
   * 检查某 URL 是否已被摄取或检查过，用于冷启动 Performance 扫描去重。
   *
   * @param {string} rawUrl 资源 URL。
   * @returns {boolean}
   */
  hasSeenUrl(rawUrl) {
    const url = resolveTwimgUrl(rawUrl);
    return Boolean(url && this.#seenUrls.has(url));
  }

  /**
   * 摄取拦截或冷启动拉取到的 `.m3u8` 播放列表。
   *
   * @param {string} rawUrl 播放列表 URL。
   * @param {string} text 播放列表纯文本。
   * @returns {{ mediaId: string|null, hasSubtitles: boolean, hasClosedCaptions: boolean }}
   */
  ingestM3u8(rawUrl, text) {
    const url = resolveTwimgUrl(rawUrl);
    if (!url) {
      return { mediaId: null, hasSubtitles: false, hasClosedCaptions: false };
    }
    this.markSeenUrl(url);
    if (typeof text !== "string" || !text) {
      return { mediaId: null, hasSubtitles: false, hasClosedCaptions: false };
    }

    const resolvedMediaId =
      extractMediaIdFromUrl(url) || this.#subUrlToMediaId.get(url) || null;

    if (isMasterPlaylist(text)) {
      const { subtitleTracks, hasClosedCaptions } = parseMasterPlaylist(
        text,
        url
      );
      if (!subtitleTracks.length && !hasClosedCaptions) {
        return {
          mediaId: resolvedMediaId,
          hasSubtitles: false,
          hasClosedCaptions: false,
        };
      }

      if (resolvedMediaId) {
        const entry = this.#touchEntry(resolvedMediaId);
        entry.masterUrl = url;
        entry.hasClosedCaptions = entry.hasClosedCaptions || hasClosedCaptions;
        for (const track of subtitleTracks) {
          this.#mergeSubtitleTrack(entry, track);
          this.#recordSubUrl(track.uri, resolvedMediaId);
        }
        return {
          mediaId: resolvedMediaId,
          hasSubtitles: entry.subtitleTracks.length > 0,
          hasClosedCaptions: entry.hasClosedCaptions,
        };
      }

      // 极端情况：Master URL 无 mediaId，暂存小容量环形队列供单视频详情/弹窗兜底
      const idx = this.#unassignedMasters.findIndex((item) => item.url === url);
      if (idx !== -1) this.#unassignedMasters.splice(idx, 1);
      this.#unassignedMasters.push({
        url,
        subtitleTracks,
        hasClosedCaptions,
        routeHref: document?.location?.href || "",
        updatedAt: Date.now(),
      });
      if (this.#unassignedMasters.length > MAX_UNASSIGNED_MASTERS) {
        this.#unassignedMasters.shift();
      }
      return {
        mediaId: null,
        hasSubtitles: subtitleTracks.length > 0,
        hasClosedCaptions,
      };
    }

    // Subtitle Media Playlist (.m3u8)
    const segmentUrls = parseSubtitlePlaylist(text, url, MAX_VTT_SEGMENTS);
    if (!segmentUrls.length) {
      return {
        mediaId: resolvedMediaId,
        hasSubtitles: false,
        hasClosedCaptions: false,
      };
    }

    const mediaId =
      resolvedMediaId ||
      segmentUrls
        .map((segUrl) => extractMediaIdFromUrl(segUrl))
        .find(Boolean) ||
      null;

    if (mediaId) {
      const entry = this.#touchEntry(mediaId);
      entry.mediaPlaylists.set(url, { text, segmentUrls });
      this.#mergeSubtitleTrack(entry, {
        uri: url,
        language: extractLangFromUrl(url),
        name: "",
        isDefault: false,
        autoSelect: true,
      });
      this.#recordSubUrl(url, mediaId);
      for (const segUrl of segmentUrls) {
        this.#recordSubUrl(segUrl, mediaId);
      }
      return {
        mediaId,
        hasSubtitles: true,
        hasClosedCaptions: entry.hasClosedCaptions,
      };
    }

    return { mediaId: null, hasSubtitles: false, hasClosedCaptions: false };
  }

  /**
   * 摄取拦截或冷启动拉取到的 `.vtt`/`.srt` 字幕载荷。
   *
   * @param {string} rawUrl 字幕资源 URL。
   * @param {string} text VTT 文本内容。
   * @returns {{ mediaId: string|null, matched: boolean }}
   */
  ingestVtt(rawUrl, text) {
    const url = resolveTwimgUrl(rawUrl);
    if (!url) {
      return { mediaId: null, matched: false };
    }
    this.markSeenUrl(url);
    if (typeof text !== "string" || !isValidVttPayload(text)) {
      return { mediaId: null, matched: false };
    }

    const mediaId =
      extractMediaIdFromUrl(url) || this.#subUrlToMediaId.get(url) || null;

    if (mediaId) {
      const entry = this.#touchEntry(mediaId);
      cacheVttPayload(entry.vttPayloads, url, text);
      if (
        !entry.subtitleTracks.length &&
        !entry.directVttUrls.includes(url) &&
        entry.directVttUrls.length < MAX_VTT_SEGMENTS
      ) {
        entry.directVttUrls.push(url);
      }
      return { mediaId, matched: true };
    }

    // 未能反查到 mediaId 时写入有界未归属环缓冲，供 TextTrack cue 指纹关联升级
    const cues = parseVtt(text);
    if (cues.length > 0) {
      const existingIdx = this.#unassignedVtts.findIndex(
        (item) => item.url === url
      );
      if (existingIdx !== -1) {
        this.#unassignedVtts.splice(existingIdx, 1);
      }
      this.#unassignedVtts.push({
        url,
        text,
        cues,
        language: extractLangFromUrl(url),
        receivedAt: Date.now(),
      });
      while (this.#unassignedVtts.length > MAX_UNASSIGNED_VTTS) {
        this.#unassignedVtts.shift();
      }
    }

    return { mediaId: null, matched: false };
  }

  /**
   * 读取指定 mediaId 的字幕记录并刷新其 LRU 热度。
   *
   * @param {string} mediaId 媒体 ID。
   * @returns {object|null}
   */
  getEntry(mediaId) {
    if (!mediaId) return null;
    const entry = this.#entries.get(mediaId);
    if (!entry) return null;
    this.#entries.delete(mediaId);
    this.#entries.set(mediaId, entry);
    return entry;
  }

  /**
   * 判断指定 mediaId 是否已存在可加载的 VTT/HLS 字幕源。
   *
   * @param {string} mediaId 媒体 ID。
   * @returns {boolean}
   */
  hasSubtitlesForMedia(mediaId) {
    const entry = mediaId ? this.#entries.get(mediaId) : null;
    if (!entry) return false;
    return entry.subtitleTracks.length > 0 || entry.directVttUrls.length > 0;
  }

  /**
   * 判断指定 mediaId 是否在 Master Playlist 中声明了内嵌 Closed Captions。
   *
   * @param {string} mediaId 媒体 ID。
   * @returns {boolean}
   */
  hasClosedCaptionsForMedia(mediaId) {
    const entry = mediaId ? this.#entries.get(mediaId) : null;
    return Boolean(entry?.hasClosedCaptions);
  }

  /**
   * 通过 TextTrack 捕获的样本 cue 指纹反查未归属 VTT 载荷，以升级到完整时间轴。
   *
   * @param {Array<{start: number, end: number, text: string}>} sampleCues 样本 cues。
   * @returns {{ url: string, text: string, cues: Array<object>, language: string }|null}
   */
  matchUnassignedVttByCues(sampleCues) {
    for (let i = this.#unassignedVtts.length - 1; i >= 0; i -= 1) {
      const item = this.#unassignedVtts[i];
      if (matchCueFingerprint(sampleCues, item.cues)) {
        return item;
      }
    }
    return null;
  }

  /**
   * Tier 3 兜底：在明确的单视频详情页或弹窗中且 DOM 无法提取 mediaId 时，
   * 仅当当前路由下存在唯一一条带字幕的近期媒体源时才返回它，绝不张冠李戴。
   *
   * @param {string} currentHref 当前页面 URL。
   * @returns {{ mediaId: string|null, entry: object|null, master: object|null }|null}
   */
  getSingleUnambiguousSourceForRoute(currentHref) {
    if (!currentHref) return null;

    const matchingEntries = [];
    for (const entry of this.#entries.values()) {
      if (
        entry.routeHref === currentHref &&
        (entry.subtitleTracks.length > 0 || entry.directVttUrls.length > 0)
      ) {
        matchingEntries.push(entry);
      }
    }
    if (matchingEntries.length === 1) {
      return {
        mediaId: matchingEntries[0].mediaId,
        entry: matchingEntries[0],
        master: null,
      };
    }

    const matchingMasters = this.#unassignedMasters.filter(
      (item) => item.routeHref === currentHref && item.subtitleTracks.length > 0
    );
    if (matchingEntries.length === 0 && matchingMasters.length === 1) {
      return {
        mediaId: null,
        entry: null,
        master: matchingMasters[0],
      };
    }

    return null;
  }
}

/**
 * 扫描浏览器 Performance Resource Timing 条目，收集已加载的 twimg.com 字幕清单/分片 URL。
 * 用于解决直达 `/status/<id>` 时脚本在 `document_idle` 注入晚于首次 HLS 请求的冷启动竞态。
 *
 * @returns {{ m3u8Urls: Array<string>, vttUrls: Array<string> }}
 */
function collectPerformanceSubtitleUrls() {
  const m3u8Urls = [];
  const vttUrls = [];
  const seen = new Set();

  try {
    if (typeof performance?.getEntriesByType !== "function") {
      return { m3u8Urls, vttUrls };
    }
    const entries = performance.getEntriesByType("resource") || [];
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const name = entries[i]?.name;
      const safeUrl = resolveTwimgUrl(name);
      if (!safeUrl || seen.has(safeUrl)) continue;

      let pathname = "";
      try {
        pathname = new URL(safeUrl).pathname;
      } catch {
        continue;
      }
      if (!SUBTITLE_RESOURCE_PATH_RE.test(pathname)) continue;

      seen.add(safeUrl);
      if (VTT_PATH_RE.test(pathname)) {
        vttUrls.push(safeUrl);
      } else {
        m3u8Urls.push(safeUrl);
      }

      if (m3u8Urls.length + vttUrls.length >= MAX_BOOTSTRAP_URLS) {
        break;
      }
    }
  } catch (err) {
    logger.debug("X Provider: collect performance entries failed:", err);
  }

  return {
    m3u8Urls: m3u8Urls.reverse(),
    vttUrls: vttUrls.reverse(),
  };
}

/**
 * 冷启动补偿：分两阶段顺序拉取页面早期已加载的 twimg.com `.m3u8` 与 `.vtt` 资源并注入注册表。
 * 第一阶段先处理所有 `.m3u8`，以便为第二阶段的 `.vtt` 建立完整的 subUrl -> mediaId 反查映射。
 *
 * @param {SubtitleSourceRegistry} registry 字幕源注册表实例。
 * @param {object} [options={}]
 * @param {AbortSignal} [options.signal] 取消信号。
 * @param {Function} [options.onMediaDiscovered] 发现带字幕的媒体源时的回调。
 * @returns {Promise<void>}
 */
export async function bootstrapFromPerformance(
  registry,
  { signal, onMediaDiscovered } = {}
) {
  if (!registry) return;

  const { m3u8Urls, vttUrls } = collectPerformanceSubtitleUrls();

  const runPhase = async (urls, kind) => {
    const pendingUrls = urls.filter((url) => !registry.hasSeenUrl(url));
    if (!pendingUrls.length) return;

    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < pendingUrls.length) {
        if (signal?.aborted) return;
        const url = pendingUrls[nextIndex];
        nextIndex += 1;

        if (registry.hasSeenUrl(url)) continue;

        try {
          const text = await fetchTwimgText(url, signal);
          if (signal?.aborted) return;

          registry.markSeenUrl(url);
          if (!text) continue;

          if (kind === "m3u8") {
            if (!isSubtitleRelatedM3u8(text)) continue;
            const result = registry.ingestM3u8(url, text);
            if (result.hasSubtitles || result.hasClosedCaptions) {
              onMediaDiscovered?.(result);
            }
          } else if (isValidVttPayload(text)) {
            const result = registry.ingestVtt(url, text);
            if (result.matched || result.mediaId) {
              onMediaDiscovered?.(result);
            }
          }
        } catch (err) {
          if (err?.name === "AbortError" || signal?.aborted) return;
          registry.markSeenUrl(url);
          logger.debug("X Provider: bootstrap fetch failed:", url, err);
        }
      }
    };

    const workerCount = Math.min(DEFAULT_FETCH_CONCURRENCY, pendingUrls.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  };

  await runPhase(m3u8Urls, "m3u8");
  if (signal?.aborted) return;
  await runPhase(vttUrls, "vtt");
}
