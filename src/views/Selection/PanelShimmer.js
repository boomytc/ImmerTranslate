/**
 * 翻译、词典与联想面板共用的语义骨架屏加载占位组件。
 * @param {object} props
 * @param {string} props.label 无障碍状态文案
 * @param {"translation"|"dict"|"list"} [props.variant] 语义布局变体，缺省沿用通用行占位
 * @param {boolean} [props.showBar=true] translation 变体是否占位顶部操作栏
 * @param {boolean} [props.showHeadword=false] dict 变体是否占位词头行
 * @param {boolean} [props.compact=false] 紧凑模式（如极简译文视图）
 * @param {string[]} [props.lines] 默认通用模式下每行宽度修饰符
 */
export default function PanelShimmer({
  label,
  variant,
  showBar = true,
  showHeadword = false,
  compact = false,
  lines = ["lg", "md", "sm"],
}) {
  if (variant === "translation") {
    const bodyLines = compact ? ["lg", "md"] : ["lg", "lg", "sm"];
    return (
      <div className="kt-shimmer-skeleton" role="status" aria-label={label}>
        {showBar && !compact && (
          <div className="kt-shimmer-skeleton__bar" aria-hidden="true">
            <span className="kt-shimmer-line kt-shimmer-skeleton__chip" />
            <span className="kt-shimmer-skeleton__actions">
              <span className="kt-shimmer-line kt-shimmer-skeleton__icon" />
              <span className="kt-shimmer-line kt-shimmer-skeleton__icon" />
            </span>
          </div>
        )}
        <div className="kt-shimmer-lines" aria-hidden="true">
          {bodyLines.map((size, index) => (
            <span
              key={`${size}-${index}`}
              className={`kt-shimmer-line kt-shimmer-line--${size}`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (variant === "dict") {
    return (
      <div className="kt-shimmer-skeleton" role="status" aria-label={label}>
        {showHeadword && (
          <div className="kt-shimmer-skeleton__bar" aria-hidden="true">
            <span className="kt-shimmer-line kt-shimmer-skeleton__headword" />
            <span className="kt-shimmer-skeleton__actions">
              <span className="kt-shimmer-line kt-shimmer-skeleton__icon" />
              <span className="kt-shimmer-line kt-shimmer-skeleton__icon" />
            </span>
          </div>
        )}
        <div className="kt-shimmer-skeleton__meta" aria-hidden="true">
          <span className="kt-shimmer-line kt-shimmer-skeleton__meta-item" />
          <span className="kt-shimmer-line kt-shimmer-skeleton__meta-item kt-shimmer-skeleton__meta-item--short" />
        </div>
        <div className="kt-shimmer-skeleton__dict-row" aria-hidden="true">
          <span className="kt-shimmer-line kt-shimmer-skeleton__pos" />
          <span className="kt-shimmer-line kt-shimmer-skeleton__def" />
        </div>
        <div className="kt-shimmer-skeleton__dict-row" aria-hidden="true">
          <span className="kt-shimmer-line kt-shimmer-skeleton__pos" />
          <span className="kt-shimmer-line kt-shimmer-skeleton__def kt-shimmer-skeleton__def--mid" />
        </div>
        <div className="kt-shimmer-skeleton__dict-row" aria-hidden="true">
          <span className="kt-shimmer-line kt-shimmer-skeleton__pos" />
          <span className="kt-shimmer-line kt-shimmer-skeleton__def kt-shimmer-skeleton__def--short" />
        </div>
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        className="kt-shimmer-skeleton__list"
        role="status"
        aria-label={label}
      >
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="kt-shimmer-skeleton__list-row"
            aria-hidden="true"
          >
            <div className="kt-shimmer-skeleton__list-copy">
              <span
                className={`kt-shimmer-line kt-shimmer-skeleton__term${
                  index % 2 === 1 ? " kt-shimmer-skeleton__term--alt" : ""
                }`}
              />
              <span
                className={`kt-shimmer-line kt-shimmer-skeleton__desc${
                  index % 2 === 1 ? " kt-shimmer-skeleton__desc--alt" : ""
                }`}
              />
            </div>
            <span className="kt-shimmer-line kt-shimmer-skeleton__arrow" />
          </div>
        ))}
      </div>
    );
  }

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
