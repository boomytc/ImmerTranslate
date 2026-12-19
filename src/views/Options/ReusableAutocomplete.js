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
  const [inputValue, setInputValue] = useState(value || "");
  const isChangeCommitted = useRef(false);

  useEffect(() => {
    setInputValue(value || "");
  }, [value]);

  const triggerOnChange = (newValue) => {
    if (onChange) {
      const syntheticEvent = {
        target: {
          name,
          value: newValue,
        },
        preventDefault: () => {},
      };
      onChange(syntheticEvent);
    }
  };

  const handleBlur = () => {
    if (isChangeCommitted.current) {
      isChangeCommitted.current = false;
      return;
    }

    if (inputValue !== (value || "")) {
      triggerOnChange(inputValue);
    }
  };

  const handleChange = (_event, newValue) => {
    isChangeCommitted.current = true;
    triggerOnChange(newValue ?? "");
  };

  const handleInputChange = (_event, newInputValue, reason) => {
    isChangeCommitted.current = false;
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
