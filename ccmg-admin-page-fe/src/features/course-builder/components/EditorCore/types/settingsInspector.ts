import type { ReactNode } from "react";
import type { EditorComponentMeta } from "./toolbar";

export type SettingsGroupKey =
  | "design"
  | "event"
  | "effect"
  | "data"
  | "advanced"
  | "layers"
  | "tree";

export interface SettingsGroup {
  key: SettingsGroupKey;
  label: string;
  icon: ReactNode;
  enabled: boolean;
  content?: ReactNode;
}

export interface SettingsInspectorState {
  selectedNodeId: string | null;
  componentMeta: EditorComponentMeta | null;
  activeGroup: SettingsGroupKey;
  availableGroups: SettingsGroup[];
  emptyMessage: string | null;
}
