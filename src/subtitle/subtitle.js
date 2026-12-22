import { YouTubeInitializer } from "./YouTubeCaptionProvider.js";
import { XInitializer } from "./XCaptionProvider.js";
import { matchesSiteEntry } from "../libs/siteMatch.js";
import { DEFAULT_API_SETTING } from "../config/api.js";
import {
  DEFAULT_SETTING,
  DEFAULT_SUBTITLE_SETTING,
} from "../config/setting.js";
import { STOKEY_SETTING } from "../config/storage.js";
import { logger } from "../libs/log.js";
import { APP_LCNAME } from "../config/app.js";
import { injectJs, INJECTOR } from "../injectors/index.js";
import { saveEdit } from "../libs/storage.js";
import { getStorageState } from "../libs/storageState.js";

let unsubscribeSubtitleSetting = null;

// 各视频平台对应的字幕初始化拦截器配置
const providers = [
  { pattern: "https://www.youtube.com", start: YouTubeInitializer },
  { pattern: "https://x.com", start: XInitializer },
  { pattern: "https://www.x.com", start: XInitializer },
  { pattern: "https://twitter.com", start: XInitializer },
  { pattern: "https://www.twitter.com", start: XInitializer },
];

/** Persist only the subtitle position against the latest stored settings. */
function persistSubtitlePosition(positionRatio) {
  return saveEdit(STOKEY_SETTING, (currentSetting) => ({
    ...currentSetting,
    subtitleSetting: {
      ...(currentSetting.subtitleSetting || DEFAULT_SUBTITLE_SETTING),
      positionRatio,
    },
  }))
    .then(() => undefined)
    .catch((err) => {
      logger.warn("save subtitle position failed", err);
    });
}

/**
 * 运行双语字幕翻译服务的主入口。
 * 该函数根据当前网页的 href URL，匹配已注册的视频服务提供商列表。
 * 如果匹配成功，则执行底层的 XHR 拦截脚本注入（用于劫持平台字幕数据请求，如 YouTube 的 timedtext 接口），
 * 接着获取用户的字幕/翻译配置，并初始化启动对应平台的字幕翻译渲染引擎。
 *
 * @param {object} params - 引导参数对象
 * @param {string} params.href - 当前浏览器网页的完整链接 (document.location.href)
 * @param {object} params.setting - 全局用户配置选项，包括 subtitleSetting 和 transApis
 */
export function runSubtitle({ href, setting }) {
  try {
    // 获取字幕配置，若无则使用默认字幕配置
    const subtitleSetting = setting.subtitleSetting || DEFAULT_SUBTITLE_SETTING;

    // 如果用户在设置中关闭了视频双语字幕翻译功能，则不执行任何后续操作，直接返回
    if (!subtitleSetting.enabled) {
      return;
    }

    // 根据当前网页 URL (href) 查找是否有匹配的字幕服务提供商
    const provider = providers.find((item) =>
      matchesSiteEntry(href, item.pattern)
    );
    if (provider) {
      // 1. 注入底层的劫持脚本 (INJECTOR.subtitle)
      // 该操作会在原生页面环境中动态注入一段 JS 脚本，用以劫持对应视频平台的字幕网络请求。
      // 严格 Trusted Types/CSP 环境下若注入失败，降级继续启动 provider（走性能资源扫描与 textTracks 兜底）。
      const id = `${APP_LCNAME}-inject-subtitle-js`;
      try {
        injectJs(INJECTOR.subtitle, id);
      } catch (injectErr) {
        logger.warn("inject subtitle script failed", injectErr);
      }

      // 2. 启动特定平台的字幕翻译与渲染引擎 (如 YouTubeCaptionProvider / XCaptionProvider)
      const buildProviderConfig = (currentSetting) => {
        const currentSub =
          currentSetting.subtitleSetting || DEFAULT_SUBTITLE_SETTING;
        const transApis = currentSetting.transApis || [];
        const enabledTransApis = transApis.filter((api) => !api.isDisabled);
        const apiSetting =
          enabledTransApis.find((api) => api.apiSlug === currentSub.apiSlug) ||
          enabledTransApis[0] ||
          DEFAULT_API_SETTING;
        return {
          ...currentSub,
          apiSlug: apiSetting.apiSlug,
          apiSetting,
          transApis,
          prompts: currentSetting.prompts,
          uiLang: currentSetting.uiLang,
          translateVariants: currentSetting.translateVariants ?? true,
          parseLatex: currentSetting.parseLatex ?? false,
          onSubtitlePositionChange: persistSubtitlePosition,
        };
      };

      const maybeController = provider.start(buildProviderConfig(setting));
      if (!unsubscribeSubtitleSetting) {
        const settingState = getStorageState(STOKEY_SETTING, DEFAULT_SETTING);
        unsubscribeSubtitleSetting = settingState.subscribe((snapshot) => {
          if (
            snapshot?.isLoading ||
            snapshot?.isSaving ||
            snapshot?.isRecovering ||
            !snapshot?.data
          ) {
            return;
          }
          Promise.resolve(maybeController).then((controller) => {
            controller?.applyStoredSetting?.(
              buildProviderConfig(snapshot.data)
            );
          });
        });
      }
    }
  } catch (err) {
    logger.error("start subtitle provider failed", err);
  }
}
