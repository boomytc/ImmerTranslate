// Shared, read-only traversal. The runtime attaches observers in `visit`;
// the editor only collects nodes. Neither traversal creates translation DOM.
export function visitTranslationTargets(root, options, visit) {
  const { autoScan, selector, ignoreSelector, isBlock, hasText, wrapperClass } =
    options;
  if (
    !root ||
    ![1, 11].includes(root.nodeType) ||
    root.closest?.(ignoreSelector)
  )
    return;
  if (autoScan === "false") {
    if (!selector?.trim()) return;
    if (root.matches?.(selector)) visit(root);
    root.querySelectorAll(selector).forEach((node) => {
      if (!node.closest(ignoreSelector)) visit(node);
    });
    return;
  }
  // An explicit stack also tolerates deeply nested dynamic pages.
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.matches?.(ignoreSelector)) continue;
    const text = hasText(node);
    if (
      !text &&
      node.children.length === 1 &&
      !node.children[0].classList.contains(wrapperClass)
    ) {
      stack.push(node.children[0]);
      continue;
    }
    const children = Array.from(node.children);
    if (text) {
      const childBlocks = children.map(isBlock);
      visit(node);
      for (let i = children.length - 1; i >= 0; i--) {
        if (childBlocks[i]) stack.push(children[i]);
      }
    } else if (children.some(isBlock)) {
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    } else {
      visit(node);
    }
  }
}
