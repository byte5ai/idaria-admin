import type { HTMLAttributes, KeyboardEvent } from "react";

/** Makes a table row usable by keyboard as well as by mouse. */
export function rowProps(
  activate: () => void,
): Pick<
  HTMLAttributes<HTMLTableRowElement>,
  "onClick" | "onKeyDown" | "tabIndex"
> {
  return {
    tabIndex: 0,
    onClick: activate,
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    },
  };
}
