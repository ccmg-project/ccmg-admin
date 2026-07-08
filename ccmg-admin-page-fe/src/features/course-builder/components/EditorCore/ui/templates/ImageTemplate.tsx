import React from "react";
import { Image } from "../../components"; // Import component Image của bạn
import { Image as ImageIcon } from "lucide-react"; // Dùng icon cho thumbnail
import { getThumbnailThemeColor } from "./utils/themeHelper";

// Base style cho button
const BASE_STYLE = {
  borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
  objectFit: "cover",
  zIndex: 10,
  boxShadow: "none",
  opacity: 100,
  borderWidth: 0,
  borderStyle: "solid",
  borderColor: "#000000",
};

// Type definition
type ImageConfig = {
  name: string;
  category: string;
  width: string;
  height: string;
  // Style config
  style?: {
    default?: Partial<typeof BASE_STYLE & { [key: string]: any }>;
    hover?: any;
  };
};


// helper function
const createImage = (config: ImageConfig) => {
  // Merge Style
  const mergedStyle = {
    default: {
      ...BASE_STYLE,
      ...config.style?.default,
    },
    hover: config.style?.hover || {},
  };

  const component = (
    <Image
      content={{
        src: "",
        alt: config.name,
        isNew: true,
      }}
      layout={{
        width: config.width,
        height: config.height,
        mobile: {},
      }}
      style={mergedStyle}
    />
  );

  const thumbnail = (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: getThumbnailThemeColor("#f3f4f6", "bg"),
        backgroundImage: "none",

        // --- ÁP DỤNG STYLE CỦA TEMPLATE ---
        // Radius
        borderTopLeftRadius: mergedStyle.default.borderRadius?.tl + "px",
        borderTopRightRadius: mergedStyle.default.borderRadius?.tr + "px",
        borderBottomLeftRadius: mergedStyle.default.borderRadius?.bl + "px",
        borderBottomRightRadius: mergedStyle.default.borderRadius?.br + "px",

        // Border
        borderWidth: mergedStyle.default.borderWidth + "px",
        borderStyle: mergedStyle.default.borderStyle,
        borderColor: getThumbnailThemeColor(mergedStyle.default.borderColor, "border"),

        // Shadow
        boxShadow: mergedStyle.default.boxShadow,

        // Opacity
        opacity: (mergedStyle.default.opacity || 100) / 100,
      }}
    >
      {/* Icon đại diện ở giữa */}
      <ImageIcon size={20} className="text-gray-400" strokeWidth={1.5} />
    </div>
  );

  return { component, thumbnail };
};

// Configuration List
const IMAGE_CONFIGS: ImageConfig[] = [
  // --- GROUP: BASIC RATIOS (Tỷ lệ khung hình) ---
  {
    category: "Basic Ratios",
    name: "Square (1:1)",
    width: "200px",
    height: "200px",
    style: { default: {} },
  },
  {
    category: "Basic Ratios",
    name: "Portrait (3:4)",
    width: "200px",
    height: "266px",
    style: { default: {} },
  },
  {
    category: "Basic Ratios",
    name: "Landscape (16:9)",
    width: "240px",
    height: "135px",
    style: { default: {} },
  },

  // --- GROUP: SHAPES (Hình dáng) ---
  {
    category: "Shapes",
    name: "Circle Avatar",
    width: "150px",
    height: "150px",
    style: {
      default: {
        // Bo tròn cực đại để thành hình tròn
        borderRadius: { tl: 100, tr: 100, bl: 100, br: 100 },
      },
    },
  },
  {
    category: "Shapes",
    name: "Rounded Card",
    width: "200px",
    height: "200px",
    style: {
      default: {
        borderRadius: { tl: 16, tr: 16, bl: 16, br: 16 },
      },
    },
  },
  {
    category: "Shapes",
    name: "Leaf Shape",
    width: "200px",
    height: "200px",
    style: {
      default: {
        // Bo góc chéo tạo hình chiếc lá
        borderRadius: { tl: 0, tr: 50, bl: 0, br: 50 },
      },
    },
  },

  // --- GROUP: FRAMES & BORDERS (Viền & Khung) ---
  {
    category: "Frames",
    name: "Polaroid",
    width: "220px",
    height: "260px",
    style: {
      default: {
        borderWidth: 12,
        borderColor: "#ffffff",
        borderRadius: { tl: 2, tr: 2, bl: 2, br: 2 },
        boxShadow:
          "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)", // Bóng đổ
      },
    },
  },
  {
    category: "Frames",
    name: "Thick Stroke",
    width: "200px",
    height: "200px",
    style: {
      default: {
        borderWidth: 6,
        borderColor: "#111827", // Viền đen đậm
      },
    },
  },
  {
    category: "Frames",
    name: "Offset Border",
    width: "200px",
    height: "200px",
    style: {
      default: {
        borderWidth: 4,
        borderColor: "#3b82f6", // Viền xanh
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
        borderStyle: "dashed", // Viền đứt nét
      },
    },
  },

  // --- GROUP: EFFECTS (Hiệu ứng) ---
  {
    category: "Effects",
    name: "Soft Shadow",
    width: "200px",
    height: "200px",
    style: {
      default: {
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
        boxShadow:
          "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
      },
    },
  },
  {
    category: "Effects",
    name: "3D Lift",
    width: "200px",
    height: "200px",
    style: {
      default: {
        borderRadius: { tl: 12, tr: 12, bl: 12, br: 12 },
        boxShadow: "10px 10px 0px #1f2937", // Bóng cứng lệch
        borderWidth: 2,
        borderColor: "#1f2937",
      },
    },
  },
];

// Export Grouped Templates
export const ImageTemplateGroups = Object.entries(
  IMAGE_CONFIGS.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    const { component, thumbnail } = createImage(config);
    acc[config.category].push({
      name: config.name,
      component: component,
      thumbnail: thumbnail,
    });
    return acc;
  }, {} as Record<string, Array<{ name: string; component: React.ReactNode; thumbnail: React.ReactNode }>>)
).map(([category, items]) => ({
  category,
  items,
}));
