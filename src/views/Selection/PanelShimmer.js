/**
 * 词典与联想面板共用的骨架屏加载占位组件。
 * @param {object} props
 * @param {string} props.label 无障碍状态文案
 * @param {string[]} [props.lines] 每行宽度修饰符（如 ["lg", "md", "sm"]）
 */
export default function PanelShimmer({ label, lines = ["lg", "md", "sm"] }) {
  return (
    <div className="kt-shimmer-lines" role="status" aria-label={label}>
      {lines.map((size, index) => (
        <span
          key={`${size}-${index}`}
          className={`kt-shimmer-line kt-shimmer-line--${size}`}
        />
      ))}
    </div>
  );
}
