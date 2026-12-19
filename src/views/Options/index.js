import {
  Routes,
  Route,
  HashRouter,
  Navigate,
  useLocation,
} from "react-router-dom";
import About from "./About";
import Rules from "./Rules";
import Setting from "./Setting";
import Layout from "./Layout";
import SyncSetting from "./SyncSetting";
import { SettingProvider } from "../../hooks/Setting";
import { useI18n } from "../../hooks/I18n";
import M3Theme from "../../hooks/M3Theme";
import ThemeProvider from "./OptionsTheme";
import { useEffect, useRef, useState } from "react";
import { AlertProvider } from "../../hooks/Alert";
import { ConfirmProvider } from "../../hooks/Confirm";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Stack from "@mui/material/Stack";
import Apis from "./Apis";
import Prompts from "./Prompts";
import InputSetting from "./InputSetting";
import Tranbox from "./Tranbox";
import MouseHoverSetting from "./MouseHover";
import SubtitleSetting from "./Subtitle";
import StylesSetting from "./StylesSetting";
import Welcome from "./Welcome";
import InteractionLock from "./InteractionLock";
import {
  createOptionsStartup,
  getRequiredOptionsSyncKeys,
  OPTIONS_SYNC_KEYS,
} from "./startup";

function SyncStatusBar({ open, onSkip }) {
  const i18n = useI18n();
  if (!open) return null;
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: (theme) => theme.zIndex.modal + 1,
        pointerEvents: "none",
      }}
    >
      <Box
        sx={{
          position: "relative",
          height: "2px",
          width: "100%",
          overflow: "hidden",
          bgcolor: "var(--kt-sf2)",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            insetBlock: 0,
            left: 0,
            width: "42%",
            bgcolor: "var(--kt-pri)",
            transformOrigin: "left center",
            animation:
              "kt-m3-sweep-x 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite",
            "@media (prefers-reduced-motion: reduce)": {
              animation: "none",
              width: "100%",
              opacity: 0.65,
            },
          }}
        />
      </Box>
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          pt: 1.25,
          px: 2,
        }}
      >
        <Box
          sx={{
            pointerEvents: "auto",
            display: "inline-flex",
            alignItems: "center",
            gap: 1.5,
            px: 1.75,
            py: 0.75,
            borderRadius: "999px",
            border: "1px solid var(--kt-linev)",
            bgcolor: "var(--kt-sf0)",
            color: "var(--kt-on)",
            fontSize: "var(--kt-text-sm, 13px)",
            boxShadow:
              "0 6px 20px color-mix(in oklab, var(--kt-on) 12%, transparent)",
          }}
        >
          <span className="kt-ai-pulse-dot" aria-hidden="true" />
          <span>{i18n("syncing_required_data")}</span>
          <Button
            size="small"
            variant="text"
            onClick={onSkip}
            sx={{ minWidth: "auto", px: 1, py: 0.25, fontWeight: 600 }}
          >
            {i18n("skip_sync")}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

function OptionsContent({
  pendingKeys,
  syncConfigured,
  skipped,
  onSkip,
  children,
}) {
  const { pathname } = useLocation();
  const [indicatorReady, setIndicatorReady] = useState(false);
  const syncing =
    syncConfigured &&
    !skipped &&
    getRequiredOptionsSyncKeys(pathname).some((key) =>
      pendingKeys.includes(key)
    );

  // 150ms 阈值避免快网或本地同步时闪现进度条
  useEffect(() => {
    if (!syncing) {
      setIndicatorReady(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setIndicatorReady(true), 150);
    return () => window.clearTimeout(timer);
  }, [syncing]);

  return (
    <>
      <InteractionLock locked={syncing}>{children}</InteractionLock>
      <SyncStatusBar open={syncing && indicatorReady} onSkip={onSkip} />
    </>
  );
}

export default function Options() {
  const [error, setError] = useState("");
  const [pendingKeys, setPendingKeys] = useState(OPTIONS_SYNC_KEYS);
  const [syncConfigured, setSyncConfigured] = useState(false);
  const [syncSkipped, setSyncSkipped] = useState(false);
  const startupRef = useRef(null);

  useEffect(() => {
    let active = true;
    // Reuse the work when StrictMode subscribes to this effect a second time.
    if (!startupRef.current) startupRef.current = createOptionsStartup();
    const reportError = (err) => {
      if (active) setError(err?.message || String(err));
    };

    startupRef.current.configured?.then(
      (configured) => {
        if (active) setSyncConfigured(Boolean(configured));
      },
      () => {}
    );

    Object.entries(startupRef.current.completed).forEach(([key, completed]) => {
      completed.then(() => {
        if (active) {
          setPendingKeys((pending) => pending.filter((item) => item !== key));
        }
      }, reportError);
    });

    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <M3Theme standaloneRoot>
        <Box
          sx={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 3,
          }}
        >
          <Stack spacing={2} sx={{ width: "min(560px, 100%)" }}>
            <Divider>
              <Link
                href={process.env.REACT_APP_HOMEPAGE}
                target="_blank"
                rel="noopener noreferrer"
              >{`${process.env.REACT_APP_NAME} ${process.env.REACT_APP_VERSION}`}</Link>
            </Divider>
            <Alert severity="error">{error}</Alert>
          </Stack>
        </Box>
      </M3Theme>
    );
  }

  return (
    <SettingProvider context="options">
      <ThemeProvider>
        <HashRouter>
          <OptionsContent
            pendingKeys={pendingKeys}
            syncConfigured={syncConfigured}
            skipped={syncSkipped}
            onSkip={() => setSyncSkipped(true)}
          >
            <AlertProvider>
              <ConfirmProvider>
                <Routes>
                  <Route path="/welcome" element={<Welcome />} />
                  <Route path="/" element={<Layout />}>
                    <Route index element={<Setting />} />
                    <Route path="rules" element={<Rules />} />
                    <Route path="styles" element={<StylesSetting />} />
                    <Route path="input" element={<InputSetting />} />
                    <Route path="tranbox" element={<Tranbox />} />
                    <Route path="mousehover" element={<MouseHoverSetting />} />
                    <Route path="subtitle" element={<SubtitleSetting />} />
                    <Route path="apis" element={<Apis />} />
                    <Route path="prompts" element={<Prompts />} />
                    <Route path="sync" element={<SyncSetting />} />
                    <Route path="about" element={<About />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </ConfirmProvider>
            </AlertProvider>
          </OptionsContent>
        </HashRouter>
      </ThemeProvider>
    </SettingProvider>
  );
}
