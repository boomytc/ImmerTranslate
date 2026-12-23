/**
 * 基于 CSS Grid 0fr -> 1fr 的平滑流内展开容器。
 * 折叠态同步设置 inert 与 aria-hidden，防止键盘聚焦到隐藏控件。
 *
 * @param {Object} props
 * @param {boolean} props.open 是否展开
 * @param {React.ReactNode} props.children 内容节点
 * @param {string} [props.className] 附加样式类名
 * @param {string} [props.id] 供 aria-controls 关联的节点 ID
 * @param {boolean} [props.unmountOnClose=false] 折叠态是否卸载子节点，避免后台请求
 */
export default function ExpandInFlow({
  open,
  children,
  className = "",
  id,
  unmountOnClose = false,
}) {
  return (
    <div
      id={id}
      className={`kt-expand-inflow ${className}`.trim()}
      data-open={open ? "true" : "false"}
      aria-hidden={!open}
      inert={!open ? "" : undefined}
    >
      <div className="kt-expand-inflow__inner">
        {!unmountOnClose || open ? children : null}
      </div>
    </div>
  );
}
