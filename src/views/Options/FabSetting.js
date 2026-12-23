import Box from "@mui/material/Box";
import ExpandInFlow from "../../components/ExpandInFlow";
import { normalizeFabConfig, splitFabSites } from "../../config/fab";
import { useFab } from "../../hooks/Fab";
import { useI18n } from "../../hooks/I18n";
import DomainChipInput from "./DomainChipInput";
import FabAppearanceSetting from "./FabAppearanceSetting";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSwitch,
} from "./SettingsCard";

/**
 * 独立悬浮按钮设置页 (/fab)
 */
export default function FabSetting() {
  const i18n = useI18n();
  const { fab, updateFab } = useFab();
  const {
    isHide,
    hiddenSites,
    shownSites,
    halfHide,
    fabClickAction = 0,
  } = normalizeFabConfig(fab);

  // 全局关闭且未配置“仅在指定网站显示”名单时，折叠隐藏不适用的行为与外观工作台。
  const hasActiveFab = !isHide || splitFabSites(shownSites).length > 0;
  const siteListLabel = i18n(isHide ? "fab_shown_sites" : "fab_hidden_sites");
  const siteListTooltip = i18n(
    isHide ? "fab_shown_sites_helper" : "fab_hidden_sites_helper"
  );

  return (
    <Box>
      <SettingsSection data-setting-id="fab">
        <SettingsCard>
          <SettingsRow label={i18n("hide_fab_button")}>
            <SettingsSwitch
              checked={!isHide}
              label={i18n("hide_fab_button")}
              onChange={(checked) => updateFab({ isHide: !checked })}
            />
          </SettingsRow>
          <SettingsRow stacked label={siteListLabel} tooltip={siteListTooltip}>
            <DomainChipInput
              ariaLabel={siteListLabel}
              value={isHide ? shownSites : hiddenSites}
              onChange={(nextValue) =>
                updateFab(
                  isHide
                    ? { shownSites: nextValue }
                    : { hiddenSites: nextValue }
                )
              }
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <ExpandInFlow open={hasActiveFab}>
        <Box>
          <SettingsSection title={i18n("fab_behavior")}>
            <SettingsCard>
              <SettingsRow label={i18n("fab_click_action")}>
                <SettingsSegmented
                  value={fabClickAction}
                  label={i18n("fab_click_action")}
                  onChange={(value) => updateFab({ fabClickAction: value })}
                  items={[
                    { value: 0, label: i18n("fab_click_menu") },
                    { value: 1, label: i18n("fab_click_translate") },
                  ]}
                />
              </SettingsRow>
              <SettingsRow
                label={i18n("fab_half_hide")}
                tooltip={i18n("fab_half_hide_helper")}
              >
                <SettingsSwitch
                  checked={Boolean(halfHide)}
                  label={i18n("fab_half_hide")}
                  onChange={(checked) => updateFab({ halfHide: checked })}
                />
              </SettingsRow>
            </SettingsCard>
          </SettingsSection>

          <SettingsSection title={i18n("fab_appearance")}>
            <FabAppearanceSetting fab={fab} onChange={updateFab} />
          </SettingsSection>
        </Box>
      </ExpandInFlow>
    </Box>
  );
}
