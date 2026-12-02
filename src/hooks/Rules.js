import { STOKEY_RULES, DEFAULT_RULES, KV_RULES_KEY } from "../config";
import { useStorage } from "./Storage";
import { checkRules, isValidSiteRulePattern } from "../libs/rules";
import { rulePatternIndex, sameRulePattern } from "../libs/siteMatch";
import { cloneStorageValue } from "../libs/storageEquality";
import { useCallback } from "react";

const EMPTY_RULES = [];

/**
 * 翻译规则列表增删改查管理的自定义 Hook
 */
export function useRules() {
  // 使用 useStorage 管理翻译规则的持久化读写
  const {
    data: list = EMPTY_RULES,
    save,
    isLoading,
  } = useStorage(STOKEY_RULES, DEFAULT_RULES, KV_RULES_KEY);

  // 添加单条规则，但限制通配符 "*" 规则的添加，且过滤语义重复 pattern 规则
  const add = useCallback(
    (rule) => {
      const nextRule = cloneStorageValue(rule);
      const pattern =
        typeof nextRule?.pattern === "string" ? nextRule.pattern.trim() : "";
      if (!isValidSiteRulePattern(pattern)) {
        return Promise.resolve();
      }
      nextRule.pattern = pattern;
      return save((prev) => {
        if (prev.some((item) => sameRulePattern(item.pattern, pattern))) {
          return prev;
        }
        return [nextRule, ...prev];
      });
    },
    [save]
  );

  // 删除单条特定 pattern 的规则，不允许直接删除默认通配符 "*" 规则
  const del = useCallback(
    (pattern) => {
      return save((prev) => {
        if (pattern === "*") {
          return prev;
        }
        return prev.filter((item) => item.pattern !== pattern);
      });
    },
    [save]
  );

  // 清空所有规则，但保留默认通配符 "*" 规则
  const clear = useCallback(() => {
    return save((prev) => prev.filter((item) => item.pattern === "*"));
  }, [save]);

  // 修改/替换特定 pattern 规则的内部属性数据
  const put = useCallback(
    (pattern, obj) => {
      const patch = cloneStorageValue(obj);
      if (patch?.pattern !== undefined) {
        if (typeof patch.pattern !== "string") {
          return Promise.resolve();
        }
        patch.pattern = patch.pattern.trim();
        if (pattern === "*") {
          if (patch.pattern !== "*") {
            return Promise.resolve();
          }
        } else if (!isValidSiteRulePattern(patch.pattern)) {
          return Promise.resolve();
        }
      }
      return save((prev) => {
        if (
          typeof patch?.pattern === "string" &&
          patch.pattern !== pattern &&
          prev.some(
            (item) =>
              item.pattern !== pattern &&
              sameRulePattern(item.pattern, patch.pattern)
          )
        ) {
          return prev;
        }
        return prev.map((item) =>
          item.pattern === pattern ? { ...item, ...patch } : item
        );
      });
    },
    [save]
  );

  // 批量合并新规则数组
  const merge = useCallback(
    (rules) => {
      const nextRules = cloneStorageValue(rules);
      return save((prev) => {
        // 先对导入的规则列表进行基本的格式与字段合法性校验
        const adds = checkRules(nextRules);
        if (adds.length === 0) {
          return prev;
        }

        const matchedAddIndices = new Set();
        const updatedPrev = [];
        for (const prevItem of prev) {
          const matchIdx = rulePatternIndex(adds, prevItem.pattern);
          if (matchIdx >= 0) {
            if (!matchedAddIndices.has(matchIdx)) {
              matchedAddIndices.add(matchIdx);
              updatedPrev.push(adds[matchIdx]);
            }
          } else {
            updatedPrev.push(prevItem);
          }
        }
        const newItems = adds.filter((_, idx) => !matchedAddIndices.has(idx));

        // 合并：将纯新添加的规则置顶，与覆盖更新后的原规则数组合并返回
        return [...newItems, ...updatedPrev];
      });
    },
    [save]
  );

  return { list, isLoading, add, del, clear, put, merge };
}
