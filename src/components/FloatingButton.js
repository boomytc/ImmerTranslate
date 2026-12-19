import { forwardRef } from "react";
import Fab from "@mui/material/Fab";
import SpeedDialIcon from "@mui/material/SpeedDialIcon";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import { DEFAULT_FAB, normalizeFabAppearance } from "../config/fab";

// Keep the content button and its settings preview visually identical.
const FloatingButton = forwardRef(function FloatingButton(
  {
    size,
    opensMenu = true,
    open = false,
    translated = false,
    translating = false,
    className = "",
    style,
    ...props
  },
  ref
) {
  const { size: buttonSize } = normalizeFabAppearance({ size });

  return (
    <Fab
      {...props}
      ref={ref}
      data-translated={translated ? "true" : "false"}
      data-translating={translating ? "true" : "false"}
      className={`kt-content-fab ${translating ? "kt-border-beam" : ""} ${
        translated ? "kt-content-fab--translated" : ""
      } ${className}`.trim()}
      style={{
        "--kt-fab-size": `${buttonSize}px`,
        "--kt-fab-icon-size": `${Math.max(16, (buttonSize * 22) / DEFAULT_FAB.size)}px`,
        "--kt-fab-radius": `${buttonSize / 2}px`,
        ...style,
      }}
    >
      {opensMenu ? (
        <SpeedDialIcon
          icon={<TranslateRoundedIcon />}
          openIcon={<CloseRoundedIcon />}
          open={open}
        />
      ) : (
        <TranslateRoundedIcon />
      )}
    </Fab>
  );
});

export default FloatingButton;
