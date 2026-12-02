import { browser } from "./browser";
import { PORT_REQUEST_FETCH } from "../config";
import { normalizeHttpStatus } from "./response";

const createAbortError = (message = "The operation was aborted.") =>
  new DOMException(message, "AbortError");

/** A dedicated port binds one ordinary request to its caller's lifetime. */
export function requestThroughPort(args, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const port = browser.runtime.connect({ name: PORT_REQUEST_FETCH });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      port.onMessage.removeListener(onMessage);
      port.onDisconnect.removeListener(onDisconnect);
      try {
        port.disconnect();
      } catch {
        /* The context may already be gone. */
      }
      callback(value);
    };
    const onAbort = () => finish(reject, createAbortError());
    const onDisconnect = () => {
      const message = browser.runtime.lastError?.message;
      finish(
        reject,
        signal?.aborted
          ? createAbortError()
          : new Error(message || "Background request port disconnected.")
      );
    };
    const onMessage = (message) => {
      if (message?.type === "result") finish(resolve, message.data);
      else if (message?.type === "error") {
        const error = new Error(
          message.error?.message || "Background request failed."
        );
        error.name = message.error?.name || "Error";
        const status = normalizeHttpStatus(message.error?.status);
        if (status) {
          error.status = status;
        }
        finish(reject, error);
      }
    };
    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    try {
      port.postMessage({ action: "start", args });
    } catch (error) {
      finish(reject, error);
    }
  });
}

/** Register cancellation before admitting the first request message. */
export function handleRequestPort(port, execute) {
  const controller = new AbortController();
  let disconnected = false;
  let started = false;
  const cleanup = () => {
    port.onMessage.removeListener(onMessage);
    port.onDisconnect.removeListener(onDisconnect);
  };
  const onDisconnect = () => {
    disconnected = true;
    controller.abort();
    cleanup();
  };
  const post = (message) => {
    if (disconnected) return;
    try {
      port.postMessage(message);
    } catch {
      onDisconnect();
      try {
        port.disconnect();
      } catch {
        /* 对端可能已经关闭。 */
      }
    }
  };
  const start = async (args = {}) => {
    if (started || disconnected) return;
    started = true;
    try {
      // Disconnecting immediately after connect must cause no HTTP side effect.
      await Promise.resolve();
      if (disconnected) return;
      const data = await execute({
        ...args,
        opts: { ...args.opts, signal: controller.signal },
      });
      post({ type: "result", data });
    } catch (error) {
      const status = normalizeHttpStatus(error?.status);
      post({
        type: "error",
        error: {
          name: error?.name,
          message: error?.message,
          ...(status ? { status } : {}),
        },
      });
    } finally {
      cleanup();
    }
  };
  const onMessage = (message) => {
    if (message?.action === "start") start(message.args);
  };
  port.onDisconnect.addListener(onDisconnect);
  port.onMessage.addListener(onMessage);
}
