import type { ReactNode } from "react";

export type EditorComponentType =
  | "page"
  | "section"
  | "container"
  | "group"
  | "text"
  | "title"
  | "image"
  | "button"
  | "icon"
  | "video"
  | "shape"
  | "table"
  | "modal"
  | "unknown";

export type ToolbarActionGroup =
  | "selection"
  | "layer"
  | "edit"
  | "typography"
  | "alignment"
  | "settings"
  | "danger"
  | "overflow";

export type ToolbarOrientation = "horizontal" | "vertical";

export interface EditorComponentMeta {
  nodeId: string;
  type: EditorComponentType;
  displayName: string;
  isSection: boolean;
  isContainer: boolean;
  isGroup: boolean;
  isDeletable: boolean;
  hasSettings: boolean;
}

export interface ToolbarAction {
  key: string;
  label: string;
  icon: ReactNode;
  group: ToolbarActionGroup;
  enabled?: boolean;
  visible?: boolean;
  danger?: boolean;
  onExecute?: () => void;
  children?: ToolbarAction[];
}
