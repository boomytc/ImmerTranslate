import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import ClearIcon from "@mui/icons-material/Clear";
import { shortcutListener } from "../../libs/shortcut";
import { useI18n } from "../../hooks/I18n";
import { formatShortcutKey } from "../../libs/shortcutLabel";

const normalizeCombo = (keys = []) =>
  [...keys].map(String).filter(Boolean).sort().join("+");

/**
 * 键帽样式快捷键录制组件。
 * 录制中保留旧值淡化显示并提示按 Esc 取消，支持同组快捷键冲突检测。
 */
export default function ShortcutInput({
  value: keys = [],
  onChange,
  label,
  helperText,
  compact = false,
  conflictKeys = [],
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editingKeys, setEditingKeys] = useState([]);
  const [hasCaptured, setHasCaptured] = useState(false);
  const editingRef = useRef(false);
  const hasCapturedRef = useRef(false);
  const originalKeysRef = useRef(keys);
  const boxRef = useRef(null);
  const i18n = useI18n();

  const stopEditing = useCallback(() => {
    editingRef.current = false;
    hasCapturedRef.current = false;
    setHasCaptured(false);
    setIsEditing(false);
  }, []);

  const commitChanges = useCallback(
    (keysToCommit = editingKeys) => {
      if (!editingRef.current) return;
      const captured = hasCapturedRef.current;
      const previousKeys = originalKeysRef.current;
      stopEditing();
      if (!captured) {
        setEditingKeys(previousKeys);
        return;
      }
      const unchanged =
        keysToCommit.length === previousKeys.length &&
        keysToCommit.every((key, index) => key === previousKeys[index]);
      if (unchanged) {
        return;
      }
      onChange(keysToCommit);
    },
    [editingKeys, onChange, stopEditing]
  );

  const cancelEdit = useCallback(() => {
    if (!editingRef.current) return;
    stopEditing();
    setEditingKeys(originalKeysRef.current);
  }, [stopEditing]);

  const handleBlur = () => {
    if (!editingRef.current) return;
    if (hasCapturedRef.current) {
      commitChanges(editingKeys);
    } else {
      cancelEdit();
    }
  };

  const handleEditClick = () => {
    originalKeysRef.current = keys;
    hasCapturedRef.current = false;
    editingRef.current = true;
    setHasCaptured(false);
    setEditingKeys([]);
    setIsEditing(true);
  };

  const handleClearClick = () => {
    stopEditing();
    setEditingKeys([]);
    onChange([]);
  };

  useEffect(() => {
    if (!isEditing) {
      return undefined;
    }
    boxRef.current?.focus();
    const clearShortcut = shortcutListener((pressedKeys, event) => {
      event.preventDefault();
      event.stopPropagation();
      if (pressedKeys.size === 1 && pressedKeys.has("Escape")) {
        cancelEdit();
        return;
      }
      hasCapturedRef.current = true;
      setHasCaptured(true);
      setEditingKeys([...pressedKeys]);
    });

    return () => {
      clearShortcut();
    };
  }, [cancelEdit, isEditing]);

  const displayKeys = isEditing ? (hasCaptured ? editingKeys : keys) : keys;
  const activeCombo = normalizeCombo(
    isEditing && hasCaptured ? editingKeys : keys
  );
  const conflictLabel = useMemo(() => {
    if (!activeCombo || !Array.isArray(conflictKeys)) return "";
    const matched = conflictKeys.find(
      (item) =>
        item &&
        Array.isArray(item.keys) &&
        item.keys.length > 0 &&
        normalizeCombo(item.keys) === activeCombo
    );
    return matched?.label || "";
  }, [activeCombo, conflictKeys]);

  const hasValue = displayKeys.length > 0;
  const showDimmedPrevious = isEditing && !hasCaptured && keys.length > 0;

  return (
    <div
      className={`kt-shortcut-field ${
        compact ? "kt-shortcut-field--compact" : ""
      }`.trim()}
    >
      <Stack
        className={`kt-shortcut-input ${
          compact ? "kt-shortcut-input--compact" : ""
        } ${isEditing ? "kt-shortcut-input--editing" : "kt-shortcut-input--idle"}`.trim()}
        direction="row"
        alignItems="center"
        spacing={0.5}
        useFlexGap
      >
        <div
          ref={boxRef}
          role="button"
          tabIndex={0}
          aria-label={label}
          aria-pressed={isEditing}
          className={`kt-shortcut-cap-box ${
            isEditing ? "kt-shortcut-cap-box--recording" : ""
          } ${conflictLabel ? "kt-shortcut-cap-box--conflict" : ""}`.trim()}
          onClick={() => {
            if (!isEditing) handleEditClick();
          }}
          onKeyDown={(event) => {
            if (!isEditing && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              handleEditClick();
            }
          }}
          onBlur={handleBlur}
        >
          {hasValue ? (
            <span
              className={`kt-settings-keys ${
                showDimmedPrevious ? "kt-settings-keys--dimmed" : ""
              }`.trim()}
            >
              {displayKeys.map((key) => (
                <kbd key={key}>{formatShortcutKey(key)}</kbd>
              ))}
            </span>
          ) : (
            <span className="kt-shortcut-cap-box__placeholder">
              {isEditing ? i18n("shortcut_listening_hint") : i18n("not_set")}
            </span>
          )}
          {showDimmedPrevious && (
            <span className="kt-shortcut-cap-box__hint">
              {i18n("shortcut_listening_hint")}
            </span>
          )}
        </div>
        {isEditing ? (
          <IconButton
            key="save"
            size="small"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commitChanges(editingKeys)}
            color="primary"
            aria-label={`${i18n("save")} ${label}`}
            title={`${i18n("save")} ${label}`}
          >
            <CheckIcon fontSize="small" />
          </IconButton>
        ) : (
          <IconButton
            key="edit"
            size="small"
            onClick={handleEditClick}
            aria-label={`${i18n("edit")} ${label}`}
            title={`${i18n("edit")} ${label}`}
          >
            <EditIcon fontSize="small" />
          </IconButton>
        )}
        {hasValue && (
          <IconButton
            key="clear"
            size="small"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClearClick}
            aria-label={`${i18n("clear")} ${label}`}
            title={`${i18n("clear")} ${label}`}
          >
            <ClearIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      {conflictLabel ? (
        <span className="kt-shortcut-conflict" role="alert">
          {i18n("shortcut_conflict_warning").replace("{name}", conflictLabel)}
        </span>
      ) : (
        !compact &&
        helperText && <span className="kt-shortcut-helper">{helperText}</span>
      )}
    </div>
  );
}
