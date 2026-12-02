import { DEFAULT_INPUT_RULE } from "../config";
import { useSettingChild } from "./Setting";

/**
 * 输入框内翻译规则的读取与更新自定义 Hook
 * @returns {object} { inputRule, updateInputRule }
 */
export function useInputRule() {
  const [inputRule, updateInputRule] = useSettingChild(
    "inputRule",
    DEFAULT_INPUT_RULE
  );
  return { inputRule, updateInputRule };
}
