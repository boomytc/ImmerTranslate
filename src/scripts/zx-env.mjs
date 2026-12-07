import { $, quote } from "zx";

/** 在 Windows 上使用 cmd.exe，避免 zx 默认使用 WSL bash 导致 node not found。 */
export function configureZxShell() {
  if (process.platform === "win32") {
    $.shell = "cmd.exe";
    $.prefix = "";
    $.quote = quote;
  }
}
