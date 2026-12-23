import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import TextSnippetIcon from "@mui/icons-material/TextSnippet";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useAlert } from "../../hooks/Alert";
import { useConfirm } from "../../hooks/Confirm";
import { useI18n } from "../../hooks/I18n";
import { kissLog } from "../../libs/log";
import {
  DEFAULT_NOBATCH_PROMPT_SLUG,
  INPUT_PLACE_CONTEXT,
  INPUT_PLACE_DESCRIPTION,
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
import { SettingsCard, SettingsRow, SettingsSelect } from "./SettingsCard";

const PRESET_PREVIEW_LIMIT = 6;
const AUTO_SAVE_DELAY_MS = 400;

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

function hasUserPromptField(category) {
  return (
    category === PROMPT_CATEGORY_USER ||
    category === PROMPT_CATEGORY_DICTIONARY ||
    category === PROMPT_CATEGORY_BATCH_SYSTEM
  );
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
              className="kt-prompt-var-item"
              onClick={() => {
                setAnchorEl(null);
                onInsert(placeholder);
              }}
            >
              <code className="kt-prompt-var-item__token">{placeholder}</code>
              {descKey && (
                <span className="kt-prompt-var-item__info">
                  <span className="kt-prompt-var-item__desc">
                    {i18n(descKey)}
                  </span>
                  <span className="kt-prompt-var-item__sample">{sample}</span>
                </span>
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

export default function Prompts() {
  const i18n = useI18n();
  const alert = useAlert();
  const confirm = useConfirm();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    prompts,
    addPrompt,
    updatePrompt,
    deletePrompt,
    copyPrompt,
    isPresetPromptSlug,
  } = usePromptList();

  const urlPromptSlug = searchParams.get("prompt") || "";
  const [selectedPromptSlug, setSelectedPromptSlug] = useState(
    () => location.state?.selectPromptSlug || urlPromptSlug || ""
  );
  const [showAllPresets, setShowAllPresets] = useState(false);

  const [draftPrompt, setDraftPrompt] = useState(null);
  const [nameError, setNameError] = useState("");
  const [contentError, setContentError] = useState("");

  const detailPanelRef = useRef(null);
  const nameInputRef = useRef(null);
  const systemPromptRef = useRef(null);
  const userPromptRef = useRef(null);
  const selectionRangesRef = useRef({});
  const prevSelectedSlugRef = useRef("");
  const pendingSlugRef = useRef("");
  const shouldFocusNameRef = useRef(false);

  const draftRef = useRef(null);
  const persistedRef = useRef(null);
  const lastSyncedSnapshotRef = useRef("");
  const prevUrlSlugRef = useRef(urlPromptSlug);
  const saveTimerRef = useRef(null);
  const inFlightSaveCountRef = useRef(0);
  const updatePromptRef = useRef(updatePrompt);
  const alertRef = useRef(alert);
  const i18nRef = useRef(i18n);

  useEffect(() => {
    updatePromptRef.current = updatePrompt;
    alertRef.current = alert;
    i18nRef.current = i18n;
  }, [alert, i18n, updatePrompt]);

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

  const setSelectedSlugWithUrl = useCallback(
    (slug) => {
      setSelectedPromptSlug(slug);
      setSearchParams(
        (prev) => {
          const current = prev.get("prompt") || "";
          if (current === (slug || "")) {
            return prev;
          }
          const next = new URLSearchParams(prev);
          if (slug) {
            next.set("prompt", slug);
          } else {
            next.delete("prompt");
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const commitDraft = useCallback(
    (candidate) => {
      if (!candidate || !candidate.slug || isPresetPromptSlug(candidate.slug)) {
        return;
      }
      const normalized = normalizePrompt(candidate);
      const trimmedName = normalized.name.trim();
      const showUser = hasUserPromptField(normalized.category);
      const hasContent = showUser
        ? Boolean(
            normalized.systemPrompt.trim() || normalized.userPrompt.trim()
          )
        : Boolean(normalized.systemPrompt.trim());

      if (!trimmedName || !hasContent) {
        return;
      }

      const payload = {
        ...normalized,
        name: trimmedName,
      };
      if (payload.category !== PROMPT_CATEGORY_BATCH_SYSTEM) {
        delete payload.protocol;
      }

      const prevNormalized = normalizePrompt(persistedRef.current || {});
      if (JSON.stringify(payload) === JSON.stringify(prevNormalized)) {
        return;
      }

      inFlightSaveCountRef.current += 1;
      Promise.resolve(updatePromptRef.current(payload.slug, payload))
        .then(() => {
          if (draftRef.current?.slug === payload.slug) {
            persistedRef.current = payload;
          }
        })
        .catch((error) => {
          kissLog("save prompt", error);
          alertRef.current.error(i18nRef.current("error_got_some_wrong"));
        })
        .finally(() => {
          inFlightSaveCountRef.current = Math.max(
            0,
            inFlightSaveCountRef.current - 1
          );
        });
    },
    [isPresetPromptSlug]
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    commitDraft(draftRef.current);
  }, [commitDraft]);

  const scheduleDebouncedSave = useCallback(
    (nextDraft) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        commitDraft(nextDraft || draftRef.current);
      }, AUTO_SAVE_DELAY_MS);
    },
    [commitDraft]
  );

  useEffect(() => () => flushPendingSave(), [flushPendingSave]);

  useEffect(() => {
    const targetSlug = location.state?.selectPromptSlug;
    if (targetSlug) {
      flushPendingSave();
      pendingSlugRef.current = "";
      setSelectedSlugWithUrl(targetSlug);
    }
  }, [
    flushPendingSave,
    location.key,
    location.state?.selectPromptSlug,
    setSelectedSlugWithUrl,
  ]);

  useEffect(() => {
    if (urlPromptSlug !== prevUrlSlugRef.current) {
      prevUrlSlugRef.current = urlPromptSlug;
      if (urlPromptSlug && urlPromptSlug !== selectedPromptSlug) {
        flushPendingSave();
        pendingSlugRef.current = "";
        setSelectedPromptSlug(urlPromptSlug);
      }
    }
  }, [flushPendingSave, selectedPromptSlug, urlPromptSlug]);

  useEffect(() => {
    if (prompts.length === 0) {
      setSelectedPromptSlug("");
      return;
    }

    const selectedExists = prompts.some(
      (prompt) => normalizePrompt(prompt).slug === selectedPromptSlug
    );
    if (selectedExists) {
      if (pendingSlugRef.current === selectedPromptSlug) {
        pendingSlugRef.current = "";
      }
      return;
    }

    if (
      pendingSlugRef.current &&
      pendingSlugRef.current === selectedPromptSlug
    ) {
      return;
    }

    const fallback = customPrompts[0] || presetPrompts[0] || prompts[0];
    if (fallback) {
      setSelectedSlugWithUrl(normalizePrompt(fallback).slug);
    }
  }, [
    customPrompts,
    presetPrompts,
    prompts,
    selectedPromptSlug,
    setSelectedSlugWithUrl,
  ]);

  useEffect(() => {
    const presetIndex = presetPrompts.findIndex(
      (item) => normalizePrompt(item).slug === selectedPromptSlug
    );
    if (presetIndex >= PRESET_PREVIEW_LIMIT) {
      setShowAllPresets(true);
    }
  }, [presetPrompts, selectedPromptSlug]);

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
      ) || null,
    [prompts, selectedPromptSlug]
  );

  const selectedSnapshot = useMemo(
    () =>
      selectedPrompt ? JSON.stringify(normalizePrompt(selectedPrompt)) : "",
    [selectedPrompt]
  );

  useEffect(() => {
    if (!selectedPrompt) {
      lastSyncedSnapshotRef.current = "";
      draftRef.current = null;
      persistedRef.current = null;
      setDraftPrompt(null);
      setNameError("");
      setContentError("");
      return;
    }
    const normalized = normalizePrompt(selectedPrompt);
    const switchedSlug = draftRef.current?.slug !== normalized.slug;
    if (switchedSlug) {
      lastSyncedSnapshotRef.current = selectedSnapshot;
      draftRef.current = normalized;
      persistedRef.current = normalized;
      selectionRangesRef.current = {};
      setDraftPrompt(normalized);
      setNameError("");
      setContentError("");
      return;
    }
    if (
      selectedSnapshot !== lastSyncedSnapshotRef.current &&
      !saveTimerRef.current &&
      inFlightSaveCountRef.current === 0
    ) {
      lastSyncedSnapshotRef.current = selectedSnapshot;
      persistedRef.current = normalized;
      const currentDraft = draftRef.current;
      const hasInvalidDraft =
        currentDraft &&
        (!String(currentDraft.name || "").trim() ||
          (hasUserPromptField(currentDraft.category)
            ? !(
                String(currentDraft.systemPrompt || "").trim() ||
                String(currentDraft.userPrompt || "").trim()
              )
            : !String(currentDraft.systemPrompt || "").trim()));
      if (hasInvalidDraft) {
        return;
      }
      draftRef.current = normalized;
      selectionRangesRef.current = {};
      setDraftPrompt(normalized);
      setNameError("");
      setContentError("");
    }
  }, [selectedPrompt, selectedSnapshot]);

  useEffect(() => {
    if (
      shouldFocusNameRef.current &&
      selectedPrompt &&
      !isPresetPromptSlug(normalizePrompt(selectedPrompt).slug)
    ) {
      shouldFocusNameRef.current = false;
      window.setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select?.();
      }, 0);
    }
  }, [isPresetPromptSlug, selectedPrompt]);

  const activeDraft = useMemo(() => {
    if (
      draftPrompt &&
      selectedPrompt &&
      draftPrompt.slug === normalizePrompt(selectedPrompt).slug
    ) {
      return draftPrompt;
    }
    return selectedPrompt ? normalizePrompt(selectedPrompt) : null;
  }, [draftPrompt, selectedPrompt]);

  const isPreset = Boolean(activeDraft && isPresetPromptSlug(activeDraft.slug));
  const showUserPrompt = Boolean(
    activeDraft && hasUserPromptField(activeDraft.category)
  );

  const categoryOptions = useMemo(
    () =>
      PROMPT_TEMPLATE_CATEGORIES.map((category) => ({
        value: category,
        label: getPromptCategoryDisplayName(category, i18n),
      })),
    [i18n]
  );

  const applyDraftPatch = (patch, mode = "debounced") => {
    const base = draftRef.current || activeDraft;
    if (!base) return;
    const next = normalizePrompt({ ...base, ...patch });
    if (next.category !== PROMPT_CATEGORY_BATCH_SYSTEM) {
      delete next.protocol;
    }
    draftRef.current = next;
    setDraftPrompt(next);

    if (mode === "immediate") {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      commitDraft(next);
    } else if (mode === "debounced") {
      scheduleDebouncedSave(next);
    }
  };

  const validateContent = (candidate) => {
    const showUser = hasUserPromptField(candidate.category);
    const hasContent = showUser
      ? Boolean(candidate.systemPrompt.trim() || candidate.userPrompt.trim())
      : Boolean(candidate.systemPrompt.trim());
    return hasContent ? "" : i18n("error_cant_be_blank");
  };

  const handleNameChange = (event) => {
    const value = event.target.value;
    setNameError(value.trim() ? "" : i18n("error_cant_be_blank"));
    applyDraftPatch({ name: value }, "debounced");
  };

  const handleNameBlur = () => {
    const value = String(draftRef.current?.name || "");
    if (!value.trim()) {
      setNameError(i18n("error_cant_be_blank"));
      return;
    }
    setNameError("");
    flushPendingSave();
  };

  const handleCategoryChange = (nextCategory) => {
    const base = draftRef.current || activeDraft;
    if (!base || base.category === nextCategory) return;
    const next = normalizePrompt({ ...base, category: nextCategory });
    if (nextCategory !== PROMPT_CATEGORY_BATCH_SYSTEM) {
      delete next.protocol;
    }
    setContentError(validateContent(next));
    applyDraftPatch({ category: nextCategory }, "immediate");
  };

  const handlePromptTextChange = (event) => {
    const { name, value } = event.target;
    const base = draftRef.current || activeDraft;
    if (!base) return;
    const next = { ...base, [name]: value };
    if (contentError && !validateContent(next)) {
      setContentError("");
    }
    applyDraftPatch({ [name]: value }, "debounced");
  };

  const handlePromptTextBlur = (name, event) => {
    captureSelection(name, event);
    const current = draftRef.current || activeDraft;
    if (!current) return;
    const err = validateContent(current);
    setContentError(err);
    if (!err) {
      flushPendingSave();
    }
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
    if (isPreset || !activeDraft) {
      return;
    }
    const input = inputRef.current;
    const value = activeDraft[name] || "";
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

    setContentError("");
    applyDraftPatch({ [name]: nextValue }, "debounced");

    window.setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleSelectPrompt = (prompt) => {
    const promptSlug = normalizePrompt(prompt).slug;
    if (promptSlug === selectedPromptSlug) return;
    flushPendingSave();
    pendingSlugRef.current = "";
    setSelectedSlugWithUrl(promptSlug);
  };

  const handleNewPrompt = async () => {
    flushPendingSave();
    const defaultTemplate =
      prompts.find(
        (item) => normalizePrompt(item).slug === DEFAULT_NOBATCH_PROMPT_SLUG
      ) || presetPrompts[0];
    const template = defaultTemplate ? normalizePrompt(defaultTemplate) : {};
    shouldFocusNameRef.current = true;
    try {
      const newSlug = await addPrompt(
        {
          category: PROMPT_CATEGORY_USER,
          systemPrompt: template.systemPrompt || "",
          userPrompt: template.userPrompt || "",
        },
        i18n("new_prompt")
      );
      pendingSlugRef.current = newSlug;
      setSelectedSlugWithUrl(newSlug);
    } catch (error) {
      pendingSlugRef.current = "";
      shouldFocusNameRef.current = false;
      kissLog("add prompt", error);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const handleCreateFromCurrent = async () => {
    if (!activeDraft) return;
    flushPendingSave();
    const baseName = getPromptDisplayName(activeDraft, i18n);
    shouldFocusNameRef.current = true;
    try {
      const newSlug = await copyPrompt(activeDraft, baseName);
      pendingSlugRef.current = newSlug;
      setSelectedSlugWithUrl(newSlug);
    } catch (error) {
      pendingSlugRef.current = "";
      shouldFocusNameRef.current = false;
      kissLog("copy prompt", error);
      alert.error(i18n("error_got_some_wrong"));
    }
  };

  const handleDeletePrompt = async () => {
    if (!activeDraft || isPreset) return;
    const displayName = getPromptDisplayName(activeDraft, i18n);
    const isConfirmed = await confirm({
      message: i18n("delete_prompt_named_confirm").replace(
        "{name}",
        displayName
      ),
      confirmText: i18n("delete_prompt"),
      cancelText: i18n("cancel"),
      tone: "danger",
    });

    if (isConfirmed) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      try {
        await deletePrompt(activeDraft.slug);
        draftRef.current = null;
        persistedRef.current = null;
        pendingSlugRef.current = "";
      } catch (error) {
        kissLog("delete prompt", error);
        alert.error(i18n("error_got_some_wrong"));
      }
    }
  };

  const visiblePresets =
    showAllPresets || presetPrompts.length <= PRESET_PREVIEW_LIMIT
      ? presetPrompts
      : presetPrompts.slice(0, PRESET_PREVIEW_LIMIT);
  const hiddenPresetCount = Math.max(
    0,
    presetPrompts.length - PRESET_PREVIEW_LIMIT
  );

  const promptDisplayName = activeDraft
    ? getPromptDisplayName(activeDraft, i18n)
    : "";

  return (
    <Box className="kt-prompt-editor kt-master-detail">
      <Box className="kt-master-rail kt-prompt-editor__list-panel">
        <Box className="kt-master-rail__header">
          <Button
            size="small"
            id="add-prompt-button"
            variant="contained"
            fullWidth
            onClick={handleNewPrompt}
            startIcon={<AddIcon />}
          >
            {i18n("new_prompt")}
          </Button>
        </Box>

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
              {customPrompts.map((prompt) => {
                const slug = normalizePrompt(prompt).slug;
                return (
                  <PromptListItem
                    key={slug}
                    prompt={slug === activeDraft?.slug ? activeDraft : prompt}
                    selected={slug === selectedPromptSlug}
                    isPreset={false}
                    onSelect={() => handleSelectPrompt(prompt)}
                  />
                );
              })}
            </>
          )}

          <li className="kt-master-rail__group">{i18n("preset_prompts")}</li>
          {visiblePresets.map((prompt) => {
            const slug = normalizePrompt(prompt).slug;
            return (
              <PromptListItem
                key={slug}
                prompt={prompt}
                selected={slug === selectedPromptSlug}
                isPreset
                onSelect={() => handleSelectPrompt(prompt)}
              />
            );
          })}
          {hiddenPresetCount > 0 && (
            <li className="kt-master-rail__more-item">
              <Button
                size="small"
                variant="text"
                className="kt-master-rail__more-btn"
                startIcon={
                  showAllPresets ? (
                    <ExpandLessRoundedIcon fontSize="small" />
                  ) : (
                    <ExpandMoreRoundedIcon fontSize="small" />
                  )
                }
                aria-expanded={showAllPresets}
                onClick={() => setShowAllPresets((prev) => !prev)}
              >
                {showAllPresets
                  ? i18n("show_less_items")
                  : i18n("show_more_items").replace(
                      "{count}",
                      String(hiddenPresetCount)
                    )}
              </Button>
            </li>
          )}
        </List>
      </Box>

      <Box
        className="kt-master-detail-pane kt-prompt-editor__detail-panel"
        ref={detailPanelRef}
      >
        {activeDraft && (
          <Stack spacing={2.5}>
            <div className="kt-detail-header">
              <div className="kt-detail-header__copy">
                <h2 className="kt-detail-header__title">{promptDisplayName}</h2>
                {isPreset && (
                  <p className="kt-detail-header__meta">
                    {i18n("prompt_preset_readonly_note")}
                  </p>
                )}
              </div>
              {isPreset && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleCreateFromCurrent}
                  startIcon={<ContentCopyIcon />}
                >
                  {i18n("create_from_preset")}
                </Button>
              )}
            </div>

            {isPreset ? (
              <>
                {activeDraft.systemPrompt && (
                  <Stack spacing={0.75}>
                    <Box className="kt-prompt-field-header">
                      <span className="kt-prompt-field-header__label">
                        {i18n("system_prompt")}
                      </span>
                    </Box>
                    <pre className="kt-prompt-readonly-block">
                      {activeDraft.systemPrompt}
                    </pre>
                  </Stack>
                )}

                {showUserPrompt && activeDraft.userPrompt && (
                  <Stack spacing={0.75}>
                    <Box className="kt-prompt-field-header">
                      <span className="kt-prompt-field-header__label">
                        {i18n("user_prompt")}
                      </span>
                    </Box>
                    <pre className="kt-prompt-readonly-block">
                      {activeDraft.userPrompt}
                    </pre>
                  </Stack>
                )}
              </>
            ) : (
              <>
                <TextField
                  inputRef={nameInputRef}
                  size="small"
                  label={i18n("prompt_name")}
                  name="name"
                  value={activeDraft.name}
                  error={Boolean(nameError)}
                  helperText={nameError || undefined}
                  onChange={handleNameChange}
                  onBlur={handleNameBlur}
                />

                <SettingsCard>
                  <SettingsRow label={i18n("prompt_category")}>
                    <SettingsSelect
                      label={i18n("prompt_category")}
                      value={activeDraft.category}
                      options={categoryOptions}
                      onChange={handleCategoryChange}
                      searchable={false}
                    />
                  </SettingsRow>
                </SettingsCard>

                <Stack spacing={0.75}>
                  <Box className="kt-prompt-field-header">
                    <span className="kt-prompt-field-header__label">
                      {i18n("system_prompt")}
                    </span>
                    <PromptVariableMenu
                      idPrefix="system-prompt"
                      category={activeDraft.category}
                      disabled={false}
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
                    className="kt-resizable-text-field"
                    hiddenLabel
                    size="small"
                    name="systemPrompt"
                    value={activeDraft.systemPrompt}
                    error={Boolean(!showUserPrompt && contentError)}
                    helperText={
                      !showUserPrompt && contentError ? contentError : undefined
                    }
                    onChange={handlePromptTextChange}
                    onSelect={(event) =>
                      captureSelection("systemPrompt", event)
                    }
                    onKeyUp={(event) => captureSelection("systemPrompt", event)}
                    onBlur={(event) =>
                      handlePromptTextBlur("systemPrompt", event)
                    }
                    inputRef={systemPromptRef}
                    minRows={3}
                    maxRows={14}
                    inputProps={{
                      "aria-label": i18n("system_prompt"),
                      className: "kt-resizable-textarea",
                      style: { resize: "vertical" },
                    }}
                    sx={{
                      "& .MuiInputBase-root": { overflow: "visible" },
                      '& textarea:not([aria-hidden="true"])': {
                        resize: "vertical",
                      },
                    }}
                  />
                </Stack>

                {showUserPrompt && (
                  <Stack spacing={0.75}>
                    <Box className="kt-prompt-field-header">
                      <span className="kt-prompt-field-header__label">
                        {i18n("user_prompt")}
                      </span>
                      <PromptVariableMenu
                        idPrefix="user-prompt"
                        category={activeDraft.category}
                        disabled={false}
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
                      className="kt-resizable-text-field"
                      hiddenLabel
                      size="small"
                      name="userPrompt"
                      value={activeDraft.userPrompt}
                      error={Boolean(contentError)}
                      helperText={contentError || undefined}
                      onChange={handlePromptTextChange}
                      onSelect={(event) =>
                        captureSelection("userPrompt", event)
                      }
                      onKeyUp={(event) => captureSelection("userPrompt", event)}
                      onBlur={(event) =>
                        handlePromptTextBlur("userPrompt", event)
                      }
                      inputRef={userPromptRef}
                      minRows={3}
                      maxRows={14}
                      inputProps={{
                        "aria-label": i18n("user_prompt"),
                        className: "kt-resizable-textarea",
                        style: { resize: "vertical" },
                      }}
                      sx={{
                        "& .MuiInputBase-root": { overflow: "visible" },
                        '& textarea:not([aria-hidden="true"])': {
                          resize: "vertical",
                        },
                      }}
                    />
                  </Stack>
                )}

                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={1}
                  useFlexGap
                  flexWrap="wrap"
                >
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={handleCreateFromCurrent}
                    startIcon={<ContentCopyIcon />}
                  >
                    {i18n("create_from_preset")}
                  </Button>
                  <Button
                    size="small"
                    variant="text"
                    color="error"
                    onClick={handleDeletePrompt}
                    startIcon={<DeleteIcon />}
                  >
                    {i18n("delete_prompt")}
                  </Button>
                </Stack>
              </>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
