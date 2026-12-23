import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  MenuItem,
  Snackbar,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  Typography,
} from "@mui/material";
import LoadingButton from "@mui/lab/LoadingButton";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import RedoRoundedIcon from "@mui/icons-material/RedoRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AdsClickRoundedIcon from "@mui/icons-material/AdsClickRounded";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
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
import FloatingPanel from "./FloatingPanel";
import EditorSelect, { EDITOR_MENU_PAPER_SX } from "./EditorSelect";
import { getEditorPortalContainer } from "./portal";
import usePanelPosition from "./usePanelPosition";
import usePanelViewport from "./usePanelViewport";
import ExpandInFlow from "../../components/ExpandInFlow";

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

const flatListSx = {
  margin: 0,
  padding: 0,
  listStyle: "none",
  borderTop: "1px solid var(--kt-linev)",
  borderBottom: "1px solid var(--kt-linev)",
};

const flatRowSx = (selected) => ({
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
      bgcolor: selected ? "var(--kt-pric)" : "var(--kt-sf1)",
    },
  },
});

const rowActionSx = {
  width: "100%",
  minWidth: 0,
  display: "block",
  px: 1.25,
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
  fontWeight: 600,
  lineHeight: 1.4,
  whiteSpace: "nowrap",
  color: invalid
    ? "var(--kt-err)"
    : selected
      ? "var(--kt-onpric)"
      : "var(--kt-onv)",
});

function CandidateList({ session, state, t }) {
  const busy = state.saving || state.loading;
  return (
    <Stack spacing={1.25}>
      {!!state.ancestors.length && (
        <EditorSelect
          label={t("element")}
          value={state.ancestors.indexOf(state.selected)}
          disabled={busy}
          onChange={(event) =>
            session.selectElement(state.ancestors[Number(event.target.value)])
          }
        >
          {state.ancestors.map((element, index) => (
            <MenuItem key={index} value={index}>
              {describeElement(element)}
            </MenuItem>
          ))}
        </EditorSelect>
      )}
      {!!state.candidates.length && (
        <Typography variant="caption" color="text.secondary">
          {t("navigateHelp")}
        </Typography>
      )}
      {!!state.candidates.length && (
        <Box component="ul" sx={flatListSx}>
          {state.candidates.map((candidate) => {
            const selected = state.input === candidate.selector;
            return (
              <Box
                component="li"
                key={candidate.selector}
                sx={flatRowSx(selected)}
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
                        color: selected ? "var(--kt-onpric)" : "var(--kt-onv)",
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
                      {selected && state.matchIndex
                        ? `${state.matchIndex} / ${candidate.count}`
                        : candidate.count}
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
                        color: selected ? "var(--kt-onpric)" : "var(--kt-warn)",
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
      )}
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
        >
          {t("exclude")}
        </Button>
      )}
    </Alert>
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
  const busy = state.loading || state.saving;
  const inspectorVisible =
    state.inspectorOpen && !state.picking && !state.translated;
  useEffect(() => {
    if (inspectorVisible && !state.selected) {
      selectorInputRef.current?.focus();
    }
  }, [inspectorVisible, state.selected]);
  if (mainPosition.isLoading) return null;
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
        footer={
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
        }
      >
        <Stack
          spacing={1.5}
          sx={{
            minHeight: 0,
            "& > :not(section)": { flexShrink: 0 },
          }}
        >
          <Autocomplete
            ref={patternField}
            freeSolo
            forcePopupIcon
            slotProps={{
              popper: {
                container: () => getEditorPortalContainer(patternField.current),
                sx: {
                  zIndex: 2147483647,
                  "& .MuiAutocomplete-paper": {
                    ...EDITOR_MENU_PAPER_SX,
                    mt: 0.5,
                  },
                  "& .MuiAutocomplete-option": {
                    minHeight: 36,
                    borderRadius: "var(--kt-radius-sm, 6px)",
                    fontSize: "var(--kt-text-body, 14px)",
                    fontWeight: 500,
                    "&.Mui-focused": { bgcolor: "var(--kt-sf1)" },
                    '&[aria-selected="true"]': {
                      bgcolor: "var(--kt-pric)",
                      color: "var(--kt-onpric)",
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
          {state.loading && (
            <Stack
              direction="row"
              gap={1.5}
              alignItems="center"
              role="status"
              sx={{ p: 1 }}
            >
              <CircularProgress size={18} />
              <Typography variant="body2">{t("loading")}</Typography>
            </Stack>
          )}
          {rule && (
            <>
              <Stack
                component="label"
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                gap={2}
                sx={{
                  px: 0.5,
                  py: 1,
                  minHeight: 42,
                  borderTop: "1px solid var(--kt-linev)",
                  borderBottom: "1px solid var(--kt-linev)",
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
                sx={{
                  minWidth: 0,
                  minHeight: 0,
                  flexShrink: 1,
                  "& > :not([aria-label])": { flexShrink: 0 },
                }}
              >
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{ pt: 0.25 }}
                >
                  <Typography
                    variant="h6"
                    component="h2"
                    sx={{ fontWeight: 600 }}
                  >
                    {t("currentGroup")}
                  </Typography>
                  <Typography component="span" sx={countMetaSx(false)}>
                    {state.entries.length}
                  </Typography>
                </Stack>
                <EditorSelect
                  label={t("purpose")}
                  value={state.field}
                  disabled={busy}
                  onChange={(event) => session.setField(event.target.value)}
                >
                  {SELECTOR_FIELDS.map((field) => (
                    <MenuItem key={field} value={field}>
                      {i18n(selectorLabels[field])}
                    </MenuItem>
                  ))}
                </EditorSelect>
                <Stack direction="row" gap={1}>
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
                {state.picking && (
                  <Alert severity="info" onClose={() => session.cancelPick()}>
                    {t("picking")}
                  </Alert>
                )}
                <Box
                  sx={{
                    maxHeight: 268,
                    minHeight: 80,
                    flexShrink: 1,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    border: "1px solid var(--kt-linev)",
                    borderRadius: "var(--kt-radius-control, 10px)",
                    bgcolor: "var(--kt-sf0)",
                    scrollbarWidth: "auto",
                    scrollbarColor: "var(--kt-scrollbar-thumb) transparent",
                  }}
                  aria-label={t("entries")}
                >
                  {state.entries.length === 0 ? (
                    <Stack
                      alignItems="center"
                      spacing={0.75}
                      sx={{
                        p: 2.5,
                        color: "var(--kt-onv)",
                      }}
                    >
                      <CodeRoundedIcon fontSize="small" />
                      <Typography variant="caption">{t("empty")}</Typography>
                    </Stack>
                  ) : (
                    <Box
                      component="ul"
                      sx={{ ...flatListSx, borderTop: 0, borderBottom: 0 }}
                    >
                      {state.entries.map((entry) => {
                        const selected = state.editing === entry.selector;
                        return (
                          <Box
                            component="li"
                            key={entry.selector}
                            onMouseEnter={() => session.hover(entry.selector)}
                            onMouseLeave={() => session.refresh()}
                            sx={flatRowSx(selected)}
                          >
                            <ButtonBase
                              disabled={busy}
                              aria-label={entry.selector}
                              aria-pressed={selected}
                              onClick={() => session.edit(entry.selector)}
                              sx={{
                                ...rowActionSx,
                                flex: 1,
                                py: 0.75,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 1.25,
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
                                    color: selected
                                      ? "var(--kt-onpric)"
                                      : "var(--kt-onv)",
                                  }}
                                >
                                  {t(entry.source)}
                                </Typography>
                              </Box>
                              <Typography
                                component="span"
                                sx={countMetaSx(selected, entry.invalid)}
                              >
                                {entry.invalid ? "!" : entry.count}
                              </Typography>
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
                                color: selected
                                  ? "var(--kt-onpric)"
                                  : "var(--kt-onv)",
                              }}
                            >
                              <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Box>
                <ExpandInFlow open={inspectorVisible}>
                  <Stack
                    component="section"
                    aria-label={t(
                      state.editing
                        ? "editSelector"
                        : state.selected
                          ? "candidates"
                          : "manualAdd"
                    )}
                    spacing={1.25}
                    sx={{
                      pt: 1.25,
                      borderTop: "1px solid var(--kt-linev)",
                    }}
                  >
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Typography
                        variant="subtitle2"
                        component="h3"
                        sx={{ fontWeight: 600 }}
                      >
                        {t(
                          state.editing
                            ? "editSelector"
                            : state.selected
                              ? "candidates"
                              : "manualAdd"
                        )}
                      </Typography>
                      <IconButton
                        size="small"
                        title={t("closeInspector")}
                        aria-label={t("closeInspector")}
                        disabled={state.saving}
                        onClick={() => session.closeInspector()}
                      >
                        <CloseRoundedIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                    {state.selected && (
                      <Box
                        sx={{
                          maxHeight: 220,
                          overflowY: "auto",
                          overscrollBehavior: "contain",
                          scrollbarWidth: "auto",
                          scrollbarColor:
                            "var(--kt-scrollbar-thumb) transparent",
                        }}
                      >
                        <CandidateList {...{ session, state, t }} />
                      </Box>
                    )}
                    <TextField
                      inputRef={selectorInputRef}
                      label={t("input")}
                      variant="filled"
                      multiline
                      minRows={2}
                      maxRows={4}
                      size="small"
                      disabled={busy}
                      value={state.input}
                      error={!!state.validation}
                      helperText={
                        state.validation ? t(state.validation) : undefined
                      }
                      onChange={(event) => session.setInput(event.target.value)}
                      inputProps={{ spellCheck: false, style: codeStyle }}
                    />
                    <Button
                      fullWidth
                      variant="outlined"
                      color="primary"
                      disabled={
                        busy || !state.input.trim() || !!state.validation
                      }
                      onClick={() => session.commitInput()}
                      sx={{
                        "&:not(.Mui-disabled)": {
                          bgcolor: "var(--kt-pric)",
                          borderColor: "var(--kt-pri)",
                          color: "var(--kt-onpric)",
                          "@media (hover: hover)": {
                            "&:hover": {
                              bgcolor:
                                "color-mix(in oklab, var(--kt-pri) 16%, var(--kt-pric))",
                              borderColor: "var(--kt-pri)",
                            },
                          },
                        },
                      }}
                    >
                      {t(state.editing ? "update" : "add")}
                    </Button>
                  </Stack>
                </ExpandInFlow>
                <Divider />
                <Stack direction="row" justifyContent="space-between" gap={1}>
                  <Button
                    size="small"
                    disabled={busy}
                    title={t("inheritHelp")}
                    onClick={() => session.updateDraft({ [state.field]: "" })}
                  >
                    {t("inherit")}
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    disabled={busy}
                    title={t("clearHelp")}
                    onClick={() =>
                      session.updateDraft({ [state.field]: EMPTY_SELECTOR })
                    }
                  >
                    {t("clear")}
                  </Button>
                </Stack>
              </Stack>
            </>
          )}
        </Stack>
      </FloatingPanel>
      <Box ref={setNotificationHost} />
      <Dialog
        open={!!state.confirmAction}
        disablePortal
        container={() => getEditorPortalContainer(patternField.current)}
        disableEnforceFocus
        disableScrollLock
        onClose={() => !state.saving && session.emit({ confirmAction: "" })}
        aria-labelledby="rule-editor-unsaved-title"
        sx={{ zIndex: 2147483647 }}
      >
        <DialogTitle id="rule-editor-unsaved-title">
          {t("confirmTitle")}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>{t("confirmHelp")}</DialogContentText>
          {(state.error || state.patternError) && (
            <Alert severity="error">
              {t(state.patternError || state.error)}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1, px: 3, pb: 3 }}>
          <Button
            variant="outlined"
            disabled={state.saving}
            onClick={() => session.emit({ confirmAction: "" })}
          >
            {t("continueEditing")}
          </Button>
          <Button
            variant="text"
            color="error"
            disabled={state.saving}
            onClick={() => session.confirmAction(false)}
          >
            {t("discard")}
          </Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => session.confirmAction(true)}
          >
            {t("save")}
          </Button>
        </DialogActions>
      </Dialog>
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
