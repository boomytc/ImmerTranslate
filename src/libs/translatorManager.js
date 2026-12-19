import { browser } from "./browser";
import { acceptsFrameMessage, getResolvedPageCommand } from "./msg";
import { Translator } from "./translator";
import { InputTranslator } from "./inputTranslate";
import { TransboxManager } from "./tranbox";
import {
  frameRuntimeState,
  installFrameRuntimeBridge,
  sendIframeMsg,
} from "./iframe";
import {
  EVENT_KISS_INNER,
  EVENT_KISS_TRANSLATOR,
  MSG_HOVERNODE_TOGGLE,
  MSG_INPUT_TRANSLATE,
} from "../config";
import { FabManager } from "./fabManager";
import { RuleEditorManager } from "./ruleEditorManager";
import {
  MSG_TRANS_TOGGLE,
  MSG_TRANS_TOGGLE_ONLY,
  MSG_TRANS_TOGGLE_STYLE,
  MSG_TRANS_GETRULE,
  MSG_TRANS_PUTRULE,
  MSG_TRANS_SET_MODEL,
  MSG_OPEN_TRANBOX,
  MSG_TRANSBOX_TOGGLE,
  MSG_FAB_TOGGLE,
  MSG_RULE_EDITOR,
  MSG_MOUSEHOVER_TOGGLE,
  MSG_TRANSINPUT_TOGGLE,
} from "../config";
import {
  isFabVisible,
  normalizeFabConfig,
  isFabVisibilityHeld,
  DEFAULT_FAB,
} from "../config/fab";
import { STOKEY_FAB } from "../config/storage";
import { getStorageState } from "./storageState";
import { logger } from "./log";
import { getPopupDocumentIdentity } from "./popupDocument";
import { MSG_GET_FRAME_ID, MSG_VALIDATE_DOCUMENT } from "../config/msg";
import { publishPageRule } from "./pageRuleSync";
import { PAGE_SWITCH } from "./pageSwitch";

/**
 * 前台翻译业务的总生命周期管理器。
 *
 * 这个类负责把网页翻译核心、划词翻译、输入框翻译、弹出面板、
 * 悬浮球、快捷键和跨 iframe 消息分发组织到同一个
 * start/stop/restart 生命周期里。构造函数刻意不创建 DOM 相关子模块，
 * 因为 SPA 页面可能替换 body/html，运行期子模块必须能被销毁并重建。
 */
export default class TranslatorManager {
  // 全局注册项的清理句柄；这些只随 start/stop 注册，restart 时不重复注册。
  #isActive = false;

  // 初始配置快照。restart 会用运行期状态刷新这些快照，再重建子模块。
  #setting;
  #rule;
  #fabConfig;
  #isIframe;
  #transboxOnly;
  // Reply routing must work before a child receives its frame ID.
  #documentToken = null;
  #documentInfo = null;
  #documentReady = null;
  #forwardedCommandQueue = Promise.resolve();

  // SPA 容器监听：document 负责 html 替换，documentElement 负责 body 替换。
  #documentObserver = null;
  #documentElementObserver = null;
  #knownDocumentElement = null;
  #knownBody = null;

  // 多个导航/DOM 事件通常会连发，用 0ms timer 合并成一次 rescan/restart。
  #spaRefreshTimer = null;
  #pendingSpaRefresh = null;
  #pendingSpaRefreshReason = "";

  // 绑定后的 handler 必须稳定保存，才能在 stop/restart 时准确 remove。
  #innerMessageHandler = null;
  #browserMessageHandler = null;
  #windowMessageHandler = null;
  #pageRestoreHandler = null;
  #spaNavigationHandler = null;
  #unsubscribeFabStorage = null;
  #removeFrameBridge = null;
  #paused = false;
  #pageSwitch = null;
  #onManualSwitch = null;
  #onPageRuleChange = null;
  #getPageRulePatch = null;
  #dispatchingManualSwitch = false;
  #externalTargetDuringEdit = false;
  #externalSettingDuringEdit = false;

  // 运行期子模块实例。它们可能挂载 DOM，因此随 restart 销毁并重建。
  _translator = null;
  _transboxManager = null;
  _inputTranslator = null;
  _fabManager = null;
  _ruleEditorManager = null;

  /**
   * 保存启动参数并绑定全局 handler。
   *
   * 不在构造函数里创建 Translator/FAB/Popup 等运行期模块，避免
   * 构造即挂载 DOM。这样 body/html 被 SPA 替换后，可以通过 restart()
   * 只重建运行期模块，而不重复注册全局消息、快捷键和菜单。
   */
  constructor({
    setting,
    rule,
    fabConfig,
    isIframe,
    transboxOnly = false,
    onManualSwitch,
    onPageRuleChange,
    getPageRulePatch,
    pageSwitch = null,
  }) {
    if (typeof onManualSwitch !== "function") {
      throw new TypeError("TranslatorManager requires onManualSwitch");
    }
    this.#setting = this.#cloneConfig(setting);
    this.#rule = this.#cloneConfig(rule);
    this.#fabConfig = this.#cloneConfig(fabConfig);
    this.#isIframe = isIframe;
    this.#transboxOnly = transboxOnly;
    this.#onManualSwitch = onManualSwitch;
    this.#onPageRuleChange = onPageRuleChange;
    this.#getPageRulePatch = getPageRulePatch;
    this.#pageSwitch = pageSwitch;

    this.#innerMessageHandler = this.#handleInnerMessage.bind(this);
    this.#browserMessageHandler = this.#handleBrowserMessage.bind(this);
    this.#windowMessageHandler = this.#handleWindowMessage.bind(this);
    this.#pageRestoreHandler = this.#handlePageRestore.bind(this);
    this.#spaNavigationHandler = this.#handleSpaNavigation.bind(this);
  }

  /**
   * 启动前台翻译业务。
   *
   * start 注册全局通信、快捷入口和 SPA 监听，并创建运行期子模块。
   * start 是幂等的；重复调用只记录日志，不会重复注册监听器。
   */
  start() {
    if (this.#isActive) {
      logger.info("TranslatorManager is already started.");
      return;
    }

    this.#setting = this.#foldHover(this.#setting, this.#pageSwitch);
    this.#createRuntimeModules();
    this.#initializeDocumentInfo();
    this.#setupMessageListeners();
    if (!this.#transboxOnly) {
      this.#setupSpaListeners();
    }
    this.#subscribeFabStorage();
    this.#removeFrameBridge = installFrameRuntimeBridge(() =>
      this.#frameRuntimeState()
    );
    this.#isActive = true;
    if (
      !this.#transboxOnly &&
      [PAGE_SWITCH.ON, PAGE_SWITCH.OFF, PAGE_SWITCH.PAUSED].includes(
        this.#pageSwitch
      )
    ) {
      sendIframeMsg(MSG_TRANS_TOGGLE, {
        enabled: this.#pageSwitch === PAGE_SWITCH.ON,
        pagePatch: this.#getPageRulePatch?.() || {},
      });
    }
    logger.info("TranslatorManager started.");
  }

  /**
   * 重启运行期子模块，用于 SPA 替换 body/html 后重新挂载。
   *
   * restart 不会重新注册全局消息监听。
   * 它只快照当前运行期状态，销毁挂 DOM 的子模块，再用快照创建新实例。
   * 这能保留用户当前的翻译开关、划词翻译开关和输入框翻译开关。
   */
  restart(reason = "spa-navigation") {
    if (!this.#isActive) {
      logger.info("TranslatorManager is not running.");
      return;
    }

    // 必须在 destroy 前快照：Translator.stop() 会把实例内 rule.transOpen 改成 false。
    const state = this.#snapshotRuntimeState();
    this.#destroyRuntimeModules();

    this.#setting = state.setting;
    this.#rule = state.rule;
    this.#fabConfig = state.fabConfig;

    this.#createRuntimeModules();
    if (this.#paused) {
      this._translator?.pausePage();
    }
    this.#refreshDocumentElementObserver();
    logger.info(`TranslatorManager restarted: ${reason}`);
  }

  /**
   * 停止前台翻译业务并释放所有注册项。
   *
   * stop 会清理 SPA timer/observer、全局通信监听和运行期子模块。
   * stop 后 body/html 变化不应再触发 restart。
   */
  stop() {
    if (!this.#isActive) {
      logger.info("TranslatorManager is not running.");
      return;
    }

    this.#clearSpaRefreshTimer();
    this.#teardownSpaListeners();

    window.removeEventListener(
      EVENT_KISS_TRANSLATOR,
      this.#windowMessageHandler
    );
    browser.runtime.onMessage.removeListener(this.#browserMessageHandler);
    if (this.#isIframe) {
      window.removeEventListener("message", this.#innerMessageHandler);
    }

    this.#unsubscribeFabStorage?.();
    this.#unsubscribeFabStorage = null;
    this.#removeFrameBridge?.();
    this.#removeFrameBridge = null;
    this.#destroyRuntimeModules();
    this.#isActive = false;
    logger.info("TranslatorManager stopped.");
  }

  /** 黑名单只暂停本页网页翻译，管理器和完整规则都留着。 */
  pause() {
    if (this.#paused) return;
    this.#paused = true;
    this._translator?.pausePage();
  }

  resume() {
    if (!this.#paused) return;
    this.#paused = false;
  }

  /**
   * 应用纯函数算出的目标。开或关看 #pageSwitch。
   * 未知的旧开关（第一次应用前是 null）算关。
   */
  applyTarget(target) {
    if (!this.#isActive || !target?.rule) return;
    const wasOn = this.#pageSwitch === PAGE_SWITCH.ON;
    if (target.state) this.#pageSwitch = target.state;
    const setting = this.#foldHover(target.setting, this.#pageSwitch);
    if (setting) this.#applyFoldedSetting(setting);
    const nextRule = this.#cloneConfig(target.rule);
    this.#rule = nextRule;
    if (
      !this.#dispatchingManualSwitch &&
      !this.#isIframe &&
      !this.#transboxOnly &&
      target.state &&
      wasOn !== (this.#pageSwitch === PAGE_SWITCH.ON)
    ) {
      sendIframeMsg(MSG_TRANS_TOGGLE, {
        enabled: this.#pageSwitch === PAGE_SWITCH.ON,
        pagePatch: this.#getPageRulePatch?.() || {},
      });
    }
    // SPA 路由可只改变 URL，不触发 FAB 配置存储更新或容器重建。
    this.#applyFabVisibility();
    const isRuleEditing = Boolean(this._ruleEditorManager?.session);
    if (isRuleEditing) {
      this.#externalTargetDuringEdit = true;
      publishPageRule(this.#getRuntimeResponse());
      return;
    }
    if (!this._translator) {
      if (target.state === "paused") this.pause();
      else if (this.#paused) this.resume();
      publishPageRule(this.#getRuntimeResponse());
      return;
    }
    if (target.state === "paused") {
      this.pause();
      this._translator.updateRule(nextRule);
      publishPageRule(this.#getRuntimeResponse());
      return;
    }
    if (this.#paused) {
      this._translator.updateRule(nextRule);
      if (this.#pageSwitch === PAGE_SWITCH.ON) this._translator.continuePage();
      else this._translator.resumePage();
      this.resume();
      publishPageRule(this.#getRuntimeResponse());
      return;
    }
    const nextOn = this.#pageSwitch === PAGE_SWITCH.ON;
    if (wasOn && !nextOn) this._translator.disable();
    this._translator.updateRule({
      ...nextRule,
      transOpen: nextOn ? "true" : "false",
    });
    if (!wasOn && nextOn) this._translator.enable();
    publishPageRule(this.#getRuntimeResponse());
  }

  #applyFoldedSetting(setting) {
    const stored = this.#cloneConfig(setting);
    const isRuleEditing = Boolean(this._ruleEditorManager?.session);
    if (isRuleEditing) this.#externalSettingDuringEdit = true;
    this.#setting = stored;
    if (typeof this._translator?.updateSetting === "function") {
      this._translator.updateSetting(this.#cloneConfig(stored));
    }
    const tranboxOn = Boolean(stored.tranboxSetting?.transOpen);
    if (typeof this._transboxManager?.update === "function") {
      this._transboxManager.update({
        tranboxSetting: this.#cloneConfig(stored.tranboxSetting),
        transApis: stored.transApis,
        prompts: stored.prompts,
        subtitleSetting: stored.subtitleSetting,
        langDetector: stored.langDetector,
        translateVariants: stored.translateVariants,
        parseLatex: stored.parseLatex,
        uiLang: stored.uiLang,
      });
    }
    if (this._transboxManager && !isRuleEditing) {
      if (tranboxOn) this._transboxManager.enable?.();
      else this._transboxManager.disable?.();
    }
    if (!this._inputTranslator) return;
    if (typeof this._inputTranslator.updateConfig === "function") {
      this._inputTranslator.updateConfig({
        inputRule: this.#cloneConfig(stored.inputRule),
        transApis: stored.transApis,
        prompts: stored.prompts,
        subtitleSetting: stored.subtitleSetting,
        uiLang: stored.uiLang,
      });
    }
    if (!isRuleEditing) {
      const inputOn = Boolean(stored.inputRule?.transOpen);
      if (inputOn) this._inputTranslator.enable?.();
      else this._inputTranslator.disable?.();
    }
  }

  #subscribeFabStorage() {
    if (this.#isIframe || this.#transboxOnly || this.#unsubscribeFabStorage) {
      return;
    }
    const fabStorage = getStorageState(STOKEY_FAB, DEFAULT_FAB);
    this.#unsubscribeFabStorage = fabStorage.subscribe((snapshot) => {
      if (!this.#isActive) return;
      if (snapshot?.isLoading || snapshot?.isSaving || snapshot?.isRecovering) {
        return;
      }
      if (!snapshot?.data || typeof snapshot.data !== "object") return;
      this.#fabConfig = normalizeFabConfig(snapshot.data);
      this.#applyFabVisibility();
    });
  }

  #frameRuntimeState() {
    const href = window.location?.href || "";
    return {
      transOpen: this.#pageSwitch === PAGE_SWITCH.ON,
      pagePatch: this.#getPageRulePatch?.() || {},
      fabVisible:
        !this.#isIframe &&
        !this.#transboxOnly &&
        Boolean(this._fabManager) &&
        isFabVisible(href, this.#fabConfig),
    };
  }

  #applyManualSwitch(enabled) {
    this.#dispatchingManualSwitch = true;
    try {
      this.#onManualSwitch(enabled);
    } finally {
      this.#dispatchingManualSwitch = false;
    }
  }

  #applyFabVisibility() {
    if (this.#isIframe || this.#transboxOnly || isFabVisibilityHeld()) return;
    const href = window.location?.href || "";
    const shouldShow = isFabVisible(href, this.#fabConfig);
    if (shouldShow) {
      const freshConfig = this.#cloneConfig(this.#fabConfig);
      if (!this._fabManager) {
        this._fabManager = new FabManager({
          processActions: this.#processActions.bind(this),
          fabConfig: freshConfig,
          autoShow: false,
        });
      }
      this._fabManager.show({ fabConfig: freshConfig });
    } else {
      this._fabManager?.destroy();
      this._fabManager = null;
    }
  }

  /**
   * 创建所有会读写页面 DOM 或注册局部状态的运行期子模块。
   *
   * 每个子模块拿到的都是独立配置副本，避免子模块内部修改状态时污染
   * manager 保存的基线快照；restart 时会用当前运行期 getter 重新同步。
   */
  #createRuntimeModules() {
    if (this.#transboxOnly) {
      this._transboxManager = new TransboxManager(
        this.#cloneConfig(this.#setting)
      );
      return;
    }

    this._translator = new Translator({
      rule: this.#cloneConfig(this.#rule),
      setting: this.#cloneConfig(this.#setting),
      isIframe: this.#isIframe,
    });

    this._transboxManager = new TransboxManager(
      this.#cloneConfig(this.#setting)
    );

    // Frames keep page, selection, and hover translation, but no top-level UI.
    if (!this.#isIframe) {
      this._inputTranslator = new InputTranslator(
        this.#cloneConfig(this.#setting)
      );
      this._ruleEditorManager = new RuleEditorManager({
        translator: this._translator,
        pauseInteractions: () => {
          this.#externalTargetDuringEdit = false;
          this.#externalSettingDuringEdit = false;
          const selectionEnabled = this._transboxManager.isEnabled();
          const inputEnabled = this._translator.setting.inputRule?.transOpen;
          this._transboxManager.disable();
          this._inputTranslator.disable();
          return () => {
            this.#reconcileAfterRuleEditing(selectionEnabled, inputEnabled);
          };
        },
      });
      this._fabManager = new FabManager({
        processActions: this.#processActions.bind(this),
        fabConfig: this.#cloneConfig(this.#fabConfig),
      });
    }
  }

  #reconcileAfterRuleEditing(initialSelectionEnabled, initialInputEnabled) {
    const hadExternalSetting = this.#externalSettingDuringEdit;
    const hadExternalTarget = this.#externalTargetDuringEdit;
    this.#externalSettingDuringEdit = false;
    this.#externalTargetDuringEdit = false;

    const nextSelectionEnabled = hadExternalSetting
      ? Boolean(this.#setting?.tranboxSetting?.transOpen)
      : Boolean(initialSelectionEnabled);
    const nextInputEnabled = hadExternalSetting
      ? Boolean(this.#setting?.inputRule?.transOpen)
      : Boolean(initialInputEnabled);

    if (nextSelectionEnabled) this._transboxManager?.enable();
    else this._transboxManager?.disable();
    if (nextInputEnabled) this._inputTranslator?.enable();
    else this._inputTranslator?.disable();

    if (!hadExternalTarget || !this.#isActive) return;

    const foldedSetting = this.#foldHover(this.#setting, this.#pageSwitch);
    if (
      foldedSetting &&
      typeof this._translator?.updateSetting === "function"
    ) {
      this._translator.updateSetting(this.#cloneConfig(foldedSetting));
    }

    const nextRule = this.#cloneConfig(this.#rule);
    if (!this._translator) {
      if (this.#pageSwitch === PAGE_SWITCH.PAUSED) this.pause();
      else if (this.#paused) this.resume();
      publishPageRule(this.#getRuntimeResponse());
      return;
    }

    if (this.#pageSwitch === PAGE_SWITCH.PAUSED) {
      this.pause();
      this._translator.updateRule(nextRule);
      publishPageRule(this.#getRuntimeResponse());
      return;
    }

    if (this.#paused) {
      this._translator.updateRule(nextRule);
      if (this.#pageSwitch === PAGE_SWITCH.ON) this._translator.continuePage();
      else this._translator.resumePage();
      this.resume();
      publishPageRule(this.#getRuntimeResponse());
      return;
    }

    const shouldBeOn = this.#pageSwitch === PAGE_SWITCH.ON;
    const isCurrentlyOn = this._translator.rule?.transOpen === "true";
    if (isCurrentlyOn && !shouldBeOn) this._translator.disable();
    this._translator.updateRule({
      ...nextRule,
      transOpen: shouldBeOn ? "true" : "false",
    });
    if (!isCurrentlyOn && shouldBeOn) this._translator.enable();
    publishPageRule(this.#getRuntimeResponse());
  }

  /**
   * 销毁运行期子模块，并清空引用以帮助 GC。
   *
   * 这里不清理全局消息、快捷键和菜单；那些属于 start/stop 生命周期。
   * restart 只调用本方法，避免重复注册全局入口。
   */
  #destroyRuntimeModules() {
    this.#externalTargetDuringEdit = false;
    this.#externalSettingDuringEdit = false;
    this._ruleEditorManager?.destroy();
    this._ruleEditorManager = null;
    this._fabManager?.destroy();
    this._transboxManager?.disable();
    this._inputTranslator?.disable();
    this._translator?.stop();

    this._translator = null;
    this._transboxManager = null;
    this._inputTranslator = null;
    this._fabManager = null;
  }

  /**
   * 克隆配置对象，隔离 manager 快照和子模块运行期可变状态。
   */
  #cloneConfig(value) {
    if (value == null) return value;
    return structuredClone(value);
  }

  /**
   * 从当前运行期实例读取最新状态，作为 restart 重建子模块的输入。
   *
   * Translator 的 getter 会返回当前 rule/setting 的副本，所以可保留
   * 用户在页面内切换过的全文翻译、划词翻译、输入框翻译等开关。
   */
  #snapshotRuntimeState() {
    const session = this._ruleEditorManager?.session;
    const editing = session?.runtimeState;
    const setting = this.#cloneConfig(this.#getRuntimeSetting());
    const baseRule = editing
      ? session.savedContext?.pageEffective ||
        session.savedContext?.effective ||
        this.#rule
      : this._translator?.rule || this.#rule;
    const rule = this.#cloneConfig(baseRule);
    if (editing) {
      rule.transOpen = editing.enabled ? "true" : "false";
      setting.mouseHoverSetting = {
        ...(setting.mouseHoverSetting || {}),
        useMouseHover: editing.mouseHover,
      };
    }
    if (this.#pageSwitch && this.#pageSwitch !== PAGE_SWITCH.ON) {
      setting.mouseHoverSetting = {
        ...(setting.mouseHoverSetting || {}),
        useMouseHover: false,
      };
    }
    return {
      setting,
      rule,
      fabConfig: this.#cloneConfig(this.#fabConfig),
    };
  }

  #getRuntimeSetting() {
    const setting = this._translator?.setting || this.#setting;
    if (!this.#transboxOnly || !this._transboxManager) return setting;

    // PDF pages have no Translator to keep the selection setting in sync.
    return {
      ...setting,
      tranboxSetting: {
        ...setting?.tranboxSetting,
        transOpen: this._transboxManager.isEnabled(),
      },
    };
  }

  #initializeDocumentInfo() {
    const identity = getPopupDocumentIdentity();
    this.#documentToken = identity.token;
    if (!this.#isIframe) {
      this.#documentInfo = { ...identity, frameId: 0 };
      return;
    }
    // The background reads frameId from MessageSender; a child cannot infer it
    // from its URL or DOM position, especially across cross-origin frames.
    this.#documentReady = Promise.resolve(
      browser?.runtime?.sendMessage?.({ action: MSG_GET_FRAME_ID })
    )
      .then((frameId) => {
        if (Number.isInteger(frameId)) {
          this.#documentInfo = { ...identity, frameId };
        }
      })
      .catch(() => {})
      .finally(() => {
        this.#documentReady = null;
      });
  }

  #getRuntimeResponse() {
    return {
      rule: this._translator?.rule || this.#rule,
      setting: this.#getRuntimeSetting(),
      capabilities: {
        pageTranslation: Boolean(this._translator),
        selectionTranslation: Boolean(this._transboxManager),
        hoverTranslation: Boolean(this._translator),
        inputTranslation: Boolean(this._inputTranslator),
        ruleEditor: Boolean(this._ruleEditorManager),
      },
      isTopFrame: !this.#isIframe,
      document: this.#documentInfo,
      pageSwitch: this.#pageSwitch,
    };
  }

  /** 页面不是 on 时悬停跟着关掉。on 时保留设置里的悬停开关。 */
  #foldHover(setting, state) {
    if (!setting || state == null || state === PAGE_SWITCH.ON) return setting;
    if (state !== PAGE_SWITCH.OFF && state !== PAGE_SWITCH.PAUSED) {
      return setting;
    }
    const next = this.#cloneConfig(setting);
    next.mouseHoverSetting = {
      ...(next.mouseHoverSetting || {}),
      useMouseHover: false,
    };
    return next;
  }

  /**
   * 注册 SPA 相关监听。
   *
   * 采用两层策略：
   * - document/documentElement 的 MutationObserver 发现 body/html 替换时 restart；
   * - pageshow/turbo 事件没有替换容器时只 rescan，修复 BFCache/Turbo 状态过期。
   */
  #setupSpaListeners() {
    this.#documentObserver = new MutationObserver(() => {
      this.#handleDocumentContainerMutation("document");
    });
    // 监听 document 的直接子节点，用于捕捉 documentElement/html 被替换。
    this.#documentObserver.observe(document, { childList: true });

    this.#refreshDocumentElementObserver();
    window.addEventListener("pageshow", this.#pageRestoreHandler);
    document.addEventListener(
      "turbo:frame-load",
      this.#spaNavigationHandler,
      true
    );
  }

  /**
   * 注销 SPA 监听并清空当前已知容器引用。
   */
  #teardownSpaListeners() {
    this.#documentObserver?.disconnect();
    this.#documentObserver = null;

    this.#documentElementObserver?.disconnect();
    this.#documentElementObserver = null;

    this.#knownDocumentElement?.removeEventListener(
      "turbo:load",
      this.#spaNavigationHandler
    );
    this.#knownDocumentElement = null;
    this.#knownBody = null;

    window.removeEventListener("pageshow", this.#pageRestoreHandler);
    document.removeEventListener(
      "turbo:frame-load",
      this.#spaNavigationHandler,
      true
    );
  }

  /**
   * 重新绑定当前 documentElement 上的 body 观察器和 turbo:load 监听。
   *
   * body/html 被替换后，旧 documentElement 上的监听器已经不再可靠；
   * restart 完成后必须刷新已知引用和 observer。
   */
  #refreshDocumentElementObserver() {
    this.#documentElementObserver?.disconnect();
    this.#documentElementObserver = null;

    this.#knownDocumentElement?.removeEventListener(
      "turbo:load",
      this.#spaNavigationHandler
    );

    // 这两个引用是判断“容器是否真的被替换”的基准。
    this.#knownDocumentElement = document.documentElement;
    this.#knownBody = document.body;

    if (!this.#knownDocumentElement) return;

    this.#knownDocumentElement.addEventListener(
      "turbo:load",
      this.#spaNavigationHandler
    );
    this.#documentElementObserver = new MutationObserver(() => {
      this.#handleDocumentContainerMutation("documentElement");
    });
    // 监听 documentElement 的直接子节点，用于捕捉 body 被整体替换。
    this.#documentElementObserver.observe(this.#knownDocumentElement, {
      childList: true,
    });
  }

  /**
   * 处理 DOM 容器观察事件。
   *
   * MutationObserver 会因任意直接子节点变化触发；只有 body/html 引用变化
   * 才说明运行期 DOM 挂载点失效，需要重启子模块。
   */
  #handleDocumentContainerMutation(reason) {
    if (this.#hasDocumentContainerChanged()) {
      this.#scheduleSpaRefresh("restart", reason);
    }
  }

  /**
   * BFCache 恢复处理。
   *
   * 普通首次 pageshow 不需要处理；persisted=true 表示从 BFCache 恢复，
   * content script 不会重新执行，但 Translator 的内部扫描状态可能过期。
   */
  #handlePageRestore(event) {
    if (event.type === "pageshow" && event.persisted !== true) return;
    this.#scheduleSpaRefresh("rescan", event.type);
  }

  /**
   * Turbo 导航完成处理。
   *
   * Turbo 事件本身不一定替换 body/html，因此默认只请求 rescan。
   * 如果同一轮事件里观察到容器替换，调度器会自动升级为 restart。
   */
  #handleSpaNavigation(event) {
    this.#scheduleSpaRefresh("rescan", event.type);
  }

  /**
   * 合并 SPA 刷新请求，并保证 restart 优先于 rescan。
   *
   * 同一次前进/后退可能连续触发 turbo:load、turbo:frame-load、
   * pageshow 和 MutationObserver。这里用 0ms timer 将它们合并，
   * 避免重复 rescan/restart。
   */
  #scheduleSpaRefresh(type, reason) {
    if (!this.#isActive) return;

    if (this.#spaRefreshTimer) {
      clearTimeout(this.#spaRefreshTimer);
      this.#spaRefreshTimer = null;
    }

    // 一旦出现 restart 请求，本轮调度不能被后续 rescan 降级。
    if (type === "restart" || this.#pendingSpaRefresh !== "restart") {
      this.#pendingSpaRefresh = type;
      this.#pendingSpaRefreshReason = reason;
    }

    this.#spaRefreshTimer = setTimeout(() => {
      const refreshType = this.#pendingSpaRefresh;
      const refreshReason = this.#pendingSpaRefreshReason;
      this.#spaRefreshTimer = null;
      this.#pendingSpaRefresh = null;
      this.#pendingSpaRefreshReason = "";

      if (!this.#isActive) return;

      if (refreshType === "restart" || this.#hasDocumentContainerChanged()) {
        this.restart(refreshReason);
        return;
      }

      this._translator?.rescan();
      logger.info(`TranslatorManager rescanned: ${refreshReason}`);
    }, 0);
  }

  /**
   * 清理尚未执行的 SPA 刷新任务。
   */
  #clearSpaRefreshTimer() {
    if (!this.#spaRefreshTimer) return;

    clearTimeout(this.#spaRefreshTimer);
    this.#spaRefreshTimer = null;
    this.#pendingSpaRefresh = null;
    this.#pendingSpaRefreshReason = "";
  }

  /**
   * 判断当前页面根容器是否已被替换。
   */
  #hasDocumentContainerChanged() {
    return (
      document.documentElement !== this.#knownDocumentElement ||
      document.body !== this.#knownBody
    );
  }

  /**
   * 根据运行环境注册消息通道。
   *
   * 扩展通过 runtime.onMessage 接收 background 指令，iframe 中还要监听父页面转发的 window message。
   */
  #setupMessageListeners() {
    browser.runtime.onMessage.addListener(this.#browserMessageHandler);
    if (this.#isIframe) {
      window.addEventListener("message", this.#innerMessageHandler);
    }

    window.addEventListener(EVENT_KISS_TRANSLATOR, this.#windowMessageHandler);
  }

  /**
   * 处理同窗口 CustomEvent 通信。
   */
  #handleWindowMessage(event) {
    logger.debug("handle window message:", event);
    this.#processActions(event.detail);
  }

  /**
   * 处理 iframe 或页面内 postMessage 通信。
   */
  #handleInnerMessage(event) {
    if (!event?.source) return;
    if (
      event.source !== window &&
      event.source !== window.top &&
      event.source !== window.parent
    ) {
      return;
    }
    this.#processActions(event.data);
  }

  /**
   * 处理扩展 background 发送的 runtime 消息。
   */
  #handleBrowserMessage(message, sender, sendResponse) {
    if (!acceptsFrameMessage(message, { isIframe: this.#isIframe })) {
      return false;
    }
    const shouldRespond =
      !message.responseDocumentToken ||
      message.responseDocumentToken === this.#documentToken;
    // The first delivery belongs only to the selected document. The subsequent
    // broadcast excludes it so toggles cannot execute twice in that document.
    if (
      !shouldRespond ||
      message.sourceDocument?.token === this.#documentToken
    ) {
      return false;
    }
    const respond = (response) => {
      if (shouldRespond) sendResponse(response);
    };
    const processMessage = () => {
      try {
        if (!this.#isActive) {
          respond({
            error: "The requested runtime is no longer active.",
            code: "STALE_DOCUMENT",
          });
          return;
        }
        const result = this.#processActions(message, true);
        respond(result || this.#getRuntimeResponse());
      } catch (error) {
        respond({ error: error?.message || String(error) });
      }
    };
    if (message.sourceDocument) {
      // Verify at each receiving runtime, not before sending the broadcast:
      // navigation can replace the entire page while the message is in flight.
      // The background supplies the tab ID from this runtime's MessageSender.
      // Keep consecutive controls in arrival order even when validation takes
      // different amounts of time. Validate only when this command reaches the
      // queue head so a queued command cannot reuse an earlier document check.
      this.#forwardedCommandQueue = this.#forwardedCommandQueue
        .then(() =>
          browser.runtime.sendMessage({
            action: MSG_VALIDATE_DOCUMENT,
            args: message.sourceDocument,
          })
        )
        .then(
          (current) => {
            if (current === true) processMessage();
            else
              respond({
                error: "The requested document is no longer current.",
                code: "STALE_DOCUMENT",
              });
          },
          (error) => respond({ error: error?.message || String(error) })
        );
      return true;
    }
    if (
      shouldRespond &&
      (message.action === MSG_TRANS_GETRULE || message.responseDocumentToken) &&
      !this.#documentInfo
    ) {
      if (!this.#documentReady) this.#initializeDocumentInfo();
      if (this.#documentReady) {
        // A child must not publish a usable-looking snapshot before the
        // background has supplied the frame ID needed to verify that document.
        this.#documentReady.then(processMessage);
        return true;
      }
    }
    processMessage();
    // Unselected documents neither execute the command nor claim its response.
    return shouldRespond;
  }

  /**
   * 翻译动作分发入口。
   *
   * 顶层页面发起的动作会同步广播给 iframe；来自扩展 background 的动作
   * 已经是统一入口，不再二次广播，避免 iframe 收到重复指令。
   */
  #processActions(
    { action, args, expectedDocumentToken } = {},
    fromExt = false
  ) {
    if (!action) return;
    if (
      expectedDocumentToken &&
      expectedDocumentToken !== this.#documentToken
    ) {
      return {
        error: "The requested document is no longer current.",
        code: "STALE_DOCUMENT",
      };
    }
    // Editing belongs to this frame. Never broadcast the editor or its changes.
    if (action === MSG_RULE_EDITOR) {
      if (!this._ruleEditorManager) {
        return { error: "The rule editor is unavailable in this frame." };
      }
      this._ruleEditorManager.open();
      if (
        !this._ruleEditorManager.session ||
        !this._ruleEditorManager.isVisible
      ) {
        return { error: "The rule editor could not be opened." };
      }
      return { ...this.#getRuntimeResponse(), ruleEditorOpened: true };
    }
    if (this._ruleEditorManager?.session && action !== MSG_TRANS_GETRULE) {
      return {
        error: "Page controls are paused while the rule editor is open.",
      };
    }

    const requiresTranslator = [
      MSG_TRANS_TOGGLE,
      MSG_TRANS_TOGGLE_ONLY,
      MSG_TRANS_TOGGLE_STYLE,
      MSG_TRANS_PUTRULE,
      MSG_TRANS_SET_MODEL,
      MSG_MOUSEHOVER_TOGGLE,
      MSG_HOVERNODE_TOGGLE,
    ].includes(action);
    const requiresTransbox = [MSG_OPEN_TRANBOX, MSG_TRANSBOX_TOGGLE].includes(
      action
    );
    const requiresInput = [MSG_TRANSINPUT_TOGGLE, MSG_INPUT_TRANSLATE].includes(
      action
    );
    if (
      (requiresTranslator && !this._translator) ||
      (requiresTransbox && !this._transboxManager) ||
      (requiresInput && !this._inputTranslator)
    ) {
      return {
        error: `Message action is unavailable in this frame: ${action}`,
      };
    }

    if (
      action === MSG_TRANS_TOGGLE_ONLY &&
      this.#pageSwitch === PAGE_SWITCH.PAUSED
    ) {
      return this.#getRuntimeResponse();
    }

    logger.debug("process action:", action, args);

    let publishRule = false;
    switch (action) {
      case MSG_TRANS_TOGGLE: {
        // 唯一路径：交给页面运行时。子框架只跟顶层广播来的 enabled，不自己算开关。
        if (this.#pageSwitch === PAGE_SWITCH.PAUSED) break;
        const explicit = typeof args?.enabled === "boolean";
        if (this.#isIframe && !explicit) break;
        if (
          this.#isIframe &&
          args?.pagePatch &&
          typeof args.pagePatch === "object"
        ) {
          const { pagePatch } = frameRuntimeState({
            pagePatch: args.pagePatch,
          });
          if (pagePatch && Object.keys(pagePatch).length) {
            this.#onPageRuleChange?.(pagePatch);
          }
        }
        this.#applyManualSwitch(explicit ? args.enabled : undefined);
        let enabled = null;
        if (this.#pageSwitch === PAGE_SWITCH.ON) enabled = true;
        else if (this.#pageSwitch === PAGE_SWITCH.OFF) enabled = false;
        if (!fromExt && typeof enabled === "boolean") {
          sendIframeMsg(MSG_TRANS_TOGGLE, {
            enabled,
            pagePatch: this.#getPageRulePatch?.() || {},
          });
        }
        publishRule = true;
        break;
      }
      case MSG_TRANS_TOGGLE_ONLY: {
        const previous = this._translator.rule.transOnly;
        const transOnly = ["true", "false"].includes(args?.transOnly)
          ? args.transOnly
          : this.#pageSwitch === PAGE_SWITCH.OFF || previous !== "true"
            ? "true"
            : "false";
        const enabled =
          typeof args?.enabled === "boolean" ? args.enabled : true;
        const switching = enabled !== (this.#pageSwitch === PAGE_SWITCH.ON);
        if (transOnly !== previous) {
          this.#onPageRuleChange?.({ transOnly });
          if (!switching) this._translator.updateRule({ transOnly });
        }
        if (switching) this.#applyManualSwitch(enabled);
        publishRule = true;
        break;
      }
      case MSG_TRANS_TOGGLE_STYLE: {
        const previous = this._translator.rule.textStyle;
        this._translator?.toggleStyle(args?.textStyle);
        if (this._translator.rule.textStyle !== previous)
          this.#onPageRuleChange?.({
            textStyle: this._translator.rule.textStyle,
          });
        publishRule = true;
        break;
      }
      case MSG_TRANS_GETRULE:
        break;
      case MSG_TRANS_PUTRULE:
        // 只改本页这一次的规则字段，不写存储。站点策略不走这里。
        {
          const patch = { ...(args || {}) };
          delete patch.transOpen;
          const before = { ...this._translator.rule };
          this._translator?.updateRule(patch);
          const accepted = this._translator?.rule || {};
          const changed = Object.fromEntries(
            Object.keys(patch)
              .filter(
                (key) =>
                  Object.prototype.hasOwnProperty.call(accepted, key) &&
                  before[key] !== accepted[key]
              )
              .map((key) => [key, accepted[key]])
          );
          if (Object.keys(changed).length) this.#onPageRuleChange?.(changed);
        }
        publishRule = true;
        break;
      case MSG_TRANS_SET_MODEL:
        if (
          this._translator?.updateApiModel?.(args?.apiSlug, args?.model) ===
          false
        ) {
          return {
            error: `Failed to update model for service: ${args?.apiSlug || ""}`,
          };
        }
        break;
      case MSG_OPEN_TRANBOX:
        document.dispatchEvent(
          new CustomEvent(EVENT_KISS_INNER, {
            detail: { action: MSG_OPEN_TRANBOX, args },
          })
        );
        break;
      case MSG_FAB_TOGGLE: {
        if (this.#isIframe || this.#transboxOnly) break;
        if (args?.fabConfig && typeof args.fabConfig === "object") {
          this.#fabConfig = normalizeFabConfig({
            ...this.#fabConfig,
            ...args.fabConfig,
          });
        }
        // 可见性只看本页配置。popup 传来的 enabled 不再决定显隐。
        this.#applyFabVisibility();
        const href = window.location?.href || "";
        return {
          ...this.#getRuntimeResponse(),
          fabVisible: isFabVisibilityHeld()
            ? Boolean(this._fabManager)
            : isFabVisible(href, this.#fabConfig),
          fabConfig: this.#cloneConfig(this.#fabConfig),
        };
      }
      case MSG_TRANSBOX_TOGGLE:
        if (typeof args?.enabled === "boolean") {
          args.enabled
            ? this._transboxManager?.enable()
            : this._transboxManager?.disable();
          if (
            Boolean(this._translator?.setting?.tranboxSetting?.transOpen) !==
            args.enabled
          ) {
            this._translator?.toggleTransbox();
          }
        } else {
          this._transboxManager?.toggle();
          this._translator?.toggleTransbox();
        }
        // Notify mounted page controls after the runtime toggle has completed.
        document.dispatchEvent(
          new CustomEvent(EVENT_KISS_INNER, {
            detail: { action: MSG_TRANSBOX_TOGGLE },
          })
        );
        break;
      case MSG_MOUSEHOVER_TOGGLE: {
        const hoverOn = Boolean(
          this._translator?.setting?.mouseHoverSetting?.useMouseHover
        );
        const requested =
          typeof args?.enabled === "boolean" ? args.enabled : !hoverOn;
        const pageOn =
          this.#pageSwitch == null || this.#pageSwitch === PAGE_SWITCH.ON;
        if (requested && !pageOn) break;
        if (typeof args?.enabled !== "boolean" || hoverOn !== requested) {
          this._translator?.toggleMouseHover();
        }
        break;
      }
      case MSG_TRANSINPUT_TOGGLE:
        if (typeof args?.enabled === "boolean") {
          args.enabled
            ? this._inputTranslator?.enable()
            : this._inputTranslator?.disable();
          if (
            Boolean(this._translator?.setting?.inputRule?.transOpen) !==
            args.enabled
          ) {
            this._translator?.toggleInputTranslate();
          }
        } else {
          this._inputTranslator?.toggle();
          this._translator?.toggleInputTranslate();
        }
        break;
      case MSG_HOVERNODE_TOGGLE:
        this._translator?.toggleHoverNode();
        break;
      case MSG_INPUT_TRANSLATE:
        this._inputTranslator?.handleTranslate();
        break;
      default:
        logger.info(`Message action is unavailable: ${action}`);
        return { error: `Message action is unavailable: ${action}` };
    }
    const response = this.#getRuntimeResponse();
    if (
      !fromExt &&
      !requiresInput &&
      action !== MSG_FAB_TOGGLE &&
      action !== MSG_TRANS_TOGGLE &&
      action !== MSG_TRANS_GETRULE
    ) {
      const command = getResolvedPageCommand(action, args, response);
      if (command) sendIframeMsg(command.action, command.args);
    }
    if (publishRule) publishPageRule(response);
    return response;
  }
}
