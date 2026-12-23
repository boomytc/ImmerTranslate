import { useMemo } from "react";
import M3Select from "../../components/M3Select";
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
  const normalizedValue = value ?? "";

  const { selectOptions, metaByValue } = useMemo(() => {
    const safeOptions =
      normalizedValue !== "" &&
      !options.some(([key]) => key === normalizedValue)
        ? [[normalizedValue, String(normalizedValue)], ...options]
        : options;

    const map = new Map();
    const mapped = safeOptions.map(([key, name]) => {
      const { primary, secondary } = splitLanguageName(name, key, i18n);
      const displayName = secondary ? `${primary} - ${secondary}` : primary;
      map.set(key, { primary, displayName });
      return {
        value: key,
        label: displayName,
        keywords: `${key} ${primary} ${secondary}`.trim(),
      };
    });

    return { selectOptions: mapped, metaByValue: map };
  }, [i18n, normalizedValue, options]);

  return (
    <M3Select
      compact
      searchable
      className="kt-popup-language-select"
      value={normalizedValue}
      options={selectOptions}
      ariaLabel={labelId ? undefined : ariaLabel}
      ariaLabelledBy={labelId}
      searchPlaceholder={i18n("search_placeholder")}
      emptyText={i18n("no_options_found")}
      menuMinWidth={200}
      renderValue={(selectedOption) => {
        const meta = selectedOption
          ? metaByValue.get(selectedOption.value)
          : null;
        const primary = meta?.primary ?? selectedOption?.label ?? "";
        const displayName = meta?.displayName ?? primary;
        return (
          <span className="kt-popup-language-value" title={displayName}>
            <span className="kt-popup-language-value__primary">{primary}</span>
          </span>
        );
      }}
      onChange={onChange}
    />
  );
}
