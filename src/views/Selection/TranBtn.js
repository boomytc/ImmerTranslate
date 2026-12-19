import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";

const DEFAULT_TRANBTN_SIZE = 30;

/**
 * 贴近选区展示的独立 30px 紧凑划词触发按钮（与页面悬浮球尺寸解耦）。
 *
 * @param {Object} props
 * @param {Function} props.onTrigger - Translation trigger callback.
 * @param {string} props.btnEvent - React event prop used for activation.
 * @param {Object} props.position - Final viewport coordinates as { x, y }.
 * @param {string} props.label - Accessible button label.
 * @param {number} [props.size=30] - Button size in pixels.
 */
export default function TranBtn({
  onTrigger,
  btnEvent,
  position,
  label = "Translate selection",
  size = DEFAULT_TRANBTN_SIZE,
}) {
  const buttonSize =
    typeof size === "number" && Number.isFinite(size)
      ? Math.max(24, Math.min(40, Math.round(size)))
      : DEFAULT_TRANBTN_SIZE;
  const iconSize = Math.round(buttonSize * 0.56);

  const dynamicTriggerProps =
    btnEvent === "onClick" ? {} : { [btnEvent]: onTrigger };

  const handleClick = (event) => {
    if (btnEvent === "onClick" || event.detail === 0) {
      onTrigger(event);
    }
  };

  return (
    <button
      type="button"
      className="KT-tranbtn"
      aria-label={label}
      style={{
        position: "fixed",
        left: position.x,
        top: position.y,
        zIndex: 2147483647,
        width: `${buttonSize}px`,
        height: `${buttonSize}px`,
        minWidth: `${buttonSize}px`,
        minHeight: `${buttonSize}px`,
        borderRadius: `${buttonSize / 2}px`,
        "--kt-tranbtn-size": `${buttonSize}px`,
        "--kt-tranbtn-icon-size": `${iconSize}px`,
      }}
      // Preserve the page selection while activating the trigger.
      onMouseDown={(e) => e.preventDefault()}
      {...dynamicTriggerProps}
      onClick={handleClick}
    >
      <TranslateRoundedIcon
        aria-hidden="true"
        style={{
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          fontSize: `${iconSize}px`,
        }}
      />
    </button>
  );
}
