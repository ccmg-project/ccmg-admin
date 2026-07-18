import { useMemo } from "react";

import {
  type ToolbarActionHandlers,
  getToolbarActions,
} from "../helper/getToolbarActions";
import type { EditorComponentMeta } from "../types/toolbar";

interface UseContextualToolbarActionsOptions {
  componentMeta: EditorComponentMeta | null;
  handlers: ToolbarActionHandlers;
  isMultiSelect: boolean;
  isGroup: boolean;
}

export const useContextualToolbarActions = ({
  componentMeta,
  handlers,
  isMultiSelect,
  isGroup,
}: UseContextualToolbarActionsOptions) =>
  useMemo(
    () =>
      getToolbarActions({
        componentMeta,
        handlers,
        isMultiSelect,
        isGroup,
      }),
    [componentMeta, handlers, isGroup, isMultiSelect],
  );
