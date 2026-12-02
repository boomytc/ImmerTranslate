import { DEFAULT_SUBTITLE_SETTING } from "../config";
import { useSettingChild } from "./Setting";

/**
 * 视频字幕翻译相关偏好设置的读取与更新自定义 Hook
 * @returns {object} { subtitleSetting, updateSubtitle }
 */
export function useSubtitle() {
  const [subtitleSetting, updateSubtitle] = useSettingChild(
    "subtitleSetting",
    DEFAULT_SUBTITLE_SETTING
  );
  return { subtitleSetting, updateSubtitle };
}
