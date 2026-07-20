import type { ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  BringToFront,
  Copy,
  Group,
  Layers,
  Palette,
  Settings,
  SendToBack,
  Trash2,
  Type,
  Ungroup,
} from "lucide-react";

import type {
  EditorComponentMeta,
  ToolbarAction,
  ToolbarActionGroup,
} from "../types/toolbar";

export type Alignment =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom";

export interface ToolbarActionHandlers {
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onAlign: (alignment: Alignment) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onOpenSettings?: () => void;
  onBold?: () => void;
  onColor?: () => void;
  onEditText?: () => void;
}

interface GetToolbarActionsOptions {
  componentMeta: EditorComponentMeta | null;
  handlers: ToolbarActionHandlers;
  isMultiSelect: boolean;
  isGroup: boolean;
}

const createAction = (
  key: string,
  label: string,
  group: ToolbarActionGroup,
  icon: ReactNode,
  onExecute?: () => void,
  options: Pick<ToolbarAction, "danger" | "enabled" | "visible" | "children"> = {},
): ToolbarAction => ({
  key,
  label,
  group,
  icon,
  onExecute,
  enabled: options.enabled ?? true,
  visible: options.visible ?? true,
  danger: options.danger,
  children: options.children,
});

const createLayerAction = (handlers: ToolbarActionHandlers) =>
  createAction("layer", "Layer order", "layer", <Layers size={15} />, undefined, {
    children: [
      createAction(
        "bring-to-front",
        "Bring to front",
        "layer",
        <BringToFront size={14} />,
        handlers.onBringToFront,
      ),
      createAction(
        "send-to-back",
        "Send to back",
        "layer",
        <SendToBack size={14} />,
        handlers.onSendToBack,
      ),
    ],
  });

const createAlignActions = (handlers: ToolbarActionHandlers): ToolbarAction[] => [
  createAction("align-left", "Align left", "alignment", <AlignLeft size={15} />, () =>
    handlers.onAlign("left"),
  ),
  createAction(
    "align-center",
    "Align center",
    "alignment",
    <AlignCenter size={15} />,
    () => handlers.onAlign("center"),
  ),
  createAction("align-right", "Align right", "alignment", <AlignRight size={15} />, () =>
    handlers.onAlign("right"),
  ),
  createAction("align-top", "Align top", "alignment", <AlignVerticalJustifyStart size={15} />, () =>
    handlers.onAlign("top"),
  ),
  createAction(
    "align-middle",
    "Align middle",
    "alignment",
    <AlignVerticalJustifyCenter size={15} />,
    () => handlers.onAlign("middle"),
  ),
  createAction(
    "align-bottom",
    "Align bottom",
    "alignment",
    <AlignVerticalJustifyEnd size={15} />,
    () => handlers.onAlign("bottom"),
  ),
];

export const getToolbarActions = ({
  componentMeta,
  handlers,
  isMultiSelect,
  isGroup,
}: GetToolbarActionsOptions): ToolbarAction[] => {
  const baseActions: ToolbarAction[] = [];

  if (!componentMeta && !isMultiSelect) return baseActions;

  if (isMultiSelect) {
    return [
      createAction("group", "Group", "selection", <Group size={15} />, handlers.onGroup),
      createAction(
        "ungroup",
        "Ungroup",
        "selection",
        <Ungroup size={15} />,
        handlers.onUngroup,
        { visible: isGroup },
      ),
      ...createAlignActions(handlers),
      createLayerAction(handlers),
      createAction("duplicate", "Duplicate", "edit", <Copy size={15} />, handlers.onDuplicate),
      createAction("delete", "Delete", "danger", <Trash2 size={15} />, handlers.onDelete, {
        danger: true,
      }),
    ];
  }

  const isTextLike = componentMeta?.type === "text" || componentMeta?.type === "title";

  if (componentMeta?.hasSettings) {
    baseActions.push(
      createAction(
        "settings",
        "Settings",
        "settings",
        <Settings size={15} />,
        handlers.onOpenSettings,
      ),
    );
  }

  if (isTextLike) {
    baseActions.push(
      createAction("edit-text", "Edit text", "typography", <Type size={15} />, handlers.onEditText, {
        enabled: Boolean(handlers.onEditText),
      }),
      createAction("bold", "Bold", "typography", <Bold size={15} />, handlers.onBold, {
        enabled: Boolean(handlers.onBold),
      }),
      createAction("color", "Text color", "typography", <Palette size={15} />, handlers.onColor, {
        enabled: Boolean(handlers.onColor),
      }),
      ...createAlignActions(handlers).slice(0, 3),
    );
  }

  if (isGroup) {
    baseActions.push(
      createAction("ungroup", "Ungroup", "selection", <Ungroup size={15} />, handlers.onUngroup),
    );
  }

  baseActions.push(
    createLayerAction(handlers),
    createAction("duplicate", "Duplicate", "edit", <Copy size={15} />, handlers.onDuplicate),
  );

  if (componentMeta?.isDeletable !== false) {
    baseActions.push(
      createAction("delete", "Delete", "danger", <Trash2 size={15} />, handlers.onDelete, {
        danger: true,
      }),
    );
  }

  return baseActions.filter((action) => action.visible !== false);
};
