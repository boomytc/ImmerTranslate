import { DEFAULT_FETCH_INTERVAL, DEFAULT_FETCH_LIMIT } from "../config";
import { kissLog } from "./log";
import { normalizeHttpStatus } from "./response";
import { createAbortError, isAbortError } from "./request";

const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|network error|load failed|fetch failed|net::err_|econnreset|etimedout|timed out|timeout/i;

const isNetworkError = (error) => {
  const name = error?.name || "";
  if (name === "NetworkError" || name === "TimeoutError") {
    return true;
  }
  return NETWORK_ERROR_PATTERN.test(String(error?.message || ""));
};

// 有 HTTP 状态时只重试 429 和 5xx。没有状态时只重试网络错误，4xx 不再重试。
const isRetryableError = (error) => {
  const status = normalizeHttpStatus(error?.status);
  if (status) return status === 429 || status >= 500;
  return isNetworkError(error);
};

export const normalizePositiveInt = (value, fallback = 1) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : fallback;
};

const normalizePoolLimit = (limit) => normalizePositiveInt(limit, 1);

/**
 * 任务池（TaskPool）
 * 用于控制异步任务（如网络请求）的并发数、最小执行间隔和重试机制，防止请求过于密集被翻译服务封禁。
 */
class TaskPool {
  #pool = []; // 待执行的任务队列

  #maxRetry = 2; // 最大重试次数
  #retryInterval = 1000; // 发生错误时的重试间隔时间（毫秒）
  #limit; // 最大并发限制数
  #interval; // 任务最小启动时间间隔（毫秒），防止请求过于高频

  #currentConcurrent = 0; // 当前正在执行的任务数
  #lastExecutionTime = 0; // 上一个任务的启动时间戳，用于计算延迟
  #schedulerTimer = null; // 用于调度下一个任务的延迟定时器
  #microtaskScheduled = false; // 0 延迟微任务调度标志
  #retryTimers = new Set(); // 已失败、正在等待重试间隔的定时器
  #pendingRetries = new Set(); // 已离开队列、尚未重新入队的重试任务
  #inflight = new Set(); // 已开始执行、尚未结束的任务
  #generation = 0; // clear 时递增，用来作废这一代排队、重试和在途任务

  /**
   * 构造函数
   * @param {number} interval - 任务最小启动间隔
   * @param {number} limit - 最大并发数
   * @param {number} retryInterval - 失败重试间隔
   */
  constructor(
    interval = DEFAULT_FETCH_INTERVAL,
    limit = DEFAULT_FETCH_LIMIT,
    retryInterval = 1000
  ) {
    this.#interval =
      Number.isFinite(interval) && interval >= 0
        ? interval
        : DEFAULT_FETCH_INTERVAL;
    this.#limit = normalizePoolLimit(limit);
    this.#retryInterval = retryInterval;
  }

  #cleanupTask(task) {
    if (task.externalSignal && task.onExternalAbort) {
      task.externalSignal.removeEventListener("abort", task.onExternalAbort);
      task.onExternalAbort = null;
    }
  }

  #rejectTask(task, error) {
    if (task.settled) return;
    task.settled = true;
    this.#cleanupTask(task);
    task.reject(error);
  }

  #resolveTask(task, value) {
    if (task.settled) return;
    task.settled = true;
    this.#cleanupTask(task);
    task.resolve(value);
  }

  #cancelTask(task, error = createAbortError()) {
    if (task.settled) return;

    const queueIndex = this.#pool.indexOf(task);
    if (queueIndex !== -1) {
      this.#pool.splice(queueIndex, 1);
    }

    if (task.retryTimer !== null) {
      clearTimeout(task.retryTimer);
      this.#retryTimers.delete(task.retryTimer);
      task.retryTimer = null;
      this.#pendingRetries.delete(task);
    }

    if (task.controller && !task.controller.signal.aborted) {
      task.controller.abort(error);
    }

    this.#rejectTask(task, error);
  }

  #isCancelled(task, signal) {
    return (
      task.settled ||
      task.generation !== this.#generation ||
      Boolean(task.externalSignal?.aborted) ||
      Boolean(signal?.aborted)
    );
  }

  #dispatchNext() {
    if (this.#currentConcurrent < this.#limit && this.#pool.length > 0) {
      const task = this.#pool.shift();
      if (task) {
        this.#lastExecutionTime = Date.now();
        this.#execute(task);
      }
    }

    if (this.#pool.length > 0) {
      this.#scheduleNext();
    }
  }

  /**
   * 调度器
   * 负责从队列中取出任务，并在满足并发限制和时间间隔约束时执行它。
   */
  #scheduleNext() {
    // 如果已经有调度定时器或微任务正在等待，则不再重复调度
    if (this.#schedulerTimer || this.#microtaskScheduled) {
      return;
    }

    // 如果当前并发数已达上限，或者队列中已无任务，则无需调度
    if (this.#currentConcurrent >= this.#limit || this.#pool.length === 0) {
      return;
    }

    const now = Date.now();
    const timeSinceLast = now - this.#lastExecutionTime;
    // 计算距离上一次任务启动是否已满足最小间隔，如果不满足则计算所需延迟
    const delay = Math.max(0, this.#interval - timeSinceLast);

    if (delay === 0) {
      const scheduledGen = this.#generation;
      this.#microtaskScheduled = true;
      queueMicrotask(() => {
        if (scheduledGen !== this.#generation) return;
        this.#microtaskScheduled = false;
        this.#dispatchNext();
      });
      return;
    }

    this.#schedulerTimer = setTimeout(() => {
      this.#schedulerTimer = null;
      this.#dispatchNext();
    }, delay);
  }

  #scheduleRetry(task) {
    if (
      task.settled ||
      task.generation !== this.#generation ||
      task.externalSignal?.aborted
    ) {
      this.#rejectTask(task, createAbortError());
      return;
    }

    // 429/5xx 或网络异常采用指数退避 + 抖动并排入队尾，避免重试插队放大限流风暴。
    const baseDelay = this.#retryInterval * Math.pow(2, task.retry);
    const delay = Math.max(
      0,
      Math.round(baseDelay * (0.75 + Math.random() * 0.5))
    );

    const timer = setTimeout(() => {
      this.#retryTimers.delete(timer);
      this.#pendingRetries.delete(task);
      task.retryTimer = null;
      if (
        task.settled ||
        task.generation !== this.#generation ||
        task.externalSignal?.aborted
      ) {
        return;
      }
      task.retry += 1;
      task.controller = null;
      this.#pool.push(task);
      this.#scheduleNext();
    }, delay);
    task.retryTimer = timer;
    this.#retryTimers.add(timer);
    this.#pendingRetries.add(task);
  }

  /**
   * 执行单个任务。
   * fn 的第二个参数是本次尝试的 AbortSignal；clear 会中止它，且取消不会进入重试。
   * @param {object} task - 任务对象，包含执行函数、参数、Promise的回调和当前重试次数
   */
  async #execute(task) {
    if (
      task.settled ||
      task.generation !== this.#generation ||
      task.externalSignal?.aborted
    ) {
      this.#rejectTask(
        task,
        createAbortError(
          task.externalSignal?.aborted
            ? "The operation was aborted."
            : "The task pool was cleared."
        )
      );
      this.#scheduleNext();
      return;
    }

    const controller = new AbortController();
    task.controller = controller;
    this.#inflight.add(task);
    this.#currentConcurrent++;

    try {
      const result = await task.fn(task.args, controller.signal);
      if (this.#isCancelled(task, controller.signal)) {
        this.#rejectTask(task, createAbortError("The task pool was cleared."));
        return;
      }
      this.#resolveTask(task, result);
    } catch (err) {
      if (this.#isCancelled(task, controller.signal) || isAbortError(err)) {
        // 取消是终态：不再发起下一次请求，也不要把真实失败交给调用方。
        this.#rejectTask(
          task,
          isAbortError(err)
            ? err
            : createAbortError("The task pool was cleared.")
        );
        return;
      }

      kissLog("task pool", err);
      if (task.retry < this.#maxRetry && isRetryableError(err)) {
        this.#scheduleRetry(task);
      } else {
        // 达到最大重试次数，或错误不该重试时，把失败交给调用方
        this.#rejectTask(task, err);
      }
    } finally {
      // 任务结束，并发数递减，触发下一次调度
      this.#inflight.delete(task);
      task.controller = null;
      this.#currentConcurrent--;
      this.#scheduleNext();
    }
  }

  /**
   * 向任务池中添加一个新任务
   * @param {Function} fn - 要执行的异步函数，签名为 (args, signal) => Promise
   * @param {*} args - 函数的参数
   * @param {Object} [options] - 单任务调度选项
   * @param {AbortSignal} [options.signal] - 单任务取消信号
   * @returns {Promise} 返回一个在任务完成后 resolve 的 Promise
   */
  push(fn, args, { signal } = {}) {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    return new Promise((resolve, reject) => {
      const task = {
        fn,
        args,
        resolve,
        reject,
        retry: 0,
        generation: this.#generation,
        controller: null,
        retryTimer: null,
        externalSignal: signal || null,
        onExternalAbort: null,
        settled: false,
      };

      if (signal) {
        task.onExternalAbort = () => this.#cancelTask(task, createAbortError());
        signal.addEventListener("abort", task.onExternalAbort, { once: true });
        if (signal.aborted) {
          this.#cancelTask(task, createAbortError());
          return;
        }
      }

      this.#pool.push(task);
      this.#scheduleNext();
    });
  }

  /**
   * 动态更新任务池的配置参数
   * @param {number} interval - 新的最小任务间隔（毫秒）
   * @param {number} limit - 新的最大并发数
   */
  update(interval, limit) {
    let shrunkInterval = false;
    if (Number.isFinite(interval) && interval >= 0) {
      if (interval < this.#interval) shrunkInterval = true;
      this.#interval = interval;
    }
    if (Number.isFinite(limit) && limit >= 1) {
      this.#limit = normalizePoolLimit(limit);
    }

    if (shrunkInterval && this.#schedulerTimer) {
      clearTimeout(this.#schedulerTimer);
      this.#schedulerTimer = null;
    }

    this.#scheduleNext();
  }

  /**
   * 清空任务池。
   * 排队任务、等待重试的定时器和已经开始的任务都会以 AbortError 结束；
   * 在途任务的 signal 会被中止，调用方不会收到这次尝试的成功值或真实失败。
   */
  clear() {
    this.#generation += 1;
    const error = createAbortError("The task pool was cleared.");

    for (const task of this.#pool) {
      this.#rejectTask(task, error);
    }
    this.#pool.length = 0;

    if (this.#schedulerTimer) {
      clearTimeout(this.#schedulerTimer);
      this.#schedulerTimer = null;
    }
    this.#microtaskScheduled = false;

    for (const timer of this.#retryTimers) {
      clearTimeout(timer);
    }
    this.#retryTimers.clear();
    for (const task of this.#pendingRetries) {
      task.retryTimer = null;
      this.#rejectTask(task, error);
    }
    this.#pendingRetries.clear();

    for (const task of this.#inflight) {
      task.controller?.abort(error);
      this.#rejectTask(task, error);
    }
  }
}

/**
 * 按提供方隔离的请求池表，避免慢速免费接口（如 DeepLFree）拖慢其他接口。
 */
const fetchPools = new Map();

/**
 * 获取请求池实例（按 poolKey 隔离）
 * @param {number} [interval] - 任务最小启动间隔
 * @param {number} [limit] - 最大并发数
 * @param {string} [poolKey="default"] - 池隔离键（如 apiSlug）
 * @returns {TaskPool}
 */
export const getFetchPool = (interval, limit, poolKey = "default") => {
  const key = String(poolKey || "default");
  const hasInterval = Number.isFinite(interval) && interval >= 0;
  const hasLimit = Number.isFinite(limit) && limit >= 1;
  let pool = fetchPools.get(key);
  if (!pool) {
    pool = new TaskPool(
      hasInterval ? interval : DEFAULT_FETCH_INTERVAL,
      hasLimit ? limit : DEFAULT_FETCH_LIMIT
    );
    fetchPools.set(key, pool);
  } else if (hasInterval || hasLimit) {
    pool.update(
      hasInterval ? interval : undefined,
      hasLimit ? limit : undefined
    );
  }
  return pool;
};
