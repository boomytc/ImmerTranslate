/**
 * @file detectFast.js
 * @description 划词翻译拦截专用的轻量本地语言检测模块。仅依赖基础配置与浏览器原生 API，
 * 不引入翻译 API 栈，供内容脚本高频调用场景（如选区语言判定）使用。
 */

import { browser } from "./browser";
import { kissLog } from "./log";
import { normalizeLanguageCode } from "./language";

export const extractReliableBrowserLang = (res) => {
  const detected = res?.languages?.[0]?.language;
  const normalizedLang = normalizeLanguageCode(detected);
  if (normalizedLang && (res?.isReliable || /^zh(?:[-_]|$)/i.test(detected))) {
    return normalizedLang;
  }
  return "";
};

const DETECT_CACHE_LIMIT = 100; // 检测结果缓存条数上限，防止长会话内存膨胀
const DETECT_TIMEOUT = 100; // 本地语言检测超时阈值 (ms)
const MAX_DETECT_TEXT_LEN = 300; // 参与检测的文本长度上限
const detectCache = new Map();

// 区分简体/繁体中文的常用独有字形（严格互斥，不包含简繁同形字如“各”）
const SIMP_CHARS = new Set(
  "国华门车东发风见机体为还这个样时经长运边开来后别问应当设过对给现进们动两从远义学话谁网达问题单数业农产说认".split(
    ""
  )
);
const TRAD_CHARS = new Set(
  "國華門車東發風見機體為還這個樣時經長運邊開來後別問應當設過對給現進們動兩從遠義學話誰網達問題單數業農產說認".split(
    ""
  )
);

const RE_UKRAINIAN_CYRILLIC = /[іїєґІЇЄҐ]/;
const RE_LATIN_EN = /\b(the|and|is|of|to|in|that|it|you|for|with|on)\b/g;
const RE_LATIN_DE_WORDS =
  /\b(der|die|das|und|ist|nicht|ein|eine|mit|auf|ich)\b/g;
const RE_LATIN_DE_DIAC = /[äöüß]/g;
const RE_LATIN_FR_WORDS = /\b(le|la|les|de|des|et|un|une|est|que|pour)\b/g;
const RE_LATIN_FR_DIAC = /[éçœàâêîôûëïü]/g;
const RE_LATIN_ES_WORDS = /\b(el|la|los|las|de|que|y|no|en|un|por|es)\b/g;
const RE_LATIN_ES_DIAC = /[ñ¿¡áíóú]/g;

/**
 * 基于字符集对文本进行快速的同步语言判断。
 * 零异步开销，适用于划词热路径的初步筛选。
 * @param {string} text 待检测文本
 * @returns {string} 语言代码 (zh-CN / zh-TW / ja / ko / ru / el / en / de / fr / es，无法确定时返回 "")
 */
const SCRIPT_RATIO_THRESHOLD = 0.3;

export function quickDetectLang(text) {
  let cjk = 0;
  let kana = 0;
  let hangul = 0;
  let cyrillic = 0;
  let greek = 0;
  let latin = 0;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a) ||
      (code >= 0xc0 && code <= 0x024f && code !== 0xd7 && code !== 0xf7)
    ) {
      latin += 1;
    } else if (code >= 0x4e00 && code <= 0x9fff) {
      cjk += 1;
    } else if (code >= 0x3040 && code <= 0x30ff) {
      kana += 1;
    } else if (
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0x1100 && code <= 0x11ff) ||
      (code >= 0x3130 && code <= 0x318f)
    ) {
      hangul += 1;
    } else if (code >= 0x0400 && code <= 0x04ff) {
      cyrillic += 1;
    } else if (code >= 0x0370 && code <= 0x03ff) {
      greek += 1;
    }
  }

  const total = cjk + kana + hangul + cyrillic + greek + latin;
  if (total === 0) return "";

  // 按有效文字字符占比判定，避免英文公式/正文里夹杂单个希腊字母或汉字就短路误判。
  if (kana > 0 && (kana + cjk) / total >= SCRIPT_RATIO_THRESHOLD) return "ja";
  if (hangul / total >= SCRIPT_RATIO_THRESHOLD) return "ko";
  if (cyrillic / total >= SCRIPT_RATIO_THRESHOLD) {
    return RE_UKRAINIAN_CYRILLIC.test(text) ? "" : "ru";
  }
  // 单个希腊字母常见于数学/物理符号，至少出现 2 个且占比达标才直接判定为希腊语。
  if (greek >= 2 && greek / total >= SCRIPT_RATIO_THRESHOLD) return "el";
  if (cjk / total >= SCRIPT_RATIO_THRESHOLD) return detectZhVariant(text);

  // 拉丁字符集区分英/德/法/西：依据变音字母与高频词计分
  return detectLatinVariant(text, latin) || "";
}

function detectZhVariant(text) {
  let trad = 0;
  let simp = 0;
  for (const ch of text) {
    if (TRAD_CHARS.has(ch)) trad++;
    else if (SIMP_CHARS.has(ch)) simp++;
  }
  return trad > simp ? "zh-TW" : "zh-CN";
}

function detectLatinVariant(text, latinCount) {
  if (!latinCount) return "";
  const lower = text.toLowerCase();
  const countMatches = (re) => {
    re.lastIndex = 0;
    let n = 0;
    while (re.exec(lower) !== null) n += 1;
    return n;
  };
  const scores = [
    ["en", countMatches(RE_LATIN_EN)],
    ["de", countMatches(RE_LATIN_DE_WORDS) + countMatches(RE_LATIN_DE_DIAC)],
    ["fr", countMatches(RE_LATIN_FR_WORDS) + countMatches(RE_LATIN_FR_DIAC)],
    ["es", countMatches(RE_LATIN_ES_WORDS) + countMatches(RE_LATIN_ES_DIAC)],
  ];

  let best = "";
  let bestScore = 0;
  let secondBestScore = 0;
  for (let i = 0; i < scores.length; i += 1) {
    const [lang, s] = scores[i];
    if (s > bestScore) {
      secondBestScore = bestScore;
      best = lang;
      bestScore = s;
    } else if (s > secondBestScore) {
      secondBestScore = s;
    }
  }
  // 仅当有多个独立信号且严格领先次高分时采纳，避免平局偏向固定语种顺序
  return bestScore >= 2 && bestScore > secondBestScore ? best : "";
}

/**
 * 将中文简体/繁体归一为统一前缀 "zh"，用于判定时忽略简繁差异。
 * @param {string} lang 语言代码
 * @returns {string} 归一化后的语言代码
 */
export const normalizeZhLang = (lang) => {
  if (typeof lang !== "string" || !lang) return "";
  return /^zh(-|$)/i.test(lang) ? "zh" : lang;
};

/**
 * 判断文本是否为纯数字内容 (允许空白与常见分隔符)。
 * @param {string} text 待检测文本
 * @returns {boolean} 是否纯数字
 */
export const isPureNumberText = (text) => {
  if (typeof text !== "string" || !text.trim()) return false;
  return /^[\d\s.,，、\-/:：%]+$/.test(text.trim()) && /\d/.test(text);
};

function setCache(key, value) {
  if (detectCache.size >= DETECT_CACHE_LIMIT) {
    const oldestKey = detectCache.keys().next().value;
    detectCache.delete(oldestKey);
  }
  detectCache.set(key, value);
}

/**
 * 供划词翻译拦截使用的轻量本地语言检测：
 * 先做字符集同步快判，失败后再尝试浏览器 i18n API (带超时与缓存)。
 * 任何异常/超时均返回空字符串，由调用方走默认行为，保证不误杀。
 * @param {string} text 待检测文本
 * @returns {Promise<string>} 语言代码，失败时返回 ""
 */
export const detectLangFast = async (text) => {
  if (typeof text !== "string" || !text.trim()) return "";

  let cut = MAX_DETECT_TEXT_LEN;
  if (
    text.length > cut &&
    text.charCodeAt(cut - 1) >= 0xd800 &&
    text.charCodeAt(cut - 1) <= 0xdbff
  ) {
    cut -= 1;
  }
  const sample = text.length <= MAX_DETECT_TEXT_LEN ? text : text.slice(0, cut);
  if (detectCache.has(sample)) return detectCache.get(sample);

  let lang = quickDetectLang(sample);
  let failed = false;

  if (!lang) {
    let timerId = null;
    try {
      const res = await Promise.race([
        Promise.resolve(browser?.i18n?.detectLanguage?.(sample)),
        new Promise((_, reject) => {
          timerId = setTimeout(
            () => reject(new Error("detect timeout")),
            DETECT_TIMEOUT
          );
        }),
      ]);
      lang = extractReliableBrowserLang(res);
    } catch (err) {
      failed = true;
      kissLog("detect lang fast", err);
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }
  }

  if (!failed) {
    setCache(sample, lang || "");
  }
  return lang || "";
};
