import { DEFAULT_TRANBOX_SETTING } from "../config";
import { useSettingChild } from "./Setting";

/**
 * 翻译面板 (Translation Box) 样式及展示偏好设置的读取与更新自定义 Hook
 * @returns {object} { tranboxSetting, updateTranbox }
 */
export function useTranbox() {
  const [tranboxSetting, updateTranbox] = useSettingChild(
    "tranboxSetting",
    DEFAULT_TRANBOX_SETTING
  );
  return { tranboxSetting, updateTranbox };
}
