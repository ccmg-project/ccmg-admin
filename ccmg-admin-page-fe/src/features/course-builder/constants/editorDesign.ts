import {
  Layers,
  Monitor,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

import type {
  DesignType,
  EditorDesignMode,
  SerializedEditorMetadata,
} from "../types/editorDesign";

export const DEFAULT_DESIGN_TYPE: DesignType = "mobile-only";

export const EDITOR_METADATA_KEY = "__courseBuilderEditorMeta";

export const DESIGN_TYPE_OPTIONS: Array<{
  value: DesignType;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: "responsive",
    label: "Responsive",
    description: "Thiet ke linh hoat cho desktop va mobile.",
    icon: Monitor,
  },
  {
    value: "mobile-only",
    label: "Mobile Only",
    description: "Giu khung thiet ke dien thoai hien tai.",
    icon: Smartphone,
  },
  {
    value: "adaptive",
    label: "Adaptive",
    description: "Chuan bi layout rieng cho tung thiet bi.",
    icon: Layers,
  },
];

export const DESIGN_TYPE_LABEL: Record<DesignType, string> = {
  responsive: "Responsive",
  "mobile-only": "Mobile Only",
  adaptive: "Adaptive",
};

export const normalizeDesignType = (value: unknown): DesignType => {
  if (
    value === "responsive" ||
    value === "mobile-only" ||
    value === "adaptive"
  ) {
    return value;
  }

  return DEFAULT_DESIGN_TYPE;
};

export const getDesignMode = (designType: unknown): EditorDesignMode => {
  const normalizedDesignType = normalizeDesignType(designType);
  const isMobileOnly = normalizedDesignType === "mobile-only";

  return {
    designType: normalizedDesignType,
    initialDevice: isMobileOnly ? "mobile" : "desktop",
    lockMobileDevice: isMobileOnly,
  };
};

export const getDefaultDesignType = (): DesignType => DEFAULT_DESIGN_TYPE;

export const extractEditorMetadata = (
  json?: string | null,
): SerializedEditorMetadata => {
  if (!json) return {};

  try {
    let parsedData: unknown = typeof json === "string" ? JSON.parse(json) : json;

    if (typeof parsedData === "string") {
      parsedData = JSON.parse(parsedData);
    }

    if (!parsedData || typeof parsedData !== "object") return {};

    return (
      (parsedData as Record<string, SerializedEditorMetadata>)[
        EDITOR_METADATA_KEY
      ] || {}
    );
  } catch {
    return {};
  }
};

export const stripEditorMetadata = (json?: string | null) => {
  if (!json) return json;

  try {
    let parsedData: unknown = typeof json === "string" ? JSON.parse(json) : json;

    if (typeof parsedData === "string") {
      parsedData = JSON.parse(parsedData);
    }

    if (
      parsedData &&
      typeof parsedData === "object" &&
      EDITOR_METADATA_KEY in parsedData
    ) {
      const { [EDITOR_METADATA_KEY]: _metadata, ...craftData } =
        parsedData as Record<string, unknown>;
      return JSON.stringify(craftData);
    }
  } catch {
    return json;
  }

  return json;
};

export const injectEditorMetadata = (
  json: string,
  metadata: SerializedEditorMetadata,
) => {
  try {
    let parsedData: unknown = JSON.parse(json);

    if (typeof parsedData === "string") {
      parsedData = JSON.parse(parsedData);
    }

    if (!parsedData || typeof parsedData !== "object") {
      return json;
    }

    const craftData = parsedData as Record<string, unknown>;
    const existingMetadata =
      typeof craftData[EDITOR_METADATA_KEY] === "object" &&
      craftData[EDITOR_METADATA_KEY]
        ? (craftData[EDITOR_METADATA_KEY] as SerializedEditorMetadata)
        : {};

    return JSON.stringify({
      ...craftData,
      [EDITOR_METADATA_KEY]: {
        ...existingMetadata,
        ...metadata,
      },
    });
  } catch {
    return json;
  }
};
