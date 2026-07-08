import { Button } from "../../components";

// Base style cho button
const BASE_STYLE = {
  fontSize: 16,
  fontFamily: "Inter, sans-serif",
  fontWeight: "600",
  borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
  borderWidth: 0,
  borderStyle: "solid",
  verticalAlign: "center",
  textAlign: "center",
  zIndex: 10,
  boxShadow: "none",
  backgroundType: "solid",
  gradientAngle: 90,
};

// Type definition
type ButtonConfig = {
  name: string;
  text: string;
  width: string;
  height: string;
  category: string;
  style?: {
    default?: Partial<
      typeof BASE_STYLE & {
        background: string;
        color: string;
        borderColor?: string;
        gradientColor1?: string;
        gradientColor2?: string;
      }
    >;
    hover?: any;
    active?: any;
  };
};

// helper function
const createButton = (config: ButtonConfig) => {
  const mergedStyle = {
    default: {
      ...BASE_STYLE,
      gradientColor1: config.style?.default?.background || "#3b82f6",
      gradientColor2: config.style?.default?.background || "#3b82f6",
      borderColor:
        config.style?.default?.borderColor ||
        config.style?.default?.background ||
        "#000000",
      ...config.style?.default,
    },
    hover: config.style?.hover || {},
    active: config.style?.active || {},
  };

  const component = (
    <Button
      content={{ text: config.text, actions: [], isNew: true }}
      layout={{ width: config.width, height: config.height, mobile: {} }}
      style={mergedStyle}
    />
  );

  const backgroundStyle =
    mergedStyle.default.backgroundType === "gradient"
      ? `linear-gradient(${mergedStyle.default.gradientAngle}deg, ${mergedStyle.default.gradientColor1}, ${mergedStyle.default.gradientColor2})`
      : mergedStyle.default.background;

  // Create thumbnail as plain button with styles for preview
  const thumbnail = (
    <button
      style={{
        fontSize: mergedStyle.default.fontSize,
        fontFamily: mergedStyle.default.fontFamily,
        fontWeight: mergedStyle.default.fontWeight,
        color: mergedStyle.default.color,
        background: backgroundStyle,
        border: `${mergedStyle.default.borderWidth}px ${mergedStyle.default.borderStyle} ${mergedStyle.default.borderColor}`,
        borderRadius:
          typeof mergedStyle.default.borderRadius === "object"
            ? `${mergedStyle.default.borderRadius.tl}px ${mergedStyle.default.borderRadius.tr}px ${mergedStyle.default.borderRadius.br}px ${mergedStyle.default.borderRadius.bl}px`
            : `${mergedStyle.default.borderRadius}px`,
        padding: "8px 16px",
        cursor: "pointer",
        boxShadow: mergedStyle.default.boxShadow,
        textAlign: "center",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {config.text}
    </button>
  );

  return {
    component,
    thumbnail,
  };
};

// Configuration List
const BUTTON_CONFIGS: ButtonConfig[] = [
  // Standard Buttons
  {
    category: "Standard Buttons",
    name: "Primary",
    text: "Bắt đầu ngay",
    width: "150px",
    height: "48px",
    style: {
      default: {
        background: "#2563eb",
        color: "#ffffff",
      },
    },
  },
  {
    category: "Standard Buttons",
    name: "Secondary",
    text: "Tìm hiểu thêm",
    width: "160px",
    height: "48px",
    style: {
      default: {
        background: "transparent",
        color: "#2563eb",
        borderWidth: 2,
        borderColor: "#2563eb",
      },
      hover: {
        background: "#2563eb",
        color: "#ffffff",
      },
    },
  },
  {
    category: "Standard Buttons",
    name: "Success",
    text: "Xác nhận",
    width: "140px",
    height: "48px",
    style: {
      default: {
        background: "#10b981",
        color: "#ffffff",
      },
    },
  },
  {
    category: "Standard Buttons",
    name: "Danger",
    text: "Xóa",
    width: "120px",
    height: "48px",
    style: {
      default: {
        background: "#ef4444",
        color: "#ffffff",
      },
    },
  },

  // Special Effects
  {
    category: "Special Effects",
    name: "Gradient",
    text: "Khám phá ngay",
    width: "170px",
    height: "52px",
    style: {
      default: {
        background: "#8b5cf6",
        color: "#ffffff",
        fontWeight: "700",
        borderRadius: { tl: 12, tr: 12, bl: 12, br: 12 },
        boxShadow: "0 4px 12px rgba(59, 130, 246, 0.3)",
        gradientColor1: "#3b82f6",
        gradientColor2: "#8b5cf6",
        gradientAngle: 135,
        backgroundType: "gradient" as const,
      },
    },
  },
  {
    category: "Special Effects",
    name: "Large CTA",
    text: "Đăng ký miễn phí",
    width: "200px",
    height: "56px",
    style: {
      default: {
        background: "#ea580c",
        color: "#ffffff",
        fontSize: 18,
        fontWeight: "700",
        borderRadius: { tl: 12, tr: 12, bl: 12, br: 12 },
        boxShadow: "0 6px 20px rgba(234, 88, 12, 0.4)",
      },
    },
  },
  {
    category: "Special Effects",
    name: "3D Red",
    text: "Mua ngay",
    width: "150px",
    height: "50px",
    style: {
      default: {
        background: "#e11d48",
        color: "#ffffff",
        fontSize: 16,
        fontWeight: "700",
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
        boxShadow:
          "0 4px 0 #be123c, 0 8px 16px rgba(225, 29, 72, 0.3), inset 0 -2px 0 rgba(0,0,0,0.2)",
      },
      hover: {
        background: "#be123c",
        boxShadow: "0 2px 0 #881337", // Bóng thấp xuống khi hover
        transform: "translateY(2px)", // Giả lập cảm giác nhấn
      },
    },
  },
  {
    category: "Special Effects",
    name: "Flash Sale",
    text: "⚡ FLASH SALE",
    width: "180px",
    height: "52px",
    style: {
      default: {
        background: "#f59e0b",
        color: "#ffffff",
        fontSize: 16,
        fontWeight: "800",
        borderRadius: { tl: 6, tr: 6, bl: 6, br: 6 },
        borderWidth: 2,
        borderColor: "#ffffff",
        boxShadow: "0 4px 15px rgba(245, 158, 11, 0.4)",
      },
    },
  },
  {
    category: "Special Effects",
    name: "Pill Gradient",
    text: "Liên hệ ngay",
    width: "160px",
    height: "48px",
    style: {
      default: {
        background: "#8b5cf6",
        color: "#ffffff",
        borderRadius: { tl: 50, tr: 50, bl: 50, br: 50 },
        boxShadow: "0 8px 20px -4px rgba(139, 92, 246, 0.5)",
        gradientColor1: "#8b5cf6",
        gradientColor2: "#ec4899",
        gradientAngle: 45,
        backgroundType: "gradient" as const,
      },
    },
  },
  {
    category: "Special Effects",
    name: "Neon",
    text: "Neon Button",
    width: "160px",
    height: "48px",
    style: {
      default: {
        background: "#000000",
        color: "#00ff9d",
        fontSize: 16,
        fontWeight: "700",
        borderWidth: 2,
        borderColor: "#00ff9d",
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
        boxShadow:
          "0 0 10px #00ff9d, 0 0 20px #00ff9d, 0 0 30px rgba(0, 255, 157, 0.4)",
      },
      hover: {
        background: "#00ff9d",
        color: "#000000",
        boxShadow:
          "0 0 15px #00ff9d, 0 0 30px #00ff9d, 0 0 45px rgba(0, 255, 157, 0.6)",
      },
    },
  },

  // Social & Contact
  {
    category: "Social & Contact",
    name: "Zalo",
    text: "Chat Zalo",
    width: "150px",
    height: "48px",
    style: {
      default: {
        background: "#0068FF",
        color: "#ffffff",
        fontSize: 15,
        fontWeight: "600",
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
      },
    },
  },
  {
    category: "Social & Contact",
    name: "Call Now",
    text: "📞 Gọi ngay",
    width: "150px",
    height: "48px",
    style: {
      default: {
        background: "#dc2626",
        color: "#ffffff",
        fontSize: 15,
        fontWeight: "700",
        borderRadius: { tl: 25, tr: 25, bl: 25, br: 25 },
        boxShadow: "0 4px 12px rgba(220, 38, 38, 0.3)",
      },
      hover: {
        background: "#b91c1c",
        boxShadow: "0 6px 16px rgba(220, 38, 38, 0.4)",
      },
    },
  },
  {
    category: "Social & Contact",
    name: "Share",
    text: "📤 Chia sẻ",
    width: "130px",
    height: "44px",
    style: {
      default: {
        background: "#3b82f6",
        color: "#ffffff",
        fontSize: 14,
      },
      hover: {
        background: "#2563eb",
      },
    },
  },
  {
    category: "Social & Contact",
    name: "Heart Like",
    text: "❤️ Yêu thích",
    width: "140px",
    height: "44px",
    style: {
      default: {
        background: "transparent",
        color: "#ec4899",
        borderWidth: 2,
        borderColor: "#ec4899",
        borderRadius: { tl: 25, tr: 25, bl: 25, br: 25 },
      },
      hover: {
        background: "#ec4899",
        color: "#ffffff",
      },
    },
  },

  // Icon + Text
  {
    category: "Icon + Text",
    name: "Download",
    text: "⬇️ Tải xuống",
    width: "160px",
    height: "48px",
    style: {
      default: {
        background: "#059669",
        color: "#ffffff",
      },
      hover: {
        background: "#047857",
      },
    },
  },
  {
    category: "Icon + Text",
    name: "Play Video",
    text: "▶️ Xem video",
    width: "150px",
    height: "48px",
    style: {
      default: {
        background: "#dc2626",
        color: "#ffffff",
        borderRadius: { tl: 25, tr: 25, bl: 25, br: 25 },
      },
      hover: {
        background: "#b91c1c",
      },
    },
  },
  {
    category: "Icon + Text",
    name: "Add to Cart",
    text: "🛒 Thêm vào giỏ",
    width: "180px",
    height: "50px",
    style: {
      default: {
        background: "#f59e0b",
        color: "#ffffff",
        fontSize: 16,
        fontWeight: "700",
      },
      hover: {
        background: "#d97706",
      },
    },
  },

  // Icon Only
  {
    category: "Icon Only",
    name: "Menu Icon",
    text: "☰",
    width: "50px",
    height: "50px",
    style: {
      default: {
        background: "#1f2937",
        color: "#ffffff",
        fontSize: 24,
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
      },
      hover: {
        background: "#374151",
      },
    },
  },
  {
    category: "Icon Only",
    name: "Close Icon",
    text: "✕",
    width: "44px",
    height: "44px",
    style: {
      default: {
        background: "#ef4444",
        color: "#ffffff",
        fontSize: 20,
        fontWeight: "700",
        borderRadius: { tl: 50, tr: 50, bl: 50, br: 50 },
      },
      hover: {
        background: "#dc2626",
      },
    },
  },
  {
    category: "Icon Only",
    name: "Search Icon",
    text: "🔍",
    width: "48px",
    height: "48px",
    style: {
      default: {
        background: "#6366f1",
        color: "#ffffff",
        fontSize: 20,
        borderRadius: { tl: 50, tr: 50, bl: 50, br: 50 },
      },
      hover: {
        background: "#4f46e5",
      },
    },
  },
  {
    category: "Icon Only",
    name: "Plus Icon",
    text: "➕",
    width: "50px",
    height: "50px",
    style: {
      default: {
        background: "#10b981",
        color: "#ffffff",
        fontSize: 24,
        borderRadius: { tl: 50, tr: 50, bl: 50, br: 50 },
        boxShadow: "0 4px 8px rgba(16, 185, 129, 0.3)",
      },
      hover: {
        background: "#059669",
        boxShadow: "0 6px 12px rgba(16, 185, 129, 0.4)",
      },
    },
  },
  {
    category: "Icon Only",
    name: "Settings Icon",
    text: "⚙️",
    width: "46px",
    height: "46px",
    style: {
      default: {
        background: "#64748b",
        color: "#ffffff",
        fontSize: 22,
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
      },
      hover: {
        background: "#475569",
      },
    },
  },

  // Special Styles
  {
    category: "Special Styles",
    name: "Elegant Black",
    text: "Premium",
    width: "160px",
    height: "52px",
    style: {
      default: {
        background: "#18181b",
        color: "#ffffff",
        fontSize: 15,
        fontWeight: "600",
        borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
        borderWidth: 1,
        borderColor: "#52525b",
      },
      hover: {
        background: "#27272a",
        borderColor: "#71717a",
      },
    },
  },
];

// Export Grouped Templates
export const ButtonTemplateGroups = Object.entries(
  BUTTON_CONFIGS.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    const { component, thumbnail } = createButton(config);
    acc[config.category].push({
      name: config.name,
      component,
      thumbnail,
    });
    return acc;
  }, {} as Record<string, Array<{ name: string; component: React.ReactElement; thumbnail: React.ReactElement }>>)
).map(([category, items]) => ({
  category,
  items,
}));
