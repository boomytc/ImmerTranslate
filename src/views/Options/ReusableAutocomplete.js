import { useState, useEffect, useRef } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";

/**
 * 可复用 Autocomplete 组件，统一输出包含 name 的合成 onChange 事件。
 * freeSolo 输入变化会即时同步到表单草稿，避免未失焦就点保存时丢失输入。
 */
export default function ReusableAutocomplete({
  name,
  label,
  value,
  onChange,
  freeSolo = false,
  textFieldProps = {},
  ...rest
}) {
  const initialValue = value || "";
  const [inputValue, setInputValue] = useState(initialValue);
  const inputValueRef = useRef(initialValue);
  // 记录最后一次已提交值，避免 freeSolo 模式下 onInputChange 与异步更新前的 onBlur 重复触发回调。
  const lastCommittedValueRef = useRef(initialValue);

  useEffect(() => {
    const nextValue = value || "";
    setInputValue(nextValue);
    inputValueRef.current = nextValue;
    lastCommittedValueRef.current = nextValue;
  }, [value]);

  const triggerOnChange = (newValue) => {
    const normalizedNext = newValue ?? "";
    if (normalizedNext === lastCommittedValueRef.current) {
      return;
    }
    lastCommittedValueRef.current = normalizedNext;
    if (onChange) {
      const syntheticEvent = {
        target: {
          name,
          value: normalizedNext,
        },
        preventDefault: () => {},
      };
      onChange(syntheticEvent);
    }
  };

  const handleBlur = () => {
    triggerOnChange(inputValueRef.current);
  };

  const handleChange = (_event, newValue) => {
    const normalizedNext = newValue ?? "";
    if (typeof normalizedNext === "string") {
      inputValueRef.current = normalizedNext;
    }
    triggerOnChange(normalizedNext);
  };

  const handleInputChange = (_event, newInputValue, reason) => {
    inputValueRef.current = newInputValue;
    setInputValue(newInputValue);
    if (freeSolo && (reason === "input" || reason === "clear")) {
      triggerOnChange(newInputValue);
    }
  };

  return (
    <Autocomplete
      freeSolo={freeSolo}
      value={value}
      onChange={handleChange}
      inputValue={inputValue}
      onInputChange={handleInputChange}
      onBlur={handleBlur}
      {...rest}
      renderInput={(params) => (
        <TextField {...params} {...textFieldProps} name={name} label={label} />
      )}
    />
  );
}
