import type React from "react";
import {
  executeAction,
  type Action,
} from "../utils/actionExecutor";
import { useData } from "../contexts/dataContextState";

export const useActionHandler = (
  actions: Action[] = [],
  mode: "edit" | "preview",
  onSelect?: () => void
) => {
  const userData = useData();

  const handleEvent = (e: React.SyntheticEvent, eventType: string) => {
    if (mode === "edit") {
      e.preventDefault();
      e.stopPropagation();

      if (eventType === "onClick" && onSelect) {
        onSelect();
      }
      return;
    }

    const relevantActions = actions.filter((action) => action.event === eventType);
    relevantActions.forEach((action) => {
      executeAction(action, userData);
    });
  };

  return {
    onClick: (e: React.SyntheticEvent) => handleEvent(e, "onClick"),
    onMouseEnter: (e: React.SyntheticEvent) => handleEvent(e, "onHover"),
    onMouseLeave: (e: React.SyntheticEvent) => {
      if (mode === "edit") {
        e.preventDefault();
      }
    },
    onDoubleClick: (e: React.SyntheticEvent) => handleEvent(e, "onDoubleClick"),
    style: { cursor: mode === "edit" ? "default" : "pointer" },
  };
};
