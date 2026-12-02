import { DEFAULT_CONTEXT_SIZE } from "../config";

// 全局缓存各 AI 翻译平台实例的对话上下文历史
const historyMap = new Map();

const isReplyRole = (role) => role === "assistant" || role === "model";

const normalizeMaxSize = (maxSize) => {
  if (
    maxSize === null ||
    maxSize === undefined ||
    (typeof maxSize === "string" && maxSize.trim() === "")
  ) {
    return DEFAULT_CONTEXT_SIZE;
  }
  const num = Number(maxSize);
  return Number.isFinite(num) && num >= 0
    ? Math.floor(num)
    : DEFAULT_CONTEXT_SIZE;
};

const normalizeReplyMsg = (replyMsg) => {
  if (!replyMsg || !isReplyRole(replyMsg.role)) return null;
  if (replyMsg.role === "model" && Array.isArray(replyMsg.parts)) {
    const contentParts = replyMsg.parts.filter(
      (part) =>
        part &&
        !part.thought &&
        typeof part.text === "string" &&
        part.text.length > 0
    );
    return contentParts.length > 0
      ? { role: "model", parts: contentParts }
      : null;
  }
  if (typeof replyMsg.content === "string" && replyMsg.content.length > 0) {
    return { role: replyMsg.role, content: replyMsg.content };
  }
  return null;
};

/**
 * 闭包封装的单通道消息历史记录环形队列。
 * 用于大模型翻译时提供历史对话上下文，以便 AI 能够根据前后文进行更自然的语境翻译。
 * @param {number} maxSize 历史记录的最大消息条数，超出时自动剔除最早的历史
 */
const MsgHistory = (maxSize = DEFAULT_CONTEXT_SIZE) => {
  const messages = [];
  let limit = normalizeMaxSize(maxSize);

  const trimToLimit = () => {
    const isClean = messages.every((m, i) =>
      i % 2 === 0 ? m?.role === "user" : isReplyRole(m?.role)
    );
    if (isClean) {
      const k = Math.floor(limit / 2);
      if (k < 1) {
        messages.length = 0;
        return;
      }
      if (messages.length % 2 === 1) {
        messages.pop();
      }
      while (messages.length > 2 * k) {
        messages.splice(0, 2);
      }
    } else {
      const extra = messages.length - limit;
      if (extra > 0) {
        messages.splice(0, extra);
      }
    }
  };

  /**
   * 动态更新最大条数并在容量收紧时立即裁剪。
   */
  const setMaxSize = (nextMaxSize) => {
    if (nextMaxSize === undefined) return;
    limit = normalizeMaxSize(nextMaxSize);
    trimToLimit();
  };

  /**
   * 追加新的对话消息，并自动维护队列长度不超过 maxSize
   */
  const add = (...msgs) => {
    messages.push(...msgs.filter(Boolean));
    const extra = messages.length - limit;
    if (extra > 0) {
      // 头部截断移除多余的老数据
      messages.splice(0, extra);
    }
  };

  /**
   * 成对写入一轮 user/(assistant|model) 对话，并按完整轮次维护队列长度。
   * 守卫不满足（非 user、非 assistant/model、正文为空）时整对不写，绝不留下孤立消息。
   * 污染历史（role 交替破坏或混入非标准条目）走逐条截断回退通道，不改写既有条目。
   */
  const addPair = (userMsg, assistantMsg) => {
    if (userMsg?.role !== "user") return;
    const finalAssistantMsg = normalizeReplyMsg(assistantMsg);
    if (!finalAssistantMsg) return;

    // 先于容量取整执行：存量头部孤立回复（旧逐条截断遗留）总能被清理
    while (isReplyRole(messages[0]?.role)) {
      messages.shift();
    }
    const k = Math.floor(limit / 2);
    if (k < 1) {
      return;
    }
    // 干净谓词仅按 role 交替判定，content/parts 形态不参与路由
    const isCleanHistory = messages.every((m, i) =>
      i % 2 === 0 ? m?.role === "user" : isReplyRole(m?.role)
    );
    if (isCleanHistory) {
      if (messages.length % 2 === 1) {
        // 干净序列下奇数长度只可能是尾部孤立 user（防御性，现行写入点不可达）
        messages.pop();
      }
      messages.push(userMsg, finalAssistantMsg);
      while (messages.length > 2 * k) {
        // 从最旧完整轮次成对删除，避免奇数容量产生孤立 assistant/model
        messages.splice(0, 2);
      }
    } else {
      // 污染回退：追加不静默失败，按 add 同款逐条截断保持容量有界
      messages.push(userMsg, finalAssistantMsg);
      const extra = messages.length - limit;
      if (extra > 0) {
        messages.splice(0, extra);
      }
    }
  };

  /**
   * 克隆并获取当前存留的所有历史消息数组
   */
  const getAll = () => {
    return [...messages];
  };

  /**
   * 彻底清空历史消息
   */
  const clear = () => {
    messages.length = 0;
  };

  return {
    add,
    addPair,
    getAll,
    clear,
    setMaxSize,
  };
};

/**
 * 单例模式获取指定翻译服务的历史上下文队列。
 * @param {string} apiSlug 翻译服务的唯一标识 (如 "gemini", "openai")
 * @param {number} maxSize 历史上下文的大小阈值
 * @returns {Object} 消息历史控制器实例
 */
export const getMsgHistory = (apiSlug, maxSize) => {
  if (historyMap.has(apiSlug)) {
    const existing = historyMap.get(apiSlug);
    existing.setMaxSize(maxSize);
    return existing;
  }

  const msgHistory = MsgHistory(maxSize);
  historyMap.set(apiSlug, msgHistory);
  return msgHistory;
};

/**
 * 销毁并清除指定翻译服务的历史上下文。
 * @param {string} apiSlug 翻译服务唯一标识
 */
export const clearMsgHistory = (apiSlug) => {
  historyMap.delete(apiSlug);
};
