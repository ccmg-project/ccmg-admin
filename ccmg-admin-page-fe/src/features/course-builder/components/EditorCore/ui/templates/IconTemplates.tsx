import React from "react";
import { Icon } from "../../components"; 
import * as Icons from "lucide-react"; 
import { getThumbnailThemeColor } from "./utils/themeHelper";

// base style
const BASE_STYLE = {
  viewMode: "default",
  shape: "circle",
  size: 32,
  primaryColor: "#3b82f6",
  secondaryColor: "#ffffff",
  padding: 8,
  radius: { tl: 8, tr: 8, bl: 8, br: 8 },
  strokeWidth: 2,
  zIndex: 10,
  textAlign: "center",
  verticalAlign: "center",
  width: "60px",
  height: "60px",
};

// type definition
type IconConfig = {
  name: string;
  category: string;
  iconName: string; 
  style?: {
    default?: Partial<typeof BASE_STYLE & { [key: string]: any }>;
    hover?: any;
  };
};

// helper function
const createIconTemplate = (config: IconConfig) => {
  // Merge Style
  const mergedStyle = {
    default: {
      ...BASE_STYLE,
      ...config.style?.default,
    },
    hover: config.style?.hover || {},
  };

  const {
    viewMode,
    shape,
    primaryColor,
    secondaryColor,
    padding,
    radius,
    strokeWidth,
    width,
    height,
  } = mergedStyle.default;

  const iconProps = {
    content: {
      iconName: config.iconName,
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
        viewMode,
        shape,
        size: mergedStyle.default.size,
        primaryColor,
        secondaryColor,
        padding,
        radius,
        strokeWidth,
        zIndex: mergedStyle.default.zIndex,
        textAlign: mergedStyle.default.textAlign,
      },
      hover: {},
      active: {},
    },
  };

  // Component 
  const component = <Icon {...iconProps} />;

  // Thumbnail 
  const IconComp = (Icons as any)[config.iconName] || Icons.HelpCircle;

  const thumbnailStyle: React.CSSProperties = {
    width: "40px",
    height: "40px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px",
    borderRadius:
      shape === "circle"
        ? "50%"
        : typeof radius === "object"
        ? `${radius?.tl}px ${radius?.tr}px ${radius?.br}px ${radius?.bl}px`
        : `${radius}px`,
    transition: "all 0.2s",
  };

  // Xử lý màu sắc dựa trên viewMode
  let activePrimary = getThumbnailThemeColor(primaryColor, "text");
  let activeSecondary = secondaryColor;

  if (viewMode === "stacked") {
    thumbnailStyle.backgroundColor = activePrimary;
    thumbnailStyle.color = activeSecondary;
  } else if (viewMode === "framed") {
    thumbnailStyle.backgroundColor = "transparent";
    thumbnailStyle.border = `2px solid ${activePrimary}`;
    thumbnailStyle.color = activePrimary;
  } else {
    thumbnailStyle.backgroundColor = "transparent";
    thumbnailStyle.color = activePrimary;
  }

  const thumbnail = (
    <div className="w-full h-[70px] flex items-center justify-center">
      <div style={thumbnailStyle}>
        <IconComp size={20} strokeWidth={strokeWidth} />
      </div>
    </div>
  );

  return { component, thumbnail };
};

// icon templates
const ICON_TEMPLATES: IconConfig[] = [
  // --- NHÓM 1: KHÓA HỌC & GIÁO DỤC (Education) ---
  {
    category: "Education & Course",
    name: "Thời lượng (Clock)",
    iconName: "Clock",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#22c55e", // Green
        size: 32,
      },
    },
  },
  {
    category: "Education & Course",
    name: "Học trực tuyến (Video)",
    iconName: "Video",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#22c55e",
        size: 32,
      },
    },
  },
  {
    category: "Education & Course",
    name: "Giáo trình (Book)",
    iconName: "BookOpen",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#22c55e",
        size: 32,
      },
    },
  },
  {
    category: "Education & Course",
    name: "Chứng chỉ (Award)",
    iconName: "Award",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#22c55e",
        size: 32,
      },
    },
  },
  {
    category: "Education & Course",
    name: "Kiến thức (File Text)",
    iconName: "FileText",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#e0f2fe", // Light blue background
        secondaryColor: "#0284c7", // Blue icon
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
        size: 28,
      },
    },
  },
  {
    category: "Education & Course",
    name: "Sinh viên (Grad Cap)",
    iconName: "GraduationCap",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#15803d", // Dark Green
        size: 32,
      },
    },
  },

  // --- NHÓM 2: BẤT ĐỘNG SẢN & PHÁP LÝ (Real Estate) ---
  {
    category: "Real Estate",
    name: "Pháp luật (Scale)",
    iconName: "Scale",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#f3f4f6", // Light gray
        secondaryColor: "#16a34a", // Green
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
        size: 28,
      },
    },
  },
  {
    category: "Real Estate",
    name: "Thị trường (Chart)",
    iconName: "BarChart",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#f3f4f6",
        secondaryColor: "#16a34a",
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
        size: 28,
      },
    },
  },
  {
    category: "Real Estate",
    name: "Kỹ năng (Briefcase)",
    iconName: "Briefcase",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#f3f4f6",
        secondaryColor: "#16a34a",
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
        size: 28,
      },
    },
  },

  // --- NHÓM 3: SOCIAL MEDIA (Mạng xã hội) ---
  {
    category: "Social Media",
    name: "Facebook Blue",
    iconName: "Facebook",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#1877F2",
        secondaryColor: "#ffffff",
        shape: "circle",
      },
    },
  },
  {
    category: "Social Media",
    name: "Instagram",
    iconName: "Instagram",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#E1306C",
        secondaryColor: "#ffffff",
        shape: "square",
        radius: { tl: 12, tr: 12, bl: 12, br: 12 },
      },
    },
  },
  {
    category: "Social Media",
    name: "Twitter / X",
    iconName: "Twitter",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#000000",
        secondaryColor: "#ffffff",
        shape: "circle",
      },
    },
  },

  // --- NHÓM 2: CONTACT (Liên hệ) ---
  {
    category: "Contact",
    name: "Call Now",
    iconName: "Phone",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#10b981", // Emerald Green
        secondaryColor: "#ffffff",
        shape: "circle",
      },
    },
  },
  {
    category: "Contact",
    name: "Email Support",
    iconName: "Mail",
    style: {
      default: {
        viewMode: "framed",
        primaryColor: "#6366f1", // Indigo
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
      },
    },
  },
  {
    category: "Contact",
    name: "Location",
    iconName: "MapPin",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#ef4444", // Red
        size: 40,
      },
    },
  },

  // --- NHÓM 3: UI FEEDBACK (Trạng thái) ---
  {
    category: "Status & UI",
    name: "Success",
    iconName: "CheckCircle",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#22c55e", // Green
        size: 48,
        strokeWidth: 2.5,
      },
    },
  },
  {
    category: "Status & UI",
    name: "Error Alert",
    iconName: "AlertCircle",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#ef4444", // Red
        size: 48,
      },
    },
  },
  {
    category: "Status & UI",
    name: "Info Badge",
    iconName: "Info",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#3b82f6", // Blue
        secondaryColor: "#ffffff",
        shape: "circle",
        size: 24,
      },
    },
  },
  {
    category: "Status & UI",
    name: "Favorites",
    iconName: "Heart",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#ec4899", // Pink
        size: 32,
      },
    },
  },
  {
    category: "Status & UI",
    name: "Rating Star",
    iconName: "Star",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#eab308", // Yellow
        size: 32,
        strokeWidth: 3, // Dày hơn
      },
    },
  },

  // --- NHÓM 4: E-COMMERCE & APP ---
  {
    category: "E-Commerce",
    name: "Cart Button",
    iconName: "ShoppingCart",
    style: {
      default: {
        viewMode: "stacked",
        primaryColor: "#f97316", // Orange
        secondaryColor: "#ffffff",
        shape: "square",
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
      },
    },
  },
  {
    category: "App UI",
    name: "User Avatar",
    iconName: "User",
    style: {
      default: {
        viewMode: "framed",
        primaryColor: "#6b7280", // Gray
        shape: "circle",
      },
    },
  },
  {
    category: "App UI",
    name: "Settings",
    iconName: "Settings",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#4b5563",
        size: 32,
      },
    },
  },
  {
    category: "App UI",
    name: "Notification",
    iconName: "Bell",
    style: {
      default: {
        viewMode: "default",
        primaryColor: "#f59e0b", // Amber
        size: 28,
      },
    },
  },
];

//  Export Grouped Templates
export const IconTemplateGroups = Object.entries(
  ICON_TEMPLATES.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    const { component, thumbnail } = createIconTemplate(config);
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
