import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import { useRef } from "react";
import { useI18n } from "../../hooks/I18n";

function splitLanguageName(name, key, i18n) {
  if (key === "auto") {
    return { primary: i18n("auto_detect"), secondary: "" };
  }
  const normalized = String(name || "");
  const [primary, ...secondaryParts] = normalized.split(" - ");
  const secondary = secondaryParts.join(" - ").trim();
  return {
    primary,
    secondary:
      secondary && secondary.toLocaleLowerCase() !== primary.toLocaleLowerCase()
        ? secondary
        : "",
  };
}

export default function CompactLanguageSelect({
  ariaLabel,
  labelId,
  value,
  options = [],
  onChange,
}) {
  const i18n = useI18n();
  const selectRef = useRef(null);
  const normalizedValue = value ?? "";
  const safeOptions =
    normalizedValue !== "" && !options.some(([key]) => key === normalizedValue)
      ? [[normalizedValue, String(normalizedValue)], ...options]
      : options;

  return (
    <Select
      ref={selectRef}
      className="kt-popup-language-select"
      value={normalizedValue}
      variant="standard"
      disableUnderline
      SelectDisplayProps={labelId ? { "aria-labelledby": labelId } : undefined}
      inputProps={labelId ? undefined : { "aria-label": ariaLabel }}
      renderValue={(selectedValue) => {
        const selectedName =
          safeOptions.find(([key]) => key === selectedValue)?.[1] ??
          selectedValue;
        const { primary, secondary } = splitLanguageName(
          selectedName,
          selectedValue,
          i18n
        );
        const displayName = secondary ? `${primary} - ${secondary}` : primary;
        return (
          <span className="kt-popup-language-value" title={displayName}>
            <span className="kt-popup-language-value__primary">{primary}</span>
          </span>
        );
      }}
      MenuProps={{
        container: () => selectRef.current?.closest(".kt-m3-root"),
        disableScrollLock: true,
        sx: { zIndex: 2147483647 },
        PaperProps: {
          className: "kt-popup-language-menu",
          elevation: 0,
        },
        MenuListProps: {
          dense: true,
        },
      }}
      onChange={onChange}
    >
      {safeOptions.map(([key, name]) => {
        const { primary, secondary } = splitLanguageName(name, key, i18n);
        return (
          <MenuItem key={key} value={key}>
            {secondary ? `${primary} - ${secondary}` : primary}
          </MenuItem>
        );
      })}
    </Select>
  );
}
