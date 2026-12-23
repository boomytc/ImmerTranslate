import Button from "@mui/material/Button";
import { Link as RouterLink } from "react-router-dom";
import { useI18n } from "../../hooks/I18n";
import { useSetting } from "../../hooks/Setting";
import { useRules } from "../../hooks/Rules";
import { configuredByokApis } from "../../libs/apiKey";

export default function OverviewHero() {
  const i18n = useI18n();
  const { setting } = useSetting();
  const { isLoading: rulesLoading = false } = useRules();
  const usableApis = configuredByokApis(setting?.transApis || []);
  const noUsableService = usableApis.length === 0;

  if (rulesLoading || !noUsableService) return null;

  return (
    <section
      className="kt-overview-strip kt-overview-strip--warn"
      role="status"
      aria-label={i18n("translate_service")}
    >
      <div className="kt-overview-strip__status">
        <span className="kt-overview-strip__title">
          {i18n("overview_setup_needed")}
        </span>
        <span className="kt-overview-strip__meta">
          {i18n("fab_no_keyed_provider")}
        </span>
      </div>
      <div className="kt-overview-strip__action">
        <Button
          component={RouterLink}
          to="/apis"
          size="small"
          variant="contained"
        >
          {i18n("overview_configure_services")}
        </Button>
      </div>
    </section>
  );
}
