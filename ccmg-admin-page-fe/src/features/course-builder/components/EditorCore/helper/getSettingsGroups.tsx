import type { ReactNode } from "react";
import {
  Bolt,
  Database,
  Layers,
  MousePointerClick,
  Palette,
  Settings,
} from "lucide-react";

import type { SettingsGroup } from "../types/settingsInspector";

interface GetSettingsGroupsOptions {
  design?: ReactNode;
  event?: ReactNode;
  effect?: ReactNode;
  data?: ReactNode;
  advanced?: ReactNode;
  layers?: ReactNode;
}

export const getSettingsGroups = ({
  design,
  event,
  effect,
  data,
  advanced,
  layers,
}: GetSettingsGroupsOptions): SettingsGroup[] => [
  {
    key: "design",
    label: "Design",
    icon: <Palette size={14} />,
    enabled: Boolean(design),
    content: design,
  },
  {
    key: "event",
    label: "Event",
    icon: <MousePointerClick size={14} />,
    enabled: Boolean(event),
    content: event,
  },
  {
    key: "effect",
    label: "Effect",
    icon: <Bolt size={14} />,
    enabled: Boolean(effect),
    content: effect,
  },
  {
    key: "data",
    label: "Data",
    icon: <Database size={14} />,
    enabled: Boolean(data),
    content: data,
  },
  {
    key: "advanced",
    label: "Advanced",
    icon: <Settings size={14} />,
    enabled: Boolean(advanced),
    content: advanced,
  },
  {
    key: "layers",
    label: "Layers",
    icon: <Layers size={14} />,
    enabled: Boolean(layers),
    content: layers,
  },
];
