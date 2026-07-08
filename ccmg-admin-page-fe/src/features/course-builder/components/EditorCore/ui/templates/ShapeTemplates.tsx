import React from "react";
import { Shape } from "../../components"; // Import component Shape của bạn
import { SVGShapes } from "../../utils/SVGShapes"; // Import bộ sưu tập hình SVG
import { getThumbnailThemeColor } from "./utils/themeHelper";

// base style mặc định
const BASE_STYLE = {
  shapeName: "Circle",
  color: "#e5e7eb", // Gray 200
  imageUrl: "",
  strokeColor: "transparent",
  strokeWidth: 0,
  opacity: 100,
  rotation: 0,
  width: "100px",
  height: "100px",
  zIndex: 10,
};

// type Definition
type ShapeConfig = {
  name: string;
  category: string;
  shapeName: string;
  style?: {
    default?: Partial<typeof BASE_STYLE & { [key: string]: any }>;
    hover?: any;
  };
};

// helper function
const createShapeTemplate = (config: ShapeConfig) => {
  // Merge Style
  const mergedStyle = {
    default: {
      ...BASE_STYLE,
      ...config.style?.default,
    },
    hover: config.style?.hover || {},
  };

  const { color, imageUrl, strokeColor, strokeWidth, width, height, opacity } =
    mergedStyle.default;

  const shapeProps = {
    content: {
      shapeName: config.shapeName,
      imageUrl: imageUrl,
      actions: [],
      isNew: true,
    },
    layout: {
      width: width,
      height: height,
      rotation: 0,
      mobile: {},
    },
    style: {
      default: {
        color: color,
        strokeColor: strokeColor,
        strokeWidth: strokeWidth,
        opacity: opacity,
        zIndex: mergedStyle.default.zIndex,
      },
      hover: {},
      active: {},
    },
  };

  // Component thật
  const component = <Shape {...shapeProps} />;

  // Thumbnail
  const ShapeSVG = SVGShapes[config.shapeName] || SVGShapes.Circle;

  const thumbnail = (
    <div
      className="w-full h-[80px] flex items-center justify-center p-2"
      style={{ opacity: opacity / 100 }}
    >
      <div
        style={{
          width: parseInt(height) < 10 ? "40px" : "40px",
          height: parseInt(height) < 10 ? "2px" : "40px",
          aspectRatio:
            parseInt(height) < 10
              ? "auto"
              : parseInt(width) > parseInt(height)
                ? "2/1"
                : "1/1",
        }}
      >
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 24 24"
          preserveAspectRatio="none"
          style={{ display: "block", overflow: "visible" }}
        >
          <defs>
            {imageUrl && (
              <pattern
                id={`thumb-${config.name.replace(/\s/g, "")}`}
                patternUnits="objectBoundingBox"
                width="1"
                height="1"
              >
                {/* Fake image using gradient instead of loading real image */}
                <rect width="24" height="24" fill="url(#fakeImageGradient)" />
              </pattern>
            )}
            {/* Reusable gradient pattern to simulate image */}
            <linearGradient
              id="fakeImageGradient"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop
                offset="0%"
                style={{ stopColor: "#e5e7eb", stopOpacity: 1 }}
              />
              <stop
                offset="50%"
                style={{ stopColor: "#9ca3af", stopOpacity: 1 }}
              />
              <stop
                offset="100%"
                style={{ stopColor: "#6b7280", stopOpacity: 1 }}
              />
            </linearGradient>
          </defs>

          <ShapeSVG
            fill={
              imageUrl
                ? `url(#thumb-${config.name.replace(/\s/g, "")})`
                : getThumbnailThemeColor(color, "text")
            }
            stroke={
              getThumbnailThemeColor(strokeColor, "text") || "transparent"
            }
            strokeWidth={strokeWidth || 0}
          />
        </svg>
      </div>
    </div>
  );

  return { component, thumbnail };
};

// shape templates
const SHAPE_TEMPLATES: ShapeConfig[] = [
  // --- NHÓM 1: BASIC GEOMETRIC (Hình khối cơ bản) ---
  {
    category: "Basic Shapes",
    name: "Circle Filled",
    shapeName: "Circle",
    style: {
      default: {
        color: "#3b82f6", // Blue
        width: "100px",
        height: "100px",
      },
    },
  },
  {
    category: "Basic Shapes",
    name: "Square Filled",
    shapeName: "Square", // Đảm bảo SVGShapes có 'Square'
    style: {
      default: {
        color: "#ef4444", // Red
        width: "100px",
        height: "100px",
      },
    },
  },
  {
    category: "Basic Shapes",
    name: "Triangle",
    shapeName: "Triangle", // Đảm bảo SVGShapes có 'Triangle'
    style: {
      default: {
        color: "#10b981", // Green
        width: "100px",
        height: "100px",
      },
    },
  },
  {
    category: "Basic Shapes",
    name: "Rectangle",
    shapeName: "Square", // Dùng Square nhưng chỉnh width > height
    style: {
      default: {
        color: "#f59e0b", // Amber
        width: "150px",
        height: "80px",
      },
    },
  },

  // --- NHÓM 2: OUTLINES (Viền) ---
  {
    category: "Outlines",
    name: "Circle Ring",
    shapeName: "Circle",
    style: {
      default: {
        color: "transparent",
        strokeColor: "#3b82f6",
        strokeWidth: 1, // SVG stroke width (relative to viewBox 24)
        width: "100px",
        height: "100px",
      },
    },
  },
  {
    category: "Outlines",
    name: "Square Frame",
    shapeName: "Square",
    style: {
      default: {
        color: "transparent",
        strokeColor: "#111827",
        strokeWidth: 1,
        width: "100px",
        height: "100px",
      },
    },
  },
  {
    category: "Outlines",
    name: "Dashed Box",
    shapeName: "Square",
    style: {
      default: {
        color: "rgba(59, 130, 246, 0.1)", // Nền xanh rất nhạt
        strokeColor: "#3b82f6",
        strokeWidth: 0.5,
        width: "120px",
        height: "80px",
        // Lưu ý: SVG strokeDasharray cần được hỗ trợ trong ShapeSVG nếu muốn nét đứt
        // Ở đây giả lập bằng opacity thấp và viền mỏng
      },
    },
  },

  // --- NHÓM 3: IMAGE MASKS (Ảnh theo hình) ---
  {
    category: "Image Masks",
    name: "Circle Avatar",
    shapeName: "Circle",
    style: {
      default: {
        width: "100px",
        height: "100px",
        strokeColor: "#ffffff",
        strokeWidth: 0.5,
      },
    },
  },
  {
    category: "Image Masks",
    name: "Hexagon Image",
    shapeName: "Hexagon", // Cần có trong SVGShapes
    style: {
      default: {
        width: "120px",
        height: "120px",
      },
    },
  },
  {
    category: "Image Masks",
    name: "Heart Photo",
    shapeName: "Heart", // Cần có trong SVGShapes
    style: {
      default: {
        width: "100px",
        height: "100px",
      },
    },
  },

  // --- NHÓM 4: DECORATIVE (Trang trí) ---
  {
    category: "Decorative",
    name: "Star Rating",
    shapeName: "Star", // Cần có trong SVGShapes
    style: {
      default: {
        color: "#eab308", // Yellow
        width: "80px",
        height: "80px",
      },
    },
  },
  {
    category: "Decorative",
    name: "Divider Line",
    shapeName: "Square",
    style: {
      default: {
        color: "#000", // Gray 300
        width: "200px",
        height: "1px", // Chiều cao nhỏ để tạo thành đường kẻ
      },
    },
  },
  {
    category: "Decorative",
    name: "Blob Organic",
    shapeName: "Blob",
    style: {
      default: {
        color: "#ec4899",
        opacity: 50,
        width: "120px",
        height: "100px",
      },
    },
  },
];

// export group templates
export const ShapeTemplateGroups = Object.entries(
  SHAPE_TEMPLATES.reduce(
    (acc, config) => {
      if (!acc[config.category]) {
        acc[config.category] = [];
      }
      const { component, thumbnail } = createShapeTemplate(config);
      acc[config.category].push({
        name: config.name,
        component: component,
        thumbnail: thumbnail,
      });
      return acc;
    },
    {} as Record<
      string,
      Array<{
        name: string;
        component: React.ReactNode;
        thumbnail: React.ReactNode;
      }>
    >,
  ),
).map(([category, items]) => ({
  category,
  items,
}));
