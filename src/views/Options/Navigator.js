import { useMemo } from "react";
import ApiRoundedIcon from "@mui/icons-material/ApiRounded";
import CloudSyncRoundedIcon from "@mui/icons-material/CloudSyncRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import PaletteRoundedIcon from "@mui/icons-material/PaletteRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SegmentRoundedIcon from "@mui/icons-material/SegmentRounded";
import SelectAllRoundedIcon from "@mui/icons-material/SelectAllRounded";
import SmartButtonRoundedIcon from "@mui/icons-material/SmartButtonRounded";
import SubtitlesRoundedIcon from "@mui/icons-material/SubtitlesRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { NavLink } from "react-router-dom";
import Logo from "../../components/Logo";
import { useI18n } from "../../hooks/I18n";
import DarkModeButton from "./DarkModeButton";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");

export default function Navigator({
  open,
  compact = false,
  onClose,
  onOpenCommandPalette,
}) {
  const i18n = useI18n();

  const visibleGroups = useMemo(
    () => [
      {
        id: "general",
        label: i18n("options_group_general"),
        items: [
          ["general", i18n("options_general"), "/", TuneRoundedIcon],
          ["fab", i18n("options_fab"), "/fab", SmartButtonRoundedIcon],
          ["styles", i18n("text_style"), "/styles", PaletteRoundedIcon],
        ],
      },
      {
        id: "translation",
        label: i18n("options_group_translation"),
        items: [
          [
            "apis",
            i18n("options_translation_services"),
            "/apis",
            ApiRoundedIcon,
          ],
          ["rules", i18n("options_site_rules"), "/rules", LanguageRoundedIcon],
          [
            "prompts",
            i18n("prompt_management"),
            "/prompts",
            DescriptionRoundedIcon,
          ],
          [
            "selection",
            i18n("options_selection_panel"),
            "/tranbox",
            SelectAllRoundedIcon,
          ],
          ["input", i18n("input_translate"), "/input", KeyboardRoundedIcon],
          [
            "hover",
            i18n("paragraph_translate"),
            "/mousehover",
            SegmentRoundedIcon,
          ],
          [
            "subtitle",
            i18n("subtitle_translate"),
            "/subtitle",
            SubtitlesRoundedIcon,
          ],
        ],
      },
      {
        id: "system",
        label: i18n("options_group_system"),
        items: [
          ["sync", i18n("options_data_sync"), "/sync", CloudSyncRoundedIcon],
          ["about", i18n("about"), "/about", InfoRoundedIcon],
        ],
      },
    ],
    [i18n]
  );

  return (
    <aside
      id="kt-options-navigation"
      className={`kt-options-sidebar ${open ? "kt-options-sidebar--open" : ""}`.trim()}
      role={compact ? "dialog" : undefined}
      aria-modal={compact && open ? "true" : undefined}
      aria-hidden={compact && !open ? "true" : undefined}
      inert={compact && !open ? "" : undefined}
      aria-labelledby={compact ? "kt-options-navigation-title" : undefined}
      tabIndex={compact ? -1 : undefined}
    >
      <div className="kt-options-brand-row">
        <NavLink
          to="/"
          end
          className="kt-options-brand"
          onClick={compact ? () => onClose?.(false) : undefined}
        >
          <Logo size={28} />
          <span
            id="kt-options-navigation-title"
            className="kt-options-brand__name"
          >
            {i18n("app_name")}
          </span>
        </NavLink>
        {compact ? (
          <button
            type="button"
            className="kt-options-sidebar__close"
            aria-label={i18n("options_close_navigation")}
            onClick={() => onClose?.(true)}
          >
            <CloseRoundedIcon />
          </button>
        ) : (
          <DarkModeButton />
        )}
      </div>
      <button
        type="button"
        className="kt-options-search kt-options-search-trigger"
        onClick={() => {
          if (compact) onClose?.(false);
          onOpenCommandPalette?.();
        }}
        aria-label={i18n("options_search")}
      >
        <SearchRoundedIcon aria-hidden="true" />
        <span className="kt-options-search-trigger__text">
          {i18n("options_search")}
        </span>
        <kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <nav className="kt-options-nav" aria-label={i18n("setting")}>
        {visibleGroups.map((group) => {
          const groupLabelId = group.label
            ? `kt-options-nav-group-${group.id}`
            : undefined;
          return (
            <div className="kt-options-nav__group" key={group.id}>
              {group.label && (
                <div
                  id={groupLabelId}
                  className="kt-options-nav__label"
                  role="presentation"
                >
                  {group.label}
                </div>
              )}
              <ul
                className="kt-options-nav__list"
                aria-labelledby={groupLabelId}
              >
                {group.items.map(([id, label, path, Icon]) => (
                  <li key={id}>
                    <NavLink
                      className="kt-options-nav__link"
                      to={path}
                      end={path === "/"}
                      onClick={compact ? () => onClose?.(false) : undefined}
                    >
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
