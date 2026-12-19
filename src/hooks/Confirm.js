import {
  useState,
  useContext,
  createContext,
  useCallback,
  useEffect,
  useRef,
  useMemo,
} from "react";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Button from "@mui/material/Button";
import { useI18n } from "./I18n";

// 创建确认弹窗的全局 Context，用于在子组件中拉起确认弹窗并获取其点击结果
const ConfirmContext = createContext(null);

/**
 * 确认弹窗 Provider，用于为整个应用提供编程式的 Promise 弹窗机制
 */
export function ConfirmProvider({ children }) {
  // 控制当前弹窗的配置数据，为 null 时表示弹窗关闭
  const [dialogConfig, setDialogConfig] = useState(null);

  // 使用 ref 保存当前弹窗 Promise 的 resolve 回调函数，以便在点击确定/取消时触发
  const resolveRef = useRef(null);
  const i18n = useI18n();

  // 根据语言本地化函数，计算确认框的各种默认文字
  const translatedDefaults = useMemo(
    () => ({
      title: i18n("confirm_title", "Confirm"),
      message: i18n("confirm_message", "Are you sure you want to proceed?"),
      confirmText: i18n("confirm_action", "Confirm"),
      cancelText: i18n("cancel", "Cancel"),
    }),
    [i18n]
  );

  // 合并默认本地化翻译和外部自定义配置
  const confirm = useCallback(
    (config) => {
      return new Promise((resolve) => {
        // 若已有未决确认框，先以 false 结束旧 Promise，避免并发调用永久悬空。
        const previousResolve = resolveRef.current;
        if (previousResolve) {
          resolveRef.current = null;
          previousResolve(false);
        }
        setDialogConfig({
          tone: "default",
          ...translatedDefaults,
          ...config,
        });
        // 保存 resolve 句柄，等待用户交互触发
        resolveRef.current = resolve;
      });
    },
    [translatedDefaults]
  );

  // 处理关闭/取消操作；危险确认禁止点遮罩误关
  const handleClose = useCallback(
    (_event, reason) => {
      if (dialogConfig?.tone === "danger" && reason === "backdropClick") {
        return;
      }
      const resolve = resolveRef.current;
      resolveRef.current = null;
      if (resolve) {
        resolve(false);
      }
      setDialogConfig(null);
    },
    [dialogConfig?.tone]
  );

  // 处理确认操作
  const handleConfirm = useCallback(() => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    if (resolve) {
      resolve(true);
    }
    setDialogConfig(null);
  }, []);

  // 组件卸载时结算尚未完成的确认 Promise，防止调用方永久等待。
  useEffect(() => {
    return () => {
      const resolve = resolveRef.current;
      resolveRef.current = null;
      if (resolve) {
        resolve(false);
      }
    };
  }, []);

  const isDanger = dialogConfig?.tone === "danger";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <Dialog
        open={!!dialogConfig}
        onClose={handleClose}
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        PaperProps={{
          sx: {
            borderRadius: "var(--kt-radius-panel, 16px)",
            border: "1px solid var(--kt-linev)",
            backgroundImage: "none",
          },
        }}
      >
        {dialogConfig && (
          <>
            <DialogTitle id="confirm-dialog-title">
              {dialogConfig.title}
            </DialogTitle>
            <DialogContent>
              <DialogContentText
                id="confirm-dialog-description"
                sx={{ color: "var(--kt-onv)", whiteSpace: "pre-line" }}
              >
                {dialogConfig.message}
              </DialogContentText>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button
                variant="outlined"
                onClick={handleClose}
                autoFocus={isDanger}
              >
                {dialogConfig.cancelText}
              </Button>
              <Button
                variant="contained"
                color={isDanger ? "error" : "primary"}
                onClick={handleConfirm}
                autoFocus={!isDanger}
              >
                {dialogConfig.confirmText}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

// 导出 Hook，方便子组件直接通过 const confirm = useConfirm() 拉起对话框并 await 结果
export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error("useConfirm must be used within a ConfirmProvider");
  }
  return context;
}
