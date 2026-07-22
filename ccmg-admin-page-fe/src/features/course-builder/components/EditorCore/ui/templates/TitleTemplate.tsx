import React from "react";
import { Title } from "../../components";
import { getThumbnailThemeColor } from "./utils/themeHelper";
import type { TemplateItem, TemplateStyleConfig } from "./types";

// Base style cho title
const BASE_STYLE = {
  fontSize: "32px",
  fontFamily: "Inter, sans-serif",
  fontWeight: "700",
  color: "#111827",
  textAlign: "center",
  lineHeight: "1.2",
  letterSpacing: "-0.02em",
  margin: { t: 0, b: 16, l: 0, r: 0 },
  padding: { t: 0, b: 0, l: 0, r: 0 },
  textShadow: "none",
  zIndex: 10,
};

// Type definition
type TitleTemplateStyle = typeof BASE_STYLE & {
  paddingLeft?: string | number;
};

type TitleConfig = {
  name: string;
  htmlContent: string;
  category: string;
  width?: string;
  thumbnailStyle?: React.CSSProperties;
  style?: TemplateStyleConfig<TitleTemplateStyle>;
};

// Helper function
const createTitle = (config: TitleConfig) => {
  const defaultStyle = {
    ...BASE_STYLE,
    ...config.style?.default,
  } as TitleTemplateStyle;
  const mergedStyle = {
    default: defaultStyle,
    hover: config.style?.hover || {},
  };

  const component = (
    <Title
      content={{ text: config.htmlContent }}
      style={mergedStyle}
      tagName="h2" // Default tagName
      isNew={true}
    />
  );

  // Thumbnail preview
  const thumbnail = (
    <div
      style={{
        ...(defaultStyle as unknown as React.CSSProperties),
        margin: 0,
        padding: 0,
        fontSize: defaultStyle.fontSize,
        fontFamily: defaultStyle.fontFamily,
        fontWeight: defaultStyle.fontWeight,
        color: getThumbnailThemeColor(defaultStyle.color, "text"),
        width: "100%",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        textAlign: "center",
        pointerEvents: "none",
        paddingLeft: defaultStyle.paddingLeft ? "8px" : "0",
        ...config.thumbnailStyle,
      }}
      dangerouslySetInnerHTML={{ __html: config.htmlContent }}
    />
  );

  return {
    component,
    thumbnail,
  };
};

// Configuration List
const TITLE_CONFIGS: TitleConfig[] = [
  // --- NHÓM 1: BASIC (Cơ bản) ---
  {
    category: "Basic",
    name: "Heading 3",
    htmlContent: "Heading 3",
    style: {
      default: {
        fontSize: "20px",
        fontWeight: "700",
        color: "#000000",
        lineHeight: "24px",
      },
    },
  },
  {
    category: "Basic",
    name: "Heading 2",
    htmlContent: "Heading 2",
    style: {
      default: {
        fontSize: "28px",
        fontWeight: "700",
        color: "#000000",
        lineHeight: "34px",
      },
    },
  },
  {
    category: "Basic",
    name: "Heading 1",
    htmlContent: "Heading 1",
    style: {
      default: {
        fontSize: "40px",
        fontWeight: "700",
        color: "#000000",
        lineHeight: "48px",
      },
    },
  },
  {
    category: "Basic",
    name: "Title 1",
    htmlContent: "Thêm tiêu đề 1",
    style: {
      default: {
        fontSize: "24px",
        fontWeight: "700",
        color: "#000000",
        lineHeight: "29px",
      },
    },
  },
  {
    category: "Basic",
    name: "Blue Title",
    htmlContent: "Thêm tiêu đề 2",
    style: {
      default: {
        fontSize: "24px",
        fontWeight: "700",
        color: "#2563eb", // Blue 600
        lineHeight: "29px",
      },
    },
  },
  {
    category: "Basic",
    name: "Orange Thin",
    htmlContent: "Thêm tiêu đề 3",
    style: {
      default: {
        fontSize: "32px",
        fontWeight: "300",
        color: "#f97316", // Orange 500
        lineHeight: "38px",
      },
    },
  },
  {
    category: "Basic",
    name: "Red Normal",
    htmlContent: "Thêm tiêu đề 4",
    style: {
      default: {
        fontSize: "20px",
        fontWeight: "400",
        color: "#dc2626", // Red 600
        lineHeight: "24px",
      },
    },
  },
  {
    category: "Basic",
    name: "Small Brown",
    htmlContent: "Thêm tiêu đề 5",
    style: {
      default: {
        fontSize: "16px",
        fontWeight: "400",
        color: "#92400e", // Amber 800
        lineHeight: "20px",
      },
    },
  },
  {
    category: "Basic",
    name: "Big Title",
    htmlContent: "Big Title",
    style: {
      default: {
        fontSize: "56px",
        fontWeight: "800",
        color: "#000000",
        lineHeight: "67px",
      },
    },
  },

  // --- NHÓM 2: CREATIVE (Sáng tạo) ---
  {
    category: "Creative",
    name: "Caps Title",
    htmlContent: "CAPS TITLE",
    style: {
      default: {
        fontSize: "32px",
        fontWeight: "700",
        color: "#ea580c", // Orange 600
        textTransform: "uppercase",
        letterSpacing: "2px",
        lineHeight: "38px",
      },
    },
  },
  {
    category: "Creative",
    name: "Small Thick",
    htmlContent: "Small Title",
    style: {
      default: {
        fontSize: "24px",
        fontWeight: "800",
        color: "#854d0e", // Yellow 800
        fontFamily: "Impact, sans-serif",
        lineHeight: "29px",
      },
    },
    thumbnailStyle: { fontFamily: "sans-serif", fontWeight: "900" },
  },
  {
    category: "Creative",
    name: "Business Title",
    htmlContent: "Business Title",
    style: {
      default: {
        fontSize: "24px",
        fontWeight: "500",
        color: "#1e3a8a", // Blue 900
        fontFamily: "'Times New Roman', serif",
        lineHeight: "29px",
      },
    },
  },
  {
    category: "Creative",
    name: "Huge Title",
    htmlContent: "Huge Title",
    style: {
      default: {
        fontSize: "64px",
        fontWeight: "800",
        color: "#312e81", // Indigo 900
        letterSpacing: "-1px",
        lineHeight: "77px",
      },
    },
  },
  {
    category: "Creative",
    name: "Luxury Title",
    htmlContent: "Luxury Title",
    style: {
      default: {
        fontSize: "48px",
        fontWeight: "400",
        color: "#e879f9", // Fuchsia 400
        fontFamily: "'Playfair Display', serif",
        lineHeight: "58px",
      },
    },
  },
  {
    category: "Creative",
    name: "Bold Title",
    htmlContent: "Bold Title",
    style: {
      default: {
        fontSize: "32px",
        fontWeight: "700",
        color: "#ef4444", // Red 500
        lineHeight: "38px",
      },
    },
  },
  {
    category: "Creative",
    name: "Classic Title",
    htmlContent: "Classic Title",
    style: {
      default: {
        fontSize: "32px",
        fontWeight: "400",
        color: "#9ca3af", // Gray 400
        lineHeight: "38px",
      },
    },
  },
  {
    category: "Creative",
    name: "Magazine Title",
    htmlContent: "MAGAZINE TITLE",
    style: {
      default: {
        fontSize: "36px",
        fontWeight: "700",
        color: "#16a34a", // Green 600
        fontFamily: "'Playfair Display', serif",
        textTransform: "uppercase",
        lineHeight: "43px",
      },
    },
  },
  {
    category: "Creative",
    name: "Game Title",
    htmlContent: "GAME TITLE",
    style: {
      default: {
        fontSize: "48px",
        fontWeight: "900",
        color: "transparent",
        fontFamily: "Verdana, sans-serif",
        textTransform: "uppercase",
        textStroke: { width: 2, color: "#0d9488" }, // Teal 600
        lineHeight: "58px",
      },
    },
    thumbnailStyle: {
      WebkitTextStroke: "1px #0d9488",
      color: "transparent",
      fontWeight: "900",
    },
  },
];

export const TitleTemplateGroups = TITLE_CONFIGS.reduce((acc, config) => {
  const group = acc.find((g) => g.category === config.category);
  const item = createTitle(config);
  if (group) {
    group.items.push({ ...item, name: config.name });
  } else {
    acc.push({
      category: config.category,
      items: [{ ...item, name: config.name }],
    });
  }
  return acc;
}, [] as Array<{ category: string; items: TemplateItem[] }>);
