import React from "react";
import { Element } from "@craftjs/core";
import { Container } from "../../components";
import { getThumbnailThemeColor } from "./utils/themeHelper";
import type { TemplateItem, TemplateStyleState } from "./types";

// base style
const BASE_STYLE = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "flex-start",
  alignItems: "stretch",
  gap: 10,
  padding: 20,
  background: "transparent",
  width: "100%",
  height: "auto",
  minHeight: "100px",
  borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
  borderWidth: 0,
  borderStyle: "solid",
  borderColor: "#e5e7eb",
  boxShadow: "none",
  opacity: 100,
};

// Type Definition
type ContainerConfig = {
  name: string;
  category: string;
  props?: TemplateStyleState<typeof BASE_STYLE>;
};

// Factory Function
const createContainerTemplate = (config: ContainerConfig) => {
  const mergedProps = {
    ...BASE_STYLE,
    ...config.props,
  };

  const {
    width,
    height,
    display: _display,
    flexDirection: _flexDirection,
    justifyContent: _justifyContent,
    alignItems: _alignItems,
    gap: _gap,
    ...styleProps
  } = mergedProps;

  // Construct nested props matching Container.craft structure
  const containerProps = {
    content: {
      actions: [],
    },
    layout: {
      width: width || "100%",
      height: height || "auto",
      mobile: {},
    },
    style: {
      default: styleProps,
      hover: {},
      active: {},
    },
  };

  // Component thật
  const component = (
    <Element is={Container} canvas {...containerProps}></Element>
  );

  // Thumbnail
  const thumbnail = (
    <div className="w-full h-[80px] p-2 flex items-center justify-center rounded border border-gray-200 dark:border-gray-600 transition-colors">
      <div
        style={{
          width: "100%",
          height: "100%",
          // Visuals
          background: getThumbnailThemeColor(mergedProps.background, "bg"),
          backgroundSize: "cover",

          borderRadius: mergedProps.borderRadius?.tl
            ? `${mergedProps.borderRadius.tl}px ${mergedProps.borderRadius.tr}px ${mergedProps.borderRadius.br}px ${mergedProps.borderRadius.bl}px`
            : undefined,
          border: mergedProps.borderWidth
            ? `${mergedProps.borderWidth}px ${mergedProps.borderStyle} ${getThumbnailThemeColor(mergedProps.borderColor, "border")}`
            : `1px dashed ${getThumbnailThemeColor("#cbd5e1", "border")}`, // Default border ảo cho thumbnail
          boxShadow:
            mergedProps.boxShadow !== "none"
              ? mergedProps.boxShadow
              : undefined,

          // Layout Simulation
          display: "flex",
          flexDirection:
            mergedProps.flexDirection as React.CSSProperties["flexDirection"],
          gap: "4px",
          padding: "4px",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      ></div>
    </div>
  );

  return { component, thumbnail };
};

// templates list
const CONTAINER_TEMPLATES: ContainerConfig[] = [
  // --- CARDS & BOXES (Giao diện) ---
  {
    category: "Cards",
    name: "Shadow Card",
    props: {
      width: "300px",
      height: "400px",
      background: "#ffffff",
      borderRadius: { tl: 12, tr: 12, bl: 12, br: 12 },
      boxShadow:
        "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
      padding: 24,
      display: "flex",
      flexDirection: "column",
      gap: 16,
    },
  },
  {
    category: "Cards",
    name: "Bordered Box",
    props: {
      width: "300px",
      height: "400px",
      background: "#ffffff",
      borderWidth: 1,
      borderColor: "#e5e7eb",
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
      padding: 24,
    },
  },
  {
    category: "Cards",
    name: "Glassmorphism",
    props: {
      width: "300px",
      height: "400px",
      background: "rgba(255, 255, 255, 0.2)", // Nền trong suốt
      // Backdrop filter thường phải thêm vào style object riêng hoặc class tailwind
      // Ở đây giả lập bằng màu và border
      borderColor: "rgba(255, 255, 255, 0.5)",
      borderWidth: 1,
      borderRadius: { tl: 16, tr: 16, bl: 16, br: 16 },
      boxShadow: "0 8px 32px 0 rgba(31, 38, 135, 0.37)",
      padding: 24,
    },
  },
];

// export temlates group
export const ContainerTemplateGroups = Object.entries(
  CONTAINER_TEMPLATES.reduce(
    (acc, config) => {
      if (!acc[config.category]) {
        acc[config.category] = [];
      }
      const { component, thumbnail } = createContainerTemplate(config);
      acc[config.category].push({
        name: config.name,
        component: component,
        thumbnail: thumbnail,
      });
      return acc;
    },
    {} as Record<string, TemplateItem[]>,
  ),
).map(([category, items]) => ({
  category,
  items,
}));
