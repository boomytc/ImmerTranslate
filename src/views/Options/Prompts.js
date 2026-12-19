import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import RestoreIcon from "@mui/icons-material/Restore";
import SaveIcon from "@mui/icons-material/Save";
import TextSnippetIcon from "@mui/icons-material/TextSnippet";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useConfirm } from "../../hooks/Confirm";
import { useAlert } from "../../hooks/Alert";
import { useI18n } from "../../hooks/I18n";
import { kissLog } from "../../libs/log";
import {
  INPUT_PLACE_DESCRIPTION,
  INPUT_PLACE_CONTEXT,
  INPUT_PLACE_FROM,
  INPUT_PLACE_FROM_LANG,
  INPUT_PLACE_GLOSSARY,
  INPUT_PLACE_SEGMENTS,
  INPUT_PLACE_SUMMARY,
  INPUT_PLACE_TEXT,
  INPUT_PLACE_TITLE,
  INPUT_PLACE_TO,
  INPUT_PLACE_TO_LANG,
  INPUT_PLACE_TONE,
  PROMPT_CATEGORY_BATCH_SYSTEM,
  PROMPT_CATEGORY_DICTIONARY,
  PROMPT_CATEGORY_SUBTITLE,
  PROMPT_CATEGORY_USER,
  PROMPT_TEMPLATE_CATEGORIES,
  getPromptCategoryDisplayName,
  getPromptDisplayName,
  normalizePrompt,
} from "../../config";
import { usePromptList } from "../../hooks/Prompt";
import CodeField from "./CodeField";

const TRANSLATION_PROMPT_PLACEHOLDERS = [
  INPUT_PLACE_TEXT,
  INPUT_PLACE_TO,
  INPUT_PLACE_FROM,
  INPUT_PLACE_TO_LANG,
  INPUT_PLACE_FROM_LANG,
  INPUT_PLACE_TITLE,
  INPUT_PLACE_DESCRIPTION,
  INPUT_PLACE_SUMMARY,
  INPUT_PLACE_CONTEXT,
  INPUT_PLACE_TONE,
  INPUT_PLACE_GLOSSARY,
];

const BATCH_TRANSLATION_PROMPT_PLACEHOLDERS = [
  INPUT_PLACE_SEGMENTS,
  INPUT_PLACE_TO,
  INPUT_PLACE_FROM,
  INPUT_PLACE_TO_LANG,
  INPUT_PLACE_FROM_LANG,
  INPUT_PLACE_TITLE,
  INPUT_PLACE_DESCRIPTION,
  INPUT_PLACE_SUMMARY,
  INPUT_PLACE_CONTEXT,
  INPUT_PLACE_TONE,
  INPUT_PLACE_GLOSSARY,
];

const SUBTITLE_PROMPT_PLACEHOLDERS = [
  INPUT_PLACE_TO,
  INPUT_PLACE_FROM,
  INPUT_PLACE_TO_LANG,
  INPUT_PLACE_FROM_LANG,
  INPUT_PLACE_TITLE,
  INPUT_PLACE_DESCRIPTION,
  INPUT_PLACE_SUMMARY,
  INPUT_PLACE_TONE,
  INPUT_PLACE_GLOSSARY,
];

const DICTIONARY_PROMPT_PLACEHOLDERS = [
  INPUT_PLACE_TEXT,
  INPUT_PLACE_TO,
  INPUT_PLACE_FROM,
  INPUT_PLACE_TO_LANG,
  INPUT_PLACE_FROM_LANG,
  INPUT_PLACE_TITLE,
  INPUT_PLACE_DESCRIPTION,
  INPUT_PLACE_SUMMARY,
  INPUT_PLACE_CONTEXT,
];

function getPromptPlaceholders(category) {
  if (category === PROMPT_CATEGORY_SUBTITLE) {
    return SUBTITLE_PROMPT_PLACEHOLDERS;
  }

  if (category === PROMPT_CATEGORY_DICTIONARY) {
    return DICTIONARY_PROMPT_PLACEHOLDERS;
  }

  if (category === PROMPT_CATEGORY_BATCH_SYSTEM) {
    return BATCH_TRANSLATION_PROMPT_PLACEHOLDERS;
  }

  if (category === PROMPT_CATEGORY_USER) {
    return TRANSLATION_PROMPT_PLACEHOLDERS;
  }

  return [];
}

const PLACEHOLDER_META = {
  [INPUT_PLACE_TEXT]: ["prompt_var_text", "Hello world"],
  [INPUT_PLACE_SEGMENTS]: ["prompt_var_segments", '["Hello"]'],
  [INPUT_PLACE_TO]: ["prompt_var_to", "zh-CN"],
  [INPUT_PLACE_FROM]: ["prompt_var_from", "en"],
  [INPUT_PLACE_TO_LANG]: ["prompt_var_to_lang", "Simplified Chinese"],
  [INPUT_PLACE_FROM_LANG]: ["prompt_var_from_lang", "English"],
  [INPUT_PLACE_TITLE]: ["prompt_var_title", "Example Page"],
  [INPUT_PLACE_DESCRIPTION]: ["prompt_var_description", "Article summary"],
  [INPUT_PLACE_SUMMARY]: ["prompt_var_summary", "Key context"],
  [INPUT_PLACE_CONTEXT]: ["prompt_var_context", "Previous sentence"],
  [INPUT_PLACE_TONE]: ["prompt_var_tone", "Concise"],
  [INPUT_PLACE_GLOSSARY]: ["prompt_var_glossary", "API -> 接口"],
};

function PromptVariableMenu({ category, disabled, onInsert, idPrefix }) {
  const i18n = useI18n();
  const [anchorEl, setAnchorEl] = useState(null);
  const placeholders = getPromptPlaceholders(category);
  const open = Boolean(anchorEl);

  if (placeholders.length === 0 || disabled) {
    return null;
  }

  const menuId = `${idPrefix}-variable-menu`;

  return (
    <>
      <Button
        size="small"
        variant="text"
        onClick={(event) => setAnchorEl(event.currentTarget)}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="menu"
        aria-expanded={open ? "true" : undefined}
        endIcon={<KeyboardArrowDownIcon fontSize="small" />}
      >
        {i18n("insert_variable")}
      </Button>
      <Menu
        id={menuId}
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
      >
        {placeholders.map((placeholder) => {
          const [descKey, sample] = PLACEHOLDER_META[placeholder] || [];
          return (
            <MenuItem
              key={placeholder}
              onClick={() => {
                setAnchorEl(null);
                onInsert(placeholder);
              }}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
              }}
            >
              <Box
                component="code"
                sx={{
                  fontFamily: "var(--kt-font-mono)",
                  fontSize: "var(--kt-text-sm)",
                }}
              >
                {placeholder}
              </Box>
              {descKey && (
                <Box
                  component="span"
                  sx={{
                    fontSize: "var(--kt-text-sm)",
                    color: "var(--kt-onv)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {`${i18n(descKey)} · ${sample}`}
                </Box>
              )}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

function PromptListItem({ prompt, selected, isPreset, onSelect }) {
  const i18n = useI18n();

  return (
    <ListItem disablePadding className="kt-master-row">
      <ListItemButton
        className="kt-master-row__btn"
        selected={selected}
        aria-current={selected ? "true" : undefined}
        onClick={onSelect}
      >
        {isPreset ? (
          <DescriptionOutlinedIcon
            fontSize="small"
            className="kt-master-row__icon"
          />
        ) : (
          <TextSnippetIcon fontSize="small" className="kt-master-row__icon" />
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <span className="kt-master-row__title">
            {getPromptDisplayName(prompt, i18n)}
          </span>
          <span className="kt-master-row__secondary">
            {getPromptCategoryDisplayName(
              normalizePrompt(prompt).category,
              i18n
            )}
          </span>
        </Box>
      </ListItemButton>
    </ListItem>
  );
}

function PromptFields({
  prompt,
  isPreset,
  onSave,
  onCopy,
  onDelete,
  onCollapse,
  onDirtyChange,
}) {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const [formData, setFormData] = useState(() => normalizePrompt(prompt));
  const [saving, setSaving] = useState(false);
  const lastSyncedPromptRef = useRef(JSON.stringify(normalizePrompt(prompt)));
  const promptDisplayName = getPromptDisplayName(prompt, i18n);
  const systemPromptRef = useRef(null);
  const userPromptRef = useRef(null);
  const selectionRangesRef = useRef({});
  const showUserPrompt =
    formData.category === PROMPT_CATEGORY_USER ||
    formData.category === PROMPT_CATEGORY_DICTIONARY ||
    formData.category === PROMPT_CATEGORY_BATCH_SYSTEM;

  useLayoutEffect(() => {
    const nextSnapshot = JSON.stringify(normalizePrompt(prompt));
    if (lastSyncedPromptRef.current === nextSnapshot) {
      return;
    }
    lastSyncedPromptRef.current = nextSnapshot;
    selectionRangesRef.current = {};
    setFormData(normalizePrompt(prompt));
  }, [prompt]);

  const isModified = useMemo(
    () =>
      !isPreset &&
      JSON.stringify(normalizePrompt(prompt)) !==
        JSON.stringify(normalizePrompt(formData)),
    [formData, isPreset, prompt]
  );

  useEffect(() => {
    onDirtyChange?.(isModified);
  }, [isModified, onDirtyChange]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(formData);
      alert.success(i18n("save_success"));
    } catch (error) {
      kissLog("save prompt", error);
      alert.error(i18n("error_got_some_wrong"));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setFormData(normalizePrompt(prompt));
  };

  const captureSelection = (name, event) => {
    const target = event?.target;
    if (!target) return;
    selectionRangesRef.current[name] = {
      start: target.selectionStart,
      end: target.selectionEnd,
    };
  };

  const handleInsertPlaceholder = (name, inputRef, placeholder) => {
    if (isPreset) {
      return;
    }

    const input = inputRef.current;
    const value = formData[name] || "";
    const savedRange = selectionRangesRef.current[name];
    const start =
      typeof savedRange?.start === "number"
        ? savedRange.start
        : (input?.selectionStart ?? value.length);
    const end =
      typeof savedRange?.end === "number"
        ? savedRange.end
        : (input?.selectionEnd ?? value.length);
    const nextValue =
      value.slice(0, start) + placeholder + value.slice(end, value.length);
    const nextCaret = start + placeholder.length;
    selectionRangesRef.current[name] = { start: nextCaret, end: nextCaret };

    setFormData((prev) => ({
      ...prev,
      [name]: nextValue,
    }));

    setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleDelete = async () => {
    const isConfirmed = await confirm({
      message: i18n("delete_prompt_named_confirm").replace(
        "{name}",
        promptDisplayName
      ),
      confirmText: i18n("delete"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      onDelete(formData.slug);
      onCollapse?.();
    }
  };

  const categoryDisplayName = getPromptCategoryDisplayName(
    formData.category,
    i18n
  );

  return (
    <Stack spacing={2.5}>
      <div className="kt-detail-header">
        <div className="kt-detail-header__copy">
          <h2 className="kt-detail-header__title">{promptDisplayName}</h2>
          <p className="kt-detail-header__meta">
            {isPreset
              ? `${categoryDisplayName} · ${i18n("prompt_preset_readonly_note")}`
              : categoryDisplayName}
          </p>
        </div>
        {isPreset && (
          <Button
            size="small"
            variant="outlined"
            onClick={() => onCopy(formData, promptDisplayName)}
            startIcon={<ContentCopyIcon />}
          >
            {i18n("copy_as_template")}
          </Button>
        )}
      </div>

      {!isPreset && (
        <TextField
          size="small"
          label={i18n("prompt_name")}
          name="name"
          value={formData.name}
          onChange={handleChange}
        />
      )}

      {!(isPreset && !formData.systemPrompt) && (
        <Stack spacing={0.75}>
          <Box className="kt-prompt-field-header">
            <span className="kt-prompt-field-header__label">
              {i18n("system_prompt")}
            </span>
            <PromptVariableMenu
              idPrefix="system-prompt"
              category={formData.category}
              disabled={isPreset}
              onInsert={(placeholder) =>
                handleInsertPlaceholder(
                  "systemPrompt",
                  systemPromptRef,
                  placeholder
                )
              }
            />
          </Box>
          <CodeField
            className={
              isPreset ? "kt-prompt-readonly-field" : "kt-resizable-text-field"
            }
            hiddenLabel
            size="small"
            name="systemPrompt"
            value={formData.systemPrompt}
            onChange={handleChange}
            onSelect={(event) => captureSelection("systemPrompt", event)}
            onKeyUp={(event) => captureSelection("systemPrompt", event)}
            onBlur={(event) => captureSelection("systemPrompt", event)}
            inputRef={systemPromptRef}
            minRows={3}
            maxRows={14}
            disabled={isPreset}
            inputProps={{
              "aria-label": i18n("system_prompt"),
              className: isPreset ? undefined : "kt-resizable-textarea",
              style: { resize: isPreset ? "none" : "vertical" },
            }}
            sx={{
              "& .MuiInputBase-root": {
                overflow: isPreset ? "hidden" : "visible",
              },
              '& textarea:not([aria-hidden="true"])': {
                resize: isPreset ? "none" : "vertical",
              },
            }}
          />
        </Stack>
      )}

      {showUserPrompt && (
        <Stack spacing={0.75}>
          <Box className="kt-prompt-field-header">
            <span className="kt-prompt-field-header__label">
              {i18n("user_prompt")}
            </span>
            <PromptVariableMenu
              idPrefix="user-prompt"
              category={formData.category}
              disabled={isPreset}
              onInsert={(placeholder) =>
                handleInsertPlaceholder(
                  "userPrompt",
                  userPromptRef,
                  placeholder
                )
              }
            />
          </Box>
          <CodeField
            className={
              isPreset ? "kt-prompt-readonly-field" : "kt-resizable-text-field"
            }
            hiddenLabel
            size="small"
            name="userPrompt"
            value={formData.userPrompt}
            onChange={handleChange}
            onSelect={(event) => captureSelection("userPrompt", event)}
            onKeyUp={(event) => captureSelection("userPrompt", event)}
            onBlur={(event) => captureSelection("userPrompt", event)}
            inputRef={userPromptRef}
            minRows={3}
            maxRows={14}
            disabled={isPreset}
            inputProps={{
              "aria-label": i18n("user_prompt"),
              className: isPreset ? undefined : "kt-resizable-textarea",
              style: { resize: isPreset ? "none" : "vertical" },
            }}
            sx={{
              "& .MuiInputBase-root": {
                overflow: isPreset ? "hidden" : "visible",
              },
              '& textarea:not([aria-hidden="true"])': {
                resize: isPreset ? "none" : "vertical",
              },
            }}
          />
        </Stack>
      )}

      {!isPreset && (
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          useFlexGap
          flexWrap="wrap"
        >
          <Button
            size="small"
            variant="contained"
            onClick={handleSave}
            disabled={!isModified || saving}
            startIcon={<SaveIcon />}
          >
            {i18n("save")}
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => onCopy(formData, promptDisplayName)}
            startIcon={<ContentCopyIcon />}
          >
            {i18n("copy_as_template")}
          </Button>
          {isModified && (
            <Button
              size="small"
              variant="text"
              onClick={handleDiscard}
              startIcon={<RestoreIcon />}
            >
              {i18n("discard_changes")}
            </Button>
          )}
          <Button
            size="small"
            variant="text"
            color="error"
            onClick={handleDelete}
            startIcon={<DeleteIcon />}
          >
            {i18n("delete")}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

export default function Prompts() {
  const i18n = useI18n();
  const location = useLocation();
  const confirm = useConfirm();
  const {
    prompts,
    addPrompt,
    updatePrompt,
    deletePrompt,
    copyPrompt,
    isPresetPromptSlug,
  } = usePromptList();
  const [selectedPromptSlug, setSelectedPromptSlug] = useState(
    () => location.state?.selectPromptSlug || ""
  );
  useEffect(() => {
    if (location.state?.selectPromptSlug) {
      setSelectedPromptSlug(location.state.selectPromptSlug);
    }
  }, [location.state?.selectPromptSlug]);
  const [editorDirty, setEditorDirty] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const detailPanelRef = useRef(null);
  const prevSelectedSlugRef = useRef("");
  const addMenuOpen = Boolean(anchorEl);

  const { customPrompts, presetPrompts } = useMemo(() => {
    const custom = [];
    const preset = [];
    prompts.forEach((prompt) => {
      if (isPresetPromptSlug(normalizePrompt(prompt).slug)) {
        preset.push(prompt);
      } else {
        custom.push(prompt);
      }
    });
    return { customPrompts: custom, presetPrompts: preset };
  }, [isPresetPromptSlug, prompts]);

  useEffect(() => {
    if (prompts.length === 0) {
      setSelectedPromptSlug("");
      return;
    }

    const selectedExists = prompts.some(
      (prompt) => normalizePrompt(prompt).slug === selectedPromptSlug
    );
    if (!selectedExists) {
      const fallback = customPrompts[0] || presetPrompts[0] || prompts[0];
      setSelectedPromptSlug(normalizePrompt(fallback).slug);
    }
  }, [customPrompts, presetPrompts, prompts, selectedPromptSlug]);

  useLayoutEffect(() => {
    if (
      prevSelectedSlugRef.current &&
      selectedPromptSlug &&
      prevSelectedSlugRef.current !== selectedPromptSlug
    ) {
      detailPanelRef.current?.scrollIntoView?.({ block: "nearest" });
    }
    prevSelectedSlugRef.current = selectedPromptSlug;
  }, [selectedPromptSlug]);

  const selectedPrompt = useMemo(
    () =>
      prompts.find(
        (prompt) => normalizePrompt(prompt).slug === selectedPromptSlug
      ),
    [prompts, selectedPromptSlug]
  );

  const promptTemplateGroups = useMemo(
    () =>
      PROMPT_TEMPLATE_CATEGORIES.map((category) => ({
        category,
        templates: prompts.filter(
          (prompt) =>
            isPresetPromptSlug(normalizePrompt(prompt).slug) &&
            normalizePrompt(prompt).category === category
        ),
      })).filter((group) => group.templates.length > 0),
    [isPresetPromptSlug, prompts]
  );

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const confirmDiscardChanges = async () => {
    if (!editorDirty) return true;
    return confirm({
      message: i18n("discard_prompt_changes_confirm"),
      confirmText: i18n("discard_changes"),
      cancelText: i18n("cancel"),
    });
  };

  const handleAddPromptFromTemplate = async (template) => {
    if (!(await confirmDiscardChanges())) {
      handleClose();
      return;
    }
    const templateName = getPromptDisplayName(template, i18n);
    const promptSlug = addPrompt(template, templateName);
    setEditorDirty(false);
    setSelectedPromptSlug(promptSlug);
    handleClose();
  };

  const handleCopyPrompt = async (prompt, promptDisplayName) => {
    if (!(await confirmDiscardChanges())) return;
    const promptSlug = copyPrompt(prompt, promptDisplayName);
    setEditorDirty(false);
    setSelectedPromptSlug(promptSlug);
  };

  const handleSelectPrompt = async (prompt) => {
    const promptSlug = normalizePrompt(prompt).slug;
    if (promptSlug === selectedPromptSlug) return;
    if (!(await confirmDiscardChanges())) return;
    setEditorDirty(false);
    setSelectedPromptSlug(promptSlug);
  };

  return (
    <Box>
      <Box className="kt-toolbar-row">
        <Box className="kt-toolbar-row__group">
          <Button
            size="small"
            id="add-prompt-button"
            variant="contained"
            onClick={handleClick}
            aria-controls={addMenuOpen ? "add-prompt-menu" : undefined}
            aria-haspopup="true"
            aria-expanded={addMenuOpen ? "true" : undefined}
            startIcon={<AddIcon />}
            endIcon={<KeyboardArrowDownIcon />}
          >
            {i18n("add_prompt")}
          </Button>
        </Box>
      </Box>

      <Box className="kt-prompt-editor kt-master-detail">
        <Box className="kt-master-rail kt-prompt-editor__list-panel">
          <List
            className="kt-master-rail__list kt-prompt-editor__list"
            disablePadding
            aria-label={i18n("prompt_management")}
          >
            {customPrompts.length > 0 && (
              <>
                <li className="kt-master-rail__group">
                  {i18n("custom_prompts")}
                </li>
                {customPrompts.map((prompt) => (
                  <PromptListItem
                    key={normalizePrompt(prompt).slug}
                    prompt={prompt}
                    selected={
                      normalizePrompt(prompt).slug === selectedPromptSlug
                    }
                    isPreset={false}
                    onSelect={() => void handleSelectPrompt(prompt)}
                  />
                ))}
              </>
            )}
            <li className="kt-master-rail__group">{i18n("preset_prompts")}</li>
            {presetPrompts.map((prompt) => (
              <PromptListItem
                key={normalizePrompt(prompt).slug}
                prompt={prompt}
                selected={normalizePrompt(prompt).slug === selectedPromptSlug}
                isPreset
                onSelect={() => void handleSelectPrompt(prompt)}
              />
            ))}
          </List>
        </Box>

        <Box
          className="kt-master-detail-pane kt-prompt-editor__detail-panel"
          ref={detailPanelRef}
        >
          {selectedPrompt && (
            <PromptFields
              prompt={selectedPrompt}
              isPreset={isPresetPromptSlug(
                normalizePrompt(selectedPrompt).slug
              )}
              onSave={(updateData) =>
                updatePrompt(normalizePrompt(selectedPrompt).slug, updateData)
              }
              onCopy={handleCopyPrompt}
              onDelete={deletePrompt}
              onDirtyChange={setEditorDirty}
              onCollapse={() => {
                setEditorDirty(false);
                setSelectedPromptSlug("");
              }}
            />
          )}
        </Box>
      </Box>

      <Menu
        id="add-prompt-menu"
        anchorEl={anchorEl}
        open={addMenuOpen}
        onClose={handleClose}
        MenuListProps={{
          "aria-labelledby": "add-prompt-button",
        }}
      >
        {promptTemplateGroups.map((group) => (
          <Fragment key={group.category}>
            <ListSubheader disableSticky>
              {getPromptCategoryDisplayName(group.category, i18n)}
            </ListSubheader>
            {group.templates.map((template) => (
              <MenuItem
                key={normalizePrompt(template).slug}
                onClick={() => void handleAddPromptFromTemplate(template)}
                sx={{ gap: 1 }}
              >
                <DescriptionOutlinedIcon
                  fontSize="small"
                  sx={{ color: "var(--kt-onv)" }}
                />
                <Box component="span" sx={{ flex: 1 }}>
                  {getPromptDisplayName(template, i18n)}
                </Box>
              </MenuItem>
            ))}
          </Fragment>
        ))}
      </Menu>
    </Box>
  );
}
