import React from "react";
import { Text } from "../../components"; // Import component Text của bạn
import { getThumbnailThemeColor } from "./utils/themeHelper";
import type { TemplateItem, TemplateStyleConfig } from "./types";

// Base style cho Text
const BASE_STYLE = {
  fontSize: 16,
  fontFamily: "Inter, sans-serif",
  fontWeight: "400",
  color: "#374151", // Gray 700
  textAlign: "left",
  lineHeight: "24px",
  letterSpacing: "normal",
  textDecoration: "none",
  fontStyle: "normal",
  margin: { t: 0, b: 0, l: 0, r: 0 },
  padding: { t: 0, b: 0, l: 0, r: 0 },
  textShadow: "none",
  zIndex: 10,
};

// Type definition
type TextTemplateStyle = typeof BASE_STYLE & {
  textTransform?: React.CSSProperties["textTransform"];
  background?: string;
  backgroundClip?: React.CSSProperties["backgroundClip"];
  WebkitBackgroundClip?: React.CSSProperties["WebkitBackgroundClip"];
  WebkitTextFillColor?: React.CSSProperties["WebkitTextFillColor"];
  borderLeft?: string;
  paddingLeft?: string | number;
};

type TextConfig = {
  name: string;
  htmlContent: string; // Nội dung HTML của text
  category: string;
  width?: string;
  style?: TemplateStyleConfig<TextTemplateStyle>;
};

// helper function
const createText = (config: TextConfig) => {
  const defaultStyle = {
    ...BASE_STYLE,
    ...config.style?.default,
  } as TextTemplateStyle;
  const mergedStyle = {
    default: defaultStyle,
    hover: config.style?.hover || {},
  };

  const component = (
    <Text
      content={{ text: config.htmlContent, isNew: true }}
      layout={{ width: config.width || "100%", height: "auto", mobile: {} }}
      style={mergedStyle}
    />
  );

  // Prepare safe thumbnail style
  const thumbnailStyle: React.CSSProperties = {
    ...(defaultStyle as unknown as React.CSSProperties),
    fontSize: defaultStyle.fontSize,
    padding: "4px 8px", // Force string override
    margin: 0, // Force number margin
    width: "100%",
    cursor: "grab",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    textAlign: "center", // Default center for thumbnail
    // Basic overrides
    textTransform: defaultStyle.textTransform,
    fontStyle: defaultStyle.fontStyle,
    textShadow: defaultStyle.textShadow,
    letterSpacing: defaultStyle.letterSpacing,
  };

  // Specific overrides if present
  if (defaultStyle.textAlign) {
    thumbnailStyle.textAlign =
      defaultStyle.textAlign as React.CSSProperties["textAlign"];
  }
  if (defaultStyle.background) {
    thumbnailStyle.background = getThumbnailThemeColor(
      defaultStyle.background,
      "bg",
    );
  }
  if (defaultStyle.backgroundClip) {
    thumbnailStyle.backgroundClip = defaultStyle.backgroundClip;
  }
  if (defaultStyle.WebkitBackgroundClip) {
    thumbnailStyle.WebkitBackgroundClip = defaultStyle.WebkitBackgroundClip;
  }
  if (defaultStyle.WebkitTextFillColor) {
    thumbnailStyle.WebkitTextFillColor = defaultStyle.WebkitTextFillColor;
  }
  if (defaultStyle.color) {
    thumbnailStyle.color = getThumbnailThemeColor(defaultStyle.color, "text");
  }
  if (defaultStyle.borderLeft) {
    thumbnailStyle.borderLeft = defaultStyle.borderLeft;
    thumbnailStyle.paddingLeft = defaultStyle.paddingLeft || "8px";
  }

  const thumbnail = (
    <div
      style={thumbnailStyle}
      dangerouslySetInnerHTML={{ __html: config.htmlContent }}
    />
  );

  return {
    component,
    thumbnail,
  };
};

// Configuration List
const TEXT_CONFIGS: TextConfig[] = [
  // --- GROUP: SUBTITLES (Tiêu đề phụ) ---
  {
    category: "Subtitles",
    name: "Eyebrow Uppercase",
    htmlContent: "GIẢI PHÁP TOÀN DIỆN",
    width: "300px",
    style: {
      default: {
        fontSize: 14,
        fontWeight: "700",
        color: "#2563eb", // Primary Blue
        textAlign: "center",
        textTransform: "uppercase",
        letterSpacing: "2px",
      },
    },
  },
  {
    category: "Subtitles",
    name: "Lead Text",
    htmlContent:
      "Chúng tôi mang đến những công cụ tốt nhất giúp bạn tối ưu hóa quy trình làm việc.",
    width: "500px",
    style: {
      default: {
        fontSize: 20,
        fontWeight: "400",
        color: "#4b5563", // Gray 600
        textAlign: "center",
        lineHeight: "32px",
      },
    },
  },

  // --- GROUP: PARAGRAPHS (Đoạn văn) ---
  {
    category: "Paragraphs",
    name: "Standard Body",
    htmlContent:
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam.",
    width: "450px",
    style: {
      default: {
        fontSize: 16,
        color: "#374151",
        textAlign: "justify",
        lineHeight: "26px",
      },
    },
  },
  {
    category: "Paragraphs",
    name: "Info Badge",
    htmlContent: "ⓘ Thông tin quan trọng",
    width: "350px",
    style: {
      default: {
        fontSize: 16,
        fontWeight: "500",
        color: "#3b82f6", // Blue 600
        textAlign: "left",
      },
    },
  },

  // --- GROUP: QUOTES (Trích dẫn) ---
  {
    category: "Quotes",
    name: "Blockquote",
    htmlContent: "“Sự đơn giản là định nghĩa của sự tinh tế thực sự.”",
    width: "400px",
    style: {
      default: {
        fontSize: 18,
        fontStyle: "italic",
        color: "#4b5563",
        lineHeight: "28px",
      },
    },
  },
  {
    category: "Quotes",
    name: "Testimonial",
    htmlContent: "“Dịch vụ tuyệt vời! Đội ngũ hỗ trợ nhiệt tình.”",
    width: "400px",
    style: {
      default: {
        fontSize: 16,
        fontWeight: "500",
        color: "#111827",
        textAlign: "center",
        fontFamily: "'Georgia', serif",
        lineHeight: "24px",
      },
    },
  },

  // --- GROUP: LISTS (Danh sách) ---
  {
    category: "Lists",
    name: "Checklist",
    htmlContent: "✅ Tính năng nổi bật<br>✅ Hiệu suất cao",
    width: "300px",
    style: {
      default: {
        fontSize: 16,
        color: "#374151",
        lineHeight: "30px",
      },
    },
  },
  {
    category: "Lists",
    name: "Bullet List",
    htmlContent: "• Bước 1: Đăng ký<br>• Bước 2: Cấu hình",
    width: "300px",
    style: {
      default: {
        fontSize: 16,
        color: "#374151",
        lineHeight: "30px",
      },
    },
  },

  // --- GROUP: DETAILS (Chi tiết nhỏ) ---
  {
    category: "Details",
    name: "Caption",
    htmlContent: "Hình 1.1 - Mô hình 2024",
    width: "300px",
    style: {
      default: {
        fontSize: 14,
        color: "#6b7280", // Gray 500
        fontStyle: "italic",
        textAlign: "center",
      },
    },
  },
  {
    category: "Details",
    name: "Copyright",
    htmlContent: "© 2024 Your Company.",
    width: "300px",
    style: {
      default: {
        fontSize: 12,
        color: "#9ca3af", // Gray 400
        textAlign: "center",
      },
    },
  },
  {
    category: "Details",
    name: "Tag Pill",
    htmlContent: "#Marketing",
    width: "100px",
    style: {
      default: {
        fontSize: 12,
        fontWeight: "600",
        color: "#1e40af", // Blue 800
        background: "#dbeafe", // Blue 100
        // padding: "4px 12px",
        borderRadius: "9999px",
        display: "inline-block",
        textAlign: "center",
      },
    },
  },

  // --- GROUP: CREATIVE (Sáng tạo) ---
  {
    category: "Creative",
    name: "Highlight",
    htmlContent: "Ưu đãi -50%",
    width: "300px",
    style: {
      default: {
        fontSize: 18,
        fontWeight: "700",
        color: "#000000",
        background: "#fde047", // Yellow 300
        textAlign: "center",
      },
    },
  },
  {
    category: "Creative",
    name: "Sale Badge",
    htmlContent: "🔥 HOT DEAL",
    width: "150px",
    style: {
      default: {
        fontSize: 14,
        fontWeight: "700",
        color: "#ffffff",
        background: "#ef4444", // Red 500
        borderRadius: "4px",
        textAlign: "center",
        letterSpacing: "1px",
      },
    },
  },
  {
    category: "Creative",
    name: "Alert Box",
    htmlContent: "💡 <strong>Mẹo:</strong> Đăng ký ngay để nhận quà!",
    width: "400px",
    style: {
      default: {
        fontSize: 16,
        color: "#1e40af", // Blue 800
        background: "#eff6ff", // Blue 50
        border: "1px solid #bfdbfe", // Blue 200
        borderRadius: "6px",
        textAlign: "left",
      },
    },
  },
  {
    category: "Creative",
    name: "Gradient Text",
    htmlContent: "MARKETING 4.0",
    width: "400px",
    style: {
      default: {
        fontSize: 36,
        fontWeight: "900",
        textAlign: "center",
        background: "linear-gradient(to right, #ec4899, #8b5cf6)",
        backgroundClip: "text",
        WebkitBackgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      },
    },
  },
];

// Export Grouped Templates
export const TextTemplateGroups = Object.entries(
  TEXT_CONFIGS.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    const { component, thumbnail } = createText(config);
    acc[config.category].push({
      name: config.name,
      component,
      thumbnail,
    });
    return acc;
  }, {} as Record<string, TemplateItem[]>)
).map(([category, items]) => ({
  category,
  items,
}));
