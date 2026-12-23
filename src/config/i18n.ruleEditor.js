const messages = {
  title: ["网站规则编辑器", "Site rule editor"],
  open: ["编辑网站规则", "Edit site rules"],
  move: ["拖动主面板（方向键可移动）", "Move editor (or use arrow keys)"],
  backToList: ["返回列表", "Back to list"],
  cancel: ["取消", "Cancel"],
  editSelector: ["编辑定位规则", "Edit matching rule"],
  manualAdd: ["手动添加", "Add manually"],
  element: ["元素层级", "Element hierarchy"],
  entries: ["匹配区域", "Matched areas"],
  pick: ["选取网页元素", "Pick page element"],
  picking: [
    "点击网页元素锁定；右键取消选取",
    "Click a page element to lock it; right-click cancels picking",
  ],
  exit: ["退出编辑", "Exit editor"],
  currentGroup: ["规则分组", "Rule groups"],
  pagePreview: ["页面预览", "Page preview"],
  pagePreviewHelp: ["综合当前网站的全部规则", "Uses all rules for this site"],
  personal: ["个人规则", "Personal rule"],
  builtin: ["内置网站规则", "Built-in site rule"],
  global: ["全局规则", "Global rule"],
  empty: ["当前分组暂无匹配规则", "No matching rules in this group"],
  candidates: ["推荐定位方式", "Suggested rules"],
  inspectElement: ["元素定位", "Element matching"],
  navigateHelp: [
    "按左右方向键可依次高亮页面中的匹配项，红色高亮为当前项。",
    "Use Left and Right arrow keys to step through page matches; red highlights the current match.",
  ],
  navigateHelpLabel: ["元素定位切换说明", "Match navigation help"],
  matchProgress: ["第 {current} 项，共 {total} 项", "{current} of {total}"],
  id: ["按 ID 定位", "By ID"],
  attribute: ["按结构属性定位", "By structural attribute"],
  similar: ["同类元素", "Similar elements"],
  class: ["同类名元素", "Shared class"],
  container: ["容器内同类元素", "Similar elements in a container"],
  tag: ["页面同标签元素", "Same tag across the page"],
  position: ["仅此位置", "This position only"],
  fragile: [
    "位置或动态标识可能随页面变化",
    "Position or dynamic identifier may change",
  ],
  selector: ["定位规则", "Matching rule"],
  selectorHelp: [
    "支持标准 CSS 选择器语法，多个规则可用英文逗号分隔。",
    "Supports standard CSS selector syntax. Separate multiple rules with commas.",
  ],
  selectorHelpLabel: ["定位规则语法说明", "Matching rule syntax help"],
  add: ["确认添加定位", "Add matching rule"],
  update: ["确认定位修改", "Update matching rule"],
  delete: ["删除定位规则", "Remove rule"],
  restoreDefault: ["恢复默认规则", "Restore default rules"],
  clearGroup: ["清空本组匹配", "Clear this group"],
  restoreDefaultHelp: [
    "清除本组的自定义修改，恢复使用内置网站规则或全局默认规则。",
    "Remove custom entries in this group and fall back to the built-in site rule or global default.",
  ],
  clearGroupHelp: [
    "显式清空本组，不匹配任何元素；若清空翻译范围，将停止扫描页面。",
    "Explicitly clear this group to match nothing; clearing translation scope stops page scanning.",
  ],
  undo: ["撤销", "Undo"],
  redo: ["重做", "Redo"],
  whole: ["预计翻译范围", "Estimated translation scope"],
  original: ["返回原文", "Show original"],
  translation: ["查看译文", "Show translation"],
  saved: ["已保存到本地并应用", "Saved locally and applied"],
  save: ["保存规则", "Save rule"],
  unsaved: ["有未保存修改", "Unsaved changes"],
  unsavedExitHelp: [
    "退出前是否保存本次修改？",
    "Save your changes before exiting?",
  ],
  unsavedReloadHelp: [
    "重新读取前是否保存本次修改？",
    "Save your changes before reloading?",
  ],
  continueEditing: ["继续编辑", "Keep editing"],
  discardExit: ["放弃并退出", "Discard & exit"],
  discardReload: ["放弃并重载", "Discard & reload"],
  saving: ["正在保存…", "Saving…"],
  loading: ["正在读取网站规则…", "Loading site rules…"],
  "rule-conflict": [
    "规则已在其他页面修改或优先级已变化。草稿已保留；重新读取会替换草稿，请先保留需要的内容。",
    "Rules changed elsewhere or their priority changed. Your draft is retained; reloading replaces it, so keep any content you need first.",
  ],
  "save-failed": [
    "保存未完成，编辑内容已保留。",
    "Save did not complete. Your input is preserved.",
  ],
  "invalid-pattern": [
    "请输入网站匹配规则；* 为全局规则保留。",
    "Enter a site pattern; * is reserved for the global rule.",
  ],
  "invalid-selector-prefix": [
    "定位规则不能以 + 或 - 开头",
    "Rule cannot start with + or -",
  ],
  "duplicate-pattern": [
    "已存在相同的网站匹配规则，请修改后重试。",
    "A rule with this pattern already exists. Choose a different pattern.",
  ],
  "route-changed": [
    "网页地址已变化，已重新读取规则并清空撤销历史。",
    "Page address changed. Rules reloaded and undo history cleared.",
  ],
  "element-removed": [
    "选中元素已被网页移除，请重新选取。",
    "The page removed the selected element. Pick another element.",
  ],
  "unsupported-element": [
    "暂不支持选择此嵌入区域，请选择正文中的普通元素。",
    "This embedded area cannot be selected. Pick a regular page element.",
  ],
  "unsupported-page": [
    "此页面不支持按网站编辑规则。",
    "Site rule editing is unavailable on this page.",
  ],
  "removed-coverage": [
    "已删除定位条目，但预计范围仍覆盖该区域：自动识别、其他目标或其祖先仍在生效。要停止翻译，可直接排除此区域。",
    "Rule removed, but the estimated scope still covers this area through automatic scanning, other targets or ancestors. Exclude it to prevent translation.",
  ],
  removed: [
    "已删除定位条目，当前预计范围未覆盖该区域。",
    "Rule removed. The estimated scope no longer covers this area.",
  ],
  exclude: ["排除此区域", "Exclude this area"],
  reload: ["重新读取规则", "Reload rules"],
  scanAll: [
    "已开启强制扫描或纯文本模式，排除规则可能不生效。",
    "Scan-all or plain-text mode is on; exclusions may not apply.",
  ],
};

// Rule editor copy is Chinese and English.
export const RULE_EDITOR_I18N = Object.fromEntries(
  Object.entries(messages).map(([key, [zh, en]]) => [
    `rule_editor_${key}`,
    {
      zh,
      en,
    },
  ])
);
