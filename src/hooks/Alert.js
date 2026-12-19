import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
} from "react";
import Snackbar from "@mui/material/Snackbar";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { useI18n } from "./I18n";

const SEVERITY_META = {
  success: { Icon: CheckCircleOutlineRoundedIcon, color: "var(--kt-grn)" },
  error: { Icon: ErrorOutlineRoundedIcon, color: "var(--kt-err)" },
  warning: { Icon: WarningAmberRoundedIcon, color: "var(--kt-warn)" },
  info: { Icon: InfoOutlinedIcon, color: "var(--kt-pri)" },
};

const AlertContext = createContext(null);

/**
 * Sonner 风格轻量浮卡提示 Provider。
 * 常规提示 2400ms 自动收起，错误与带操作提示保留更长并支持悬停暂停倒计时。
 */
export function AlertProvider({ children }) {
  const i18n = useI18n();
  const [state, setState] = useState({
    open: false,
    severity: "info",
    message: null,
    action: null,
    duration: 2400,
    id: 0,
  });

  const showAlert = useCallback((msg, type = "info", options = {}) => {
    const defaultDuration =
      options.action || type === "error" || type === "warning" ? 5000 : 2400;
    setState((prev) => ({
      open: true,
      severity: type,
      message: msg,
      action: options.action || null,
      duration: options.duration ?? defaultDuration,
      id: prev.id + 1,
    }));
  }, []);

  const handleClose = useCallback((_, reason) => {
    if (reason === "clickaway") return;
    setState((prev) => ({ ...prev, open: false }));
  }, []);

  const value = useMemo(
    () => ({
      error: (msg, options) => showAlert(msg, "error", options),
      warning: (msg, options) => showAlert(msg, "warning", options),
      info: (msg, options) => showAlert(msg, "info", options),
      success: (msg, options) => showAlert(msg, "success", options),
    }),
    [showAlert]
  );

  const meta = SEVERITY_META[state.severity] || SEVERITY_META.info;
  const StatusIcon = meta.Icon;

  return (
    <AlertContext.Provider value={value}>
      {children}
      <Snackbar
        key={state.id}
        open={state.open}
        autoHideDuration={state.duration}
        resumeHideDuration={1200}
        onClose={handleClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <div
          className="kt-sonner-toast"
          role={state.severity === "error" ? "alert" : "status"}
          style={{
            width: "min(340px, calc(100vw - 32px))",
            maxWidth: "calc(100vw - 32px)",
          }}
        >
          <StatusIcon
            aria-hidden="true"
            sx={{ fontSize: 18, flex: "none", color: meta.color }}
          />
          <span
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              wordBreak: "break-word",
              overflowWrap: "anywhere",
            }}
          >
            {state.message}
          </span>
          {state.action && (
            <Button
              size="small"
              variant="text"
              onClick={() => {
                state.action.onClick?.();
                setState((prev) => ({ ...prev, open: false }));
              }}
              sx={{ flex: "none", minWidth: "auto", px: 1, fontWeight: 600 }}
            >
              {state.action.label}
            </Button>
          )}
          <IconButton
            size="small"
            aria-label={i18n("close_label", "Close")}
            onClick={handleClose}
            sx={{ flex: "none", color: "var(--kt-onv)", p: 0.25 }}
          >
            <CloseRoundedIcon sx={{ fontSize: 16 }} />
          </IconButton>
          {state.duration > 0 && (
            <span
              className="kt-sonner-toast__track"
              aria-hidden="true"
              style={{
                background: `color-mix(in oklab, ${meta.color} 38%, transparent)`,
                animation: `kt-toast-countdown ${state.duration}ms linear forwards`,
              }}
            />
          )}
        </div>
      </Snackbar>
    </AlertContext.Provider>
  );
}

export function useAlert() {
  return useContext(AlertContext);
}
