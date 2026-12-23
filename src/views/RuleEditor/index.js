import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  IconButton,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  Tooltip,
  Typography,
} from "@mui/material";
import LoadingButton from "@mui/lab/LoadingButton";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import RedoRoundedIcon from "@mui/icons-material/RedoRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AdsClickRoundedIcon from "@mui/icons-material/AdsClickRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import M3Theme from "../../hooks/M3Theme";
import { SettingProvider } from "../../hooks/Setting";
import { useI18n } from "../../hooks/I18n";
import { STOKEY_RULE_EDITOR_POSITION } from "../../config";
import { describeElement } from "../../libs/ruleEditorDom";
import {
  EMPTY_SELECTOR,
  SELECTOR_FIELDS,
  splitSelectorList,
} from "../../libs/selectorList";
import M3Select from "../../components/M3Select";
import FloatingPanel from "./FloatingPanel";
import { getEditorPortalContainer } from "./portal";
import usePanelPosition from "./usePanelPosition";
import usePanelViewport from "./usePanelViewport";

const selectorLabels = {
  selector: "target_selector",
  ignoreSelector: "ignore_selector",
  rootsSelector: "root_selector",
  keepSelector: "keep_selector",
  blockSelector: "block_selector",
};
const MAIN_WIDTH = 448;

const codeStyle = {
  fontFamily: "var(--kt-font-mono)",
  fontSize: "var(--kt-text-sm, 13px)",
  lineHeight: 1.55,
  overflowWrap: "anywhere",
  textTransform: "none",
  textAlign: "left",
};

const AUTOCOMPLETE_PAPER_SX = {
  overscrollBehavior: "contain",
  border: "1px solid",
  borderColor: "var(--kt-linev)",
  borderRadius: "var(--kt-radius-surface, 12px)",
  bgcolor: "var(--kt-sf0)",
  color: "var(--kt-on)",
  boxShadow: "var(--kt-shadow-menu)",
  WebkitBackdropFilter: "none",
  backdropFilter: "none",
};

const viewEnterSx = {
  "@media (prefers-reduced-motion: no-preference)": {
    animation: "kt-m3-rise var(--kt-dur, 150ms) var(--kt-ease, ease-out)",
  },
};

const listSurfaceSx = {
  margin: 0,
  padding: 0,
  listStyle: "none",
  borderRadius: "var(--kt-radius-surface, 12px)",
  bgcolor: "var(--kt-sf1)",
  overflow: "hidden",
};

const listRowSx = (selected = false) => ({
  display: "flex",
  alignItems: "center",
  borderBottom: "1px solid var(--kt-linev)",
  "&:last-child": { borderBottom: 0 },
  bgcolor: selected ? "var(--kt-pric)" : "transparent",
  color: selected ? "var(--kt-onpric)" : "var(--kt-on)",
  transition:
    "background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out), color var(--kt-dur, 150ms) var(--kt-ease, ease-out)",
  "@media (hover: hover)": {
    "&:hover": {
      bgcolor: selected ? "var(--kt-pric)" : "var(--kt-sf2)",
    },
  },
});

const rowActionSx = {
  width: "100%",
  minWidth: 0,
  display: "block",
  px: 1.5,
  py: 1,
  textAlign: "left",
  "&&.Mui-focusVisible": {
    outline: "none",
    boxShadow: "inset 0 0 0 2px var(--kt-pri)",
    "@media (forced-colors: active)": {
      outline: "2px solid Highlight",
      outlineOffset: "-2px",
    },
  },
};

const countMetaSx = (selected, invalid = false) => ({
  flex: "none",
  minWidth: 24,
  textAlign: "right",
  fontVariantNumeric: "tabular-nums",
  fontSize: "var(--kt-text-sm, 13px)",
  fontWeight: 500,
  lineHeight: 1.4,
  whiteSpace: "nowrap",
  color: invalid
    ? "var(--kt-err)"
    : selected
      ? "var(--kt-onpric)"
      : "var(--kt-onv)",
});

const skeletonBarSx = (
  width,
  height = 12,
  radius = "var(--kt-radius-sm, 6px)"
) => ({
  width,
  height,
  borderRadius: radius,
  bgcolor: "var(--kt-sf2)",
  flexShrink: 0,
});

function EditorTooltip({ title, getContainer, children }) {
  if (!title) return children;
  return (
    <Tooltip
      title={title}
      arrow
      placement="top"
      enterTouchDelay={0}
      slotProps={{
        popper: {
          container: getContainer,
          sx: { zIndex: 2147483647 },
        },
      }}
    >
      {children}
    </Tooltip>
  );
}

function FieldHelpTooltip({ title, label, getContainer }) {
  if (!title) return null;
  return (
    <EditorTooltip title={title} getContainer={getContainer}>
      <Box
        component="button"
        type="button"
        aria-label={label ? `${label}: ${title}` : title}
        onClick={(event) => event.stopPropagation()}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 20,
          height: 20,
          p: 0,
          border: 0,
          borderRadius: "50%",
          bgcolor: "transparent",
          color: "var(--kt-onv)",
          cursor: "help",
          flexShrink: 0,
          transition:
            "color var(--kt-dur, 150ms) var(--kt-ease, ease-out), background-color var(--kt-dur, 150ms) var(--kt-ease, ease-out)",
          "@media (hover: hover)": {
            "&:hover": {
              color: "var(--kt-on)",
              bgcolor: "var(--kt-sf2)",
            },
          },
          "&:focus-visible": {
            outline: "2px solid var(--kt-pri)",
            outlineOffset: 1,
          },
        }}
      >
        <HelpOutlineRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
      </Box>
    </EditorTooltip>
  );
}

function EditorSkeleton({ label }) {
  return (
    <Stack spacing={1.5} role="status" aria-label={label}>
      <Box
        sx={{
          height: 44,
          borderRadius: "var(--kt-radius-control, 10px)",
          bgcolor: "var(--kt-sf1)",
          px: 1.5,
          display: "flex",
          alignItems: "center",
        }}
      >
        <Box sx={skeletonBarSx("58%", 12)} />
      </Box>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 0.5, py: 0.75 }}
      >
        <Box sx={skeletonBarSx("42%", 13)} />
        <Box sx={skeletonBarSx(38, 22, 999)} />
      </Stack>
      <Box
        sx={{
          height: 36,
          p: 0.5,
          borderRadius: "var(--kt-radius-control, 10px)",
          bgcolor: "var(--kt-sf1)",
          display: "flex",
          gap: 0.75,
          alignItems: "center",
        }}
      >
        <Box
          sx={{
            flex: 1,
            height: 28,
            borderRadius: "8px",
            bgcolor: "var(--kt-sf0)",
          }}
        />
        <Box
          sx={{
            flex: 1,
            height: 28,
            borderRadius: "8px",
            bgcolor: "transparent",
          }}
        />
        <Box
          sx={{
            flex: 1,
            height: 28,
            borderRadius: "8px",
            bgcolor: "transparent",
          }}
        />
      </Box>
      <Stack direction="row" spacing={1}>
        <Box
          sx={{
            flex: 1,
            height: 36,
            borderRadius: "var(--kt-radius-control, 10px)",
            bgcolor: "var(--kt-sf1)",
          }}
        />
        <Box
          sx={{
            flex: 1,
            height: 36,
            borderRadius: "var(--kt-radius-control, 10px)",
            bgcolor: "var(--kt-sf1)",
          }}
        />
      </Stack>
      <Box sx={listSurfaceSx}>
        {[0, 1, 2].map((index) => (
          <Stack
            key={index}
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            spacing={2}
            sx={{
              px: 1.5,
              py: 1.25,
              borderBottom: index < 2 ? "1px solid var(--kt-linev)" : 0,
            }}
          >
            <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={skeletonBarSx(index === 1 ? "72%" : "56%", 13)} />
              <Box sx={skeletonBarSx("32%", 10)} />
            </Stack>
            <Box sx={skeletonBarSx(24, 13)} />
          </Stack>
        ))}
      </Box>
    </Stack>
  );
}

function Notice({ session, state, t }) {
  if (!state.notice || state.notice === "saved") return null;
  return (
    <Alert severity="info" onClose={() => session.emit({ notice: "" })}>
      {t(state.notice)}
      {state.notice === "removed-coverage" && state.removedCoverageSelector && (
        <Button
          size="small"
          disabled={state.saving || state.loading}
          onClick={() =>
            session.updateDraft({
              ignoreSelector: [
                ...new Set([
                  ...session.list("ignoreSelector"),
                  ...splitSelectorList(state.removedCoverageSelector),
                ]),
              ].join(", "),
            })
          }
          sx={{ ml: 0.75 }}
        >
          {t("exclude")}
        </Button>
      )}
    </Alert>
  );
}

function InspectorView({
  session,
  state,
  t,
  groupLabel,
  selectorInputRef,
  getPortalContainer,
}) {
  const hierarchyLabelId = useId();
  const selectorInputId = useId();
  const busy = state.saving || state.loading;

  const ancestorOptions = useMemo(
    () =>
      state.ancestors.map((element, index) => ({
        value: index,
        label: describeElement(element),
      })),
    [state.ancestors]
  );

  const selectedAncestorIndex = state.ancestors.indexOf(state.selected);
  const viewTitle = t(
    state.editing
      ? "editSelector"
      : state.selected
        ? "inspectElement"
        : "manualAdd"
  );

  const formatMatchCount = (candidate, selected) => {
    if (selected && state.matchIndex) {
      return t("matchProgress")
        .replace("{current}", String(state.matchIndex))
        .replace("{total}", String(candidate.count));
    }
    return candidate.count;
  };

  return (
    <Stack
      key="inspector"
      component="section"
      aria-label={viewTitle}
      spacing={1.5}
      sx={viewEnterSx}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
      >
        <Button
          size="small"
          variant="text"
          startIcon={<ArrowBackRoundedIcon fontSize="small" />}
          disabled={state.saving}
          onClick={() => session.closeInspector()}
          sx={{
            ml: -1,
            px: 1,
            color: "var(--kt-on)",
            fontWeight: 500,
          }}
        >
          {t("backToList")}
        </Button>
        <Typography
          variant="caption"
          noWrap
          sx={{ color: "var(--kt-onv)", fontWeight: 500 }}
        >
          {groupLabel}
        </Typography>
      </Stack>

      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 600 }}>
        {viewTitle}
      </Typography>

      {!!state.ancestors.length && (
        <Stack spacing={0.75}>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Typography
              id={hierarchyLabelId}
              variant="caption"
              sx={{ color: "var(--kt-onv)", fontWeight: 500 }}
            >
              {t("element")}
            </Typography>
            <FieldHelpTooltip
              title={t("navigateHelp")}
              label={t("navigateHelpLabel")}
              getContainer={getPortalContainer}
            />
          </Stack>
          <M3Select
            ariaLabelledBy={hierarchyLabelId}
            ariaLabel={t("element")}
            value={selectedAncestorIndex >= 0 ? selectedAncestorIndex : ""}
            disabled={busy}
            options={ancestorOptions}
            onChange={(nextIndex) => {
              const target = state.ancestors[Number(nextIndex)];
              if (target) session.selectElement(target);
            }}
          />
        </Stack>
      )}

      <Stack spacing={0.75}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
        >
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Typography
              component="label"
              htmlFor={selectorInputId}
              variant="caption"
              sx={{ color: "var(--kt-onv)", fontWeight: 500 }}
            >
              {t("selector")}
            </Typography>
            <FieldHelpTooltip
              title={t("selectorHelp")}
              label={t("selectorHelpLabel")}
              getContainer={getPortalContainer}
            />
          </Stack>
          {!state.selected && state.input.trim() && !state.validation && (
            <Typography component="span" sx={countMetaSx(false)}>
              {state.matches.length}
            </Typography>
          )}
        </Stack>
        <TextField
          id={selectorInputId}
          inputRef={selectorInputRef}
          hiddenLabel
          variant="filled"
          multiline
          minRows={2}
          maxRows={4}
          size="small"
          disabled={busy}
          value={state.input}
          error={!!state.validation}
          helperText={state.validation ? t(state.validation) : undefined}
          onChange={(event) => session.setInput(event.target.value)}
          inputProps={{
            spellCheck: false,
            style: codeStyle,
            "aria-label": t("selector"),
          }}
        />
      </Stack>

      {!!state.candidates.length && (
        <Stack spacing={0.75}>
          <Typography
            variant="caption"
            sx={{ color: "var(--kt-onv)", fontWeight: 500 }}
          >
            {t("candidates")}
          </Typography>
          <Box component="ul" sx={listSurfaceSx}>
            {state.candidates.map((candidate) => {
              const selected = state.input === candidate.selector;
              return (
                <Box
                  component="li"
                  key={candidate.selector}
                  sx={listRowSx(selected)}
                >
                  <ButtonBase
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() => {
                      session.setInput(candidate.selector);
                      session.refresh();
                    }}
                    sx={rowActionSx}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      gap={1}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          color: selected
                            ? "var(--kt-onpric)"
                            : "var(--kt-onv)",
                          fontWeight: 500,
                        }}
                      >
                        {t(candidate.kind)}
                      </Typography>
                      <Typography
                        component="span"
                        aria-live={selected ? "polite" : "off"}
                        sx={countMetaSx(selected)}
                      >
                        {formatMatchCount(candidate, selected)}
                      </Typography>
                    </Stack>
                    <Typography
                      component="code"
                      sx={{ ...codeStyle, display: "block", mt: 0.5 }}
                    >
                      {candidate.selector}
                    </Typography>
                    {candidate.fragile && (
                      <Typography
                        variant="caption"
                        component="div"
                        sx={{
                          mt: 0.5,
                          color: selected
                            ? "var(--kt-onpric)"
                            : "var(--kt-warn)",
                          fontWeight: 500,
                        }}
                      >
                        {t("fragile")}
                      </Typography>
                    )}
                  </ButtonBase>
                </Box>
              );
            })}
          </Box>
        </Stack>
      )}
    </Stack>
  );
}

function UnsavedConfirmBar({ session, state, t, busy }) {
  const isReload = state.confirmAction === "reload";
  return (
    <Stack
      role="region"
      aria-label={t("unsaved")}
      spacing={1}
      sx={{
        p: 1.25,
        borderRadius: "var(--kt-radius-surface, 12px)",
        bgcolor: "var(--kt-sf1)",
      }}
    >
      <Stack spacing={0.25}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          {t("unsaved")}
        </Typography>
        <Typography variant="caption" sx={{ color: "var(--kt-onv)" }}>
          {t(isReload ? "unsavedReloadHelp" : "unsavedExitHelp")}
        </Typography>
      </Stack>
      {(state.patternError || state.error) && (
        <Alert severity="error">{t(state.patternError || state.error)}</Alert>
      )}
      <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
        <LoadingButton
          size="small"
          variant="contained"
          loading={state.saving}
          loadingPosition="start"
          loadingIndicator={
            <CircularProgress
              size={14}
              color="inherit"
              aria-label={t("saving")}
            />
          }
          disabled={busy}
          onClick={() => session.confirmAction(true)}
          startIcon={<SaveRoundedIcon fontSize="small" />}
        >
          {t("save")}
        </LoadingButton>
        <Button
          size="small"
          variant="outlined"
          color="error"
          disabled={state.saving}
          onClick={() => session.confirmAction(false)}
        >
          {t(isReload ? "discardReload" : "discardExit")}
        </Button>
        <Button
          size="small"
          variant="text"
          disabled={state.saving}
          onClick={() => session.emit({ confirmAction: "" })}
        >
          {t("continueEditing")}
        </Button>
      </Stack>
    </Stack>
  );
}

function Editor({ session }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const patternField = useRef(null);
  const selectorInputRef = useRef(null);
  const [notificationHost, setNotificationHost] = useState(null);
  const i18n = useI18n();
  const t = (key) => i18n(`rule_editor_${key}`, key);
  const viewport = usePanelViewport();
  const mainPosition = usePanelPosition(STOKEY_RULE_EDITOR_POSITION);
  const position = mainPosition.position || {
    x: viewport.x + viewport.w - MAIN_WIDTH - 12,
    y: viewport.y + 24,
  };
  const rule = state.context?.effective;
  const isInitialLoading = mainPosition.isLoading || (state.loading && !rule);
  const busy = state.loading || state.saving || mainPosition.isLoading;
  const inInspector = Boolean(
    rule && state.inspectorOpen && !state.picking && !state.translated
  );

  const getPortalContainer = useCallback(
    () => getEditorPortalContainer(notificationHost || patternField.current),
    [notificationHost]
  );

  useEffect(() => {
    if (inInspector && !state.selected) {
      selectorInputRef.current?.focus();
    }
  }, [inInspector, state.selected]);

  const activeGroupLabel = i18n(selectorLabels[state.field]);

  const actionButtons = (
    <Stack direction="row" gap={1} sx={{ width: "100%" }}>
      <Button
        variant="outlined"
        color="primary"
        startIcon={<AdsClickRoundedIcon />}
        aria-pressed={!!state.picking}
        disabled={busy}
        onClick={() => session.pick()}
        sx={{
          flex: 1,
          minWidth: 0,
          ...(state.picking
            ? {
                bgcolor: "var(--kt-pric)",
                borderColor: "var(--kt-pri)",
                color: "var(--kt-onpric)",
                "@media (hover: hover)": {
                  "&:hover": {
                    bgcolor: "var(--kt-pric)",
                    borderColor: "var(--kt-pri)",
                  },
                },
              }
            : {}),
        }}
      >
        {t("pick")}
      </Button>
      <Button
        variant="outlined"
        startIcon={<AddRoundedIcon />}
        disabled={busy}
        onClick={() => session.add()}
        sx={{ flex: 1, minWidth: 0 }}
      >
        {t("manualAdd")}
      </Button>
    </Stack>
  );

  const renderFooter = () => {
    if (state.confirmAction) {
      return (
        <UnsavedConfirmBar session={session} state={state} t={t} busy={busy} />
      );
    }

    if (inInspector) {
      return (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              disabled={state.saving}
              onClick={() => session.closeInspector()}
              sx={{ flex: 1, minHeight: 38 }}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="contained"
              color="primary"
              disabled={busy || !state.input.trim() || !!state.validation}
              onClick={() => session.commitInput()}
              sx={{ flex: 1.5, minHeight: 38 }}
            >
              {t(state.editing ? "update" : "add")}
            </Button>
          </Stack>
          {state.error && (
            <Alert
              severity="error"
              sx={{ "& .MuiAlert-action": { alignItems: "center" } }}
              action={
                <Button
                  size="small"
                  sx={{ whiteSpace: "nowrap" }}
                  disabled={busy}
                  onClick={() => session.requestAction("reload")}
                >
                  {t("reload")}
                </Button>
              }
            >
              {t(state.error)}
            </Alert>
          )}
          {!state.error && <Notice {...{ session, state, t }} />}
        </Stack>
      );
    }

    return (
      <Stack spacing={1}>
        {rule && (
          <Stack
            component="section"
            aria-label={t("pagePreview")}
            direction="row"
            spacing={1}
            sx={{
              width: "100%",
              minWidth: 0,
              "& .MuiToggleButton-root": {
                flex: 1,
                minWidth: 0,
                minHeight: 36,
                px: 1.25,
                py: 0.5,
                border: "1px solid var(--kt-line)",
                borderRadius: "var(--kt-radius-control, 10px)",
                bgcolor: "var(--kt-sf0)",
                color: "var(--kt-on)",
                fontSize: "var(--kt-text-sm, 13px)",
                fontWeight: 500,
                lineHeight: 1.3,
                whiteSpace: "nowrap",
                textTransform: "none",
                "&:first-of-type": { flex: 1.25 },
                "@media (hover: hover)": {
                  "&:hover": {
                    bgcolor: "var(--kt-sf1)",
                    borderColor: "var(--kt-on)",
                  },
                },
                "&.Mui-disabled": { borderColor: "var(--kt-linev)" },
                "&.Mui-selected": {
                  bgcolor: "var(--kt-pric)",
                  borderColor: "var(--kt-pri)",
                  color: "var(--kt-onpric)",
                },
                "&.Mui-selected:hover": {
                  bgcolor: "var(--kt-pric)",
                  borderColor: "var(--kt-pri)",
                },
              },
            }}
          >
            <ToggleButton
              value="scope"
              size="small"
              color="primary"
              selected={!!state.whole}
              disabled={busy}
              title={t("pagePreviewHelp")}
              onClick={() => session.showWhole()}
            >
              {t("whole")}
            </ToggleButton>
            <ToggleButton
              value="translation"
              size="small"
              color="primary"
              selected={!!state.translated}
              disabled={busy}
              onClick={() => session.showTranslation(!state.translated)}
            >
              {t(state.translated ? "original" : "translation")}
            </ToggleButton>
          </Stack>
        )}
        <LoadingButton
          variant="contained"
          fullWidth
          loading={state.saving}
          loadingPosition="start"
          loadingIndicator={
            <CircularProgress
              size={16}
              color="inherit"
              aria-label={t("saving")}
            />
          }
          disabled={busy || !state.canSave}
          aria-label={t("save")}
          aria-busy={state.saving}
          title={state.dirty ? t("unsaved") : undefined}
          onClick={() => session.save()}
          startIcon={<SaveRoundedIcon />}
          sx={{ minHeight: 38 }}
        >
          {t("save")}
        </LoadingButton>
        {state.error && (
          <Alert
            severity="error"
            sx={{ "& .MuiAlert-action": { alignItems: "center" } }}
            action={
              <Button
                size="small"
                sx={{ whiteSpace: "nowrap" }}
                disabled={busy}
                onClick={() => session.requestAction("reload")}
              >
                {t("reload")}
              </Button>
            }
          >
            {t(state.error)}
          </Alert>
        )}
        {!state.error && <Notice {...{ session, state, t }} />}
      </Stack>
    );
  };

  return (
    <>
      <FloatingPanel
        title={t("title")}
        moveLabel={t("move")}
        position={position}
        onMove={mainPosition.onMove}
        onMoveEnd={mainPosition.onMoveEnd}
        width={MAIN_WIDTH}
        viewport={viewport}
        scrollResetKey={inInspector ? "inspector" : "list"}
        notificationContainer={notificationHost}
        notification={
          notificationHost && (
            <Snackbar
              open={
                state.notice === "saved" && !state.error && !state.confirmAction
              }
              autoHideDuration={5000}
              onClose={(_, reason) => {
                if (reason !== "clickaway") session.emit({ notice: "" });
              }}
              sx={{
                "&&": {
                  position: "static",
                  transform: "none",
                  width: "100%",
                  minWidth: 0,
                },
                pointerEvents: "auto",
              }}
            >
              <Alert
                severity="success"
                onClose={() => session.emit({ notice: "" })}
                sx={{
                  width: "100%",
                  minWidth: 0,
                  boxShadow: "var(--kt-shadow-menu)",
                  overflowWrap: "anywhere",
                }}
              >
                {t("saved")}
              </Alert>
            </Snackbar>
          )
        }
        bodySx={{
          display: "flex",
          flexDirection: "column",
          p: viewport.h < 780 ? 1.5 : 2,
        }}
        actions={
          <Stack direction="row" sx={{ flexShrink: 0 }}>
            <IconButton
              size="small"
              title={t("undo")}
              aria-label={t("undo")}
              disabled={busy || !state.undo}
              onClick={() => session.history()}
            >
              <UndoRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              title={t("redo")}
              aria-label={t("redo")}
              disabled={busy || !state.redo}
              onClick={() => session.history(true)}
            >
              <RedoRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              title={t("exit")}
              aria-label={t("exit")}
              disabled={state.saving}
              onClick={() => session.requestAction("exit")}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        }
        footer={renderFooter()}
      >
        {isInitialLoading ? (
          <EditorSkeleton label={t("loading")} />
        ) : inInspector ? (
          <InspectorView
            session={session}
            state={state}
            t={t}
            groupLabel={activeGroupLabel}
            selectorInputRef={selectorInputRef}
            getPortalContainer={getPortalContainer}
          />
        ) : (
          <Stack key="list" spacing={1.5} sx={viewEnterSx}>
            <Autocomplete
              ref={patternField}
              freeSolo
              forcePopupIcon
              slotProps={{
                popper: {
                  container: getPortalContainer,
                  sx: {
                    zIndex: 2147483647,
                    "& .MuiAutocomplete-paper": {
                      ...AUTOCOMPLETE_PAPER_SX,
                      mt: 0.5,
                    },
                    "& .MuiAutocomplete-option": {
                      minHeight: 36,
                      borderRadius: "var(--kt-radius-sm, 6px)",
                      fontFamily: "var(--kt-font-sans)",
                      fontSize: "var(--kt-text-body, 14px)",
                      fontWeight: 500,
                      "&.Mui-focused": { bgcolor: "var(--kt-sf1)" },
                      '&[aria-selected="true"]': {
                        bgcolor: "var(--kt-pric)",
                        color: "var(--kt-onpric)",
                        fontWeight: 500,
                      },
                      '&[aria-selected="true"].Mui-focused': {
                        bgcolor: "var(--kt-pric)",
                      },
                    },
                  },
                },
              }}
              ListboxProps={{
                style: {
                  overscrollBehavior: "contain",
                  fontFamily: "var(--kt-font-sans)",
                  fontSize: "var(--kt-text-body, 14px)",
                  padding: 4,
                },
              }}
              disabled={busy}
              options={state.domainOptions || []}
              value={state.pattern || ""}
              inputValue={state.pattern || ""}
              onInputChange={(_, value, reason) => {
                if (reason === "input" || reason === "clear")
                  session.setPattern(value);
              }}
              onChange={(_, value) => {
                session.setPattern(value || "");
                session.commitPattern();
              }}
              onBlur={() => session.commitPattern()}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={i18n("pattern")}
                  variant="filled"
                  size="small"
                  error={!!state.patternError}
                  helperText={
                    state.patternError ? t(state.patternError) : undefined
                  }
                  inputProps={{
                    ...params.inputProps,
                    spellCheck: false,
                    style: codeStyle,
                  }}
                />
              )}
            />
            {rule && (
              <>
                <Stack
                  component="label"
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  gap={2}
                  sx={{
                    px: 1.5,
                    py: 0.875,
                    minHeight: 42,
                    borderRadius: "var(--kt-radius-surface, 12px)",
                    bgcolor: "var(--kt-sf1)",
                    cursor: "pointer",
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {i18n("auto_scan_page")}
                  </Typography>
                  <Switch
                    disabled={busy}
                    checked={rule.autoScan === "true"}
                    inputProps={{ "aria-label": i18n("auto_scan_page") }}
                    onChange={(event) =>
                      session.updateDraft({
                        autoScan: String(event.target.checked),
                      })
                    }
                    sx={{ flexShrink: 0 }}
                  />
                </Stack>
                {(rule.scanAll === "true" || rule.isPlainText === "true") && (
                  <Alert severity="warning">{t("scanAll")}</Alert>
                )}
                <Stack
                  component="section"
                  aria-label={t("currentGroup")}
                  spacing={1.25}
                  sx={{ minWidth: 0 }}
                >
                  <Tabs
                    value={state.field}
                    onChange={(_, value) => session.setField(value)}
                    variant="scrollable"
                    scrollButtons="auto"
                    aria-label={t("currentGroup")}
                    sx={{
                      minHeight: 36,
                      "& .MuiTabs-flexContainer": {
                        gap: 0.25,
                      },
                      "& .MuiTab-root": {
                        px: 1.25,
                        fontFamily: "var(--kt-font-sans)",
                        fontSize: "var(--kt-text-sm, 13px)",
                        fontWeight: 500,
                        "&.Mui-selected": {
                          fontWeight: 500,
                        },
                      },
                      "& .MuiTabScrollButton-root": {
                        width: 24,
                        borderRadius: "var(--kt-radius-sm, 6px)",
                        color: "var(--kt-onv)",
                      },
                      "& .MuiTabScrollButton-root.Mui-disabled": {
                        opacity: 0.28,
                      },
                    }}
                  >
                    {SELECTOR_FIELDS.map((field) => (
                      <Tab
                        key={field}
                        value={field}
                        disabled={busy}
                        label={i18n(selectorLabels[field])}
                      />
                    ))}
                  </Tabs>
                  {state.picking && (
                    <Alert severity="info" onClose={() => session.cancelPick()}>
                      {t("picking")}
                    </Alert>
                  )}
                  {state.entries.length === 0 ? (
                    <Stack
                      spacing={1.5}
                      alignItems="center"
                      aria-label={t("entries")}
                      sx={{
                        p: 2,
                        borderRadius: "var(--kt-radius-surface, 12px)",
                        bgcolor: "var(--kt-sf1)",
                        textAlign: "center",
                      }}
                    >
                      <Typography
                        variant="body2"
                        sx={{ color: "var(--kt-onv)" }}
                      >
                        {t("empty")}
                      </Typography>
                      {actionButtons}
                    </Stack>
                  ) : (
                    <>
                      {actionButtons}
                      <Box
                        component="ul"
                        aria-label={t("entries")}
                        sx={listSurfaceSx}
                      >
                        {state.entries.map((entry) => (
                          <Box
                            component="li"
                            key={entry.selector}
                            onMouseEnter={() => session.hover(entry.selector)}
                            onMouseLeave={() => session.refresh()}
                            sx={listRowSx(false)}
                          >
                            <ButtonBase
                              disabled={busy}
                              aria-label={entry.selector}
                              onClick={() => session.edit(entry.selector)}
                              sx={{
                                ...rowActionSx,
                                flex: 1,
                                py: 0.875,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 1,
                              }}
                            >
                              <Box sx={{ minWidth: 0, flex: 1 }}>
                                <Typography
                                  component="code"
                                  sx={{
                                    ...codeStyle,
                                    display: "block",
                                  }}
                                >
                                  {entry.selector}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  component="div"
                                  sx={{
                                    mt: 0.25,
                                    color: "var(--kt-onv)",
                                  }}
                                >
                                  {t(entry.source)}
                                </Typography>
                              </Box>
                              <Stack
                                direction="row"
                                alignItems="center"
                                spacing={0.25}
                                sx={{ flexShrink: 0 }}
                              >
                                <Typography
                                  component="span"
                                  sx={countMetaSx(false, entry.invalid)}
                                >
                                  {entry.invalid ? "!" : entry.count}
                                </Typography>
                                <ChevronRightRoundedIcon
                                  sx={{
                                    fontSize: 18,
                                    color: "var(--kt-onv)",
                                  }}
                                  aria-hidden="true"
                                />
                              </Stack>
                            </ButtonBase>
                            <IconButton
                              size="small"
                              title={t("delete")}
                              aria-label={`${t("delete")}: ${entry.selector}`}
                              disabled={busy}
                              onClick={() => session.remove(entry.selector)}
                              sx={{
                                mr: 0.75,
                                flexShrink: 0,
                                color: "var(--kt-onv)",
                              }}
                            >
                              <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        ))}
                      </Box>
                    </>
                  )}
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    gap={1}
                    sx={{ pt: 0.25 }}
                  >
                    <EditorTooltip
                      title={t("restoreDefaultHelp")}
                      getContainer={getPortalContainer}
                    >
                      <span>
                        <Button
                          size="small"
                          variant="text"
                          disabled={busy}
                          onClick={() =>
                            session.updateDraft({ [state.field]: "" })
                          }
                        >
                          {t("restoreDefault")}
                        </Button>
                      </span>
                    </EditorTooltip>
                    <EditorTooltip
                      title={t("clearGroupHelp")}
                      getContainer={getPortalContainer}
                    >
                      <span>
                        <Button
                          size="small"
                          variant="text"
                          color="error"
                          disabled={busy}
                          onClick={() =>
                            session.updateDraft({
                              [state.field]: EMPTY_SELECTOR,
                            })
                          }
                        >
                          {t("clearGroup")}
                        </Button>
                      </span>
                    </EditorTooltip>
                  </Stack>
                </Stack>
              </>
            )}
          </Stack>
        )}
      </FloatingPanel>
      <Box ref={setNotificationHost} />
    </>
  );
}

export default function RuleEditor(props) {
  return (
    <SettingProvider context="ruleEditor">
      <M3Theme isolateRem>
        <Editor {...props} />
      </M3Theme>
    </SettingProvider>
  );
}
