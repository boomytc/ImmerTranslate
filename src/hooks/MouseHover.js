import { DEFAULT_MOUSE_HOVER_SETTING } from "../config";
import { useSettingChild } from "./Setting";

/**
 * 鼠标悬停翻译相关配置读取与更新的自定义 Hook
 * @returns {object} { mouseHoverSetting, updateMouseHoverSetting }
 */
export function useMouseHoverSetting() {
  const [mouseHoverSetting, updateMouseHoverSetting] = useSettingChild(
    "mouseHoverSetting",
    DEFAULT_MOUSE_HOVER_SETTING
  );
  return { mouseHoverSetting, updateMouseHoverSetting };
}
