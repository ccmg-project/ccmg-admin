import React from "react";
import { Element } from "@craftjs/core";
import {
  Modal,
  Container,
  Text,
  Button,
} from "../../components"; // Import đủ các component con
import { X } from "lucide-react";
import { getThumbnailThemeColor } from "./utils/themeHelper";

// Base Props mặc định
const BASE_STYLE = {
  title: "Modal Title",
  width: "600px",
  background: "#ffffff",
  headerBg: "#f9fafb",
  titleColor: "#111827",
  borderColor: "#e5e7eb",
  borderWidth: 1,
  borderStyle: "solid",
  borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
  contentPadding: "0px", // Để Container con tự lo padding
  overlayColor: "rgba(0,0,0,0.5)",
  closeBtnColor: "#6b7280",
  showCloseBtn: true,
  fontFamily: "Inter, sans-serif",
  fontWeight: "600",
  zIndex: 1000,
};

// Type Definition
type ModalConfig = {
  name: string;
  category: string;
  // Cho phép config nội dung text mặc định
  defaultContent?: string;
  confirmBtnText?: string;
  cancelBtnText?: string;
  props?: Partial<typeof BASE_STYLE & { [key: string]: any }>;
};

// Factory Function
const createModalTemplate = (config: ModalConfig) => {
  // Merge Props cho Modal cha
  const mergedProps = {
    ...BASE_STYLE,
    ...config.props,
  };

  const { defaultContent, confirmBtnText, cancelBtnText } = config;

  const modalProps = {
    content: {
      title: mergedProps.title,
      showCloseBtn: mergedProps.showCloseBtn,
      actions: [],
    },
    layout: {
      width: mergedProps.width,
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        background: mergedProps.background,
        headerBg: mergedProps.headerBg,
        titleColor: mergedProps.titleColor,
        fontFamily: mergedProps.fontFamily,
        fontWeight: mergedProps.fontWeight,
        borderColor: mergedProps.borderColor,
        borderWidth: mergedProps.borderWidth,
        borderStyle: mergedProps.borderStyle,
        borderRadius: mergedProps.borderRadius,
        contentPadding: mergedProps.contentPadding,
        overlayColor: mergedProps.overlayColor,
        closeBtnColor: mergedProps.closeBtnColor,
        zIndex: mergedProps.zIndex,
      },
      hover: {},
      active: {},
    },
  };

  // Component thật
  const component = (
    <Element is={Modal} canvas {...modalProps}>
      {/* --- MODAL BODY --- */}
      <Element
        is={Container}
        canvas
        style={{
          default: {
            padding: { top: 24, right: 24, bottom: 24, left: 24 },
            width: "100%",
            backgroundColor: "transparent",
          },
        }}
        custom={{ displayName: "Modal Body" }}
      >
        <Element
          is={Text}
          content={{ text: defaultContent || "Nhập nội dung thông báo..." }}
          style={{ default: { fontSize: 16, color: "#374151" } }}
        />
      </Element>

      {/* --- MODAL FOOTER --- */}
      <Element
        is={Container}
        canvas
        style={{
          default: {
            padding: { top: 16, right: 24, bottom: 16, left: 24 },
            backgroundColor: "#fafafa", // Footer màu xám nhẹ
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: "10px",
            borderTop: `1px solid ${mergedProps.borderColor}`, // Viền ngăn cách footer
            width: "100%",
          },
        }}
        custom={{ displayName: "Modal Footer" }}
      >
        {/* Nút Hủy */}
        <Element
          is={Button}
          content={{
            text: cancelBtnText || "Hủy",
            actions: [
              {
                id: "default_close_action",
                event: "onClick",
                actionType: "closeModal",
                target: "",
              },
            ],
          }}
          style={{
            default: {
              background: "#ffffff",
              color: "#374151",
              borderWidth: 1,
              borderColor: "#d1d5db",
              borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
              verticalAlign: "center",
              textAlign: "center",
            },
            hover: { background: "#f3f4f6" },
          }}
          canvas
        />

        {/* Nút Đồng ý (Lấy màu theo style của Modal) */}
        <Element
          is={Button}
          content={{ text: confirmBtnText || "Đồng ý" }}
          style={{
            default: {
              background: "#2563eb", // Blue
              color: "#ffffff",
              borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
              verticalAlign: "center",
              textAlign: "center",
            },
            hover: { opacity: 0.9 },
          }}
          canvas
        />
      </Element>
    </Element>
  );

  // B. Thumbnail (Mô phỏng giao diện có Footer)
  const {
    background,
    headerBg,
    borderColor,
    borderRadius,
    borderWidth,
    titleColor,
    closeBtnColor,
  } = mergedProps;

  const thumbnail = (
    <div className="w-full h-[90px] flex items-center justify-center p-2 bg-slate-200/50 rounded-md">
      {/* Khung Modal thu nhỏ */}
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: getThumbnailThemeColor(background, "bg"),
          display: "flex",
          flexDirection: "column",
          borderTopLeftRadius: borderRadius?.tl,
          borderTopRightRadius: borderRadius?.tr,
          borderBottomLeftRadius: borderRadius?.bl,
          borderBottomRightRadius: borderRadius?.br,
          border: `${borderWidth}px solid ${getThumbnailThemeColor(borderColor, "border")}`,
          overflow: "hidden",
          boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
        }}
      >
        {/* Header giả */}
        <div
          style={{
            height: "18px",
            backgroundColor: getThumbnailThemeColor(headerBg || background, "bg"),
            borderBottom: `1px solid ${getThumbnailThemeColor(borderColor, "border")}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 6px",
          }}
        >
          <div
            style={{
              width: "30%",
              height: "3px",
              backgroundColor: titleColor,
              opacity: 0.6,
              borderRadius: "2px",
            }}
          ></div>
          <X size={8} color={closeBtnColor} />
        </div>

        {/* Body giả */}
        <div
          style={{
            flex: 1,
            padding: "6px",
            display: "flex",
            flexDirection: "column",
            gap: "3px",
          }}
        >
          <div className="w-full h-1.5 bg-gray-100 rounded-sm"></div>
          <div className="w-2/3 h-1.5 bg-gray-100 rounded-sm"></div>
        </div>

        {/* Footer giả */}
        <div
          style={{
            height: "20px",
            backgroundColor: getThumbnailThemeColor("#fafafa", "bg"),
            borderTop: `1px solid ${getThumbnailThemeColor(borderColor, "border")}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "4px",
            paddingRight: "6px",
          }}
        >
          <div className="w-8 h-3 bg-gray-200 rounded-sm border border-gray-300"></div>
          <div className="w-8 h-3 bg-blue-500 rounded-sm"></div>
        </div>
      </div>
    </div>
  );

  return { component, thumbnail };
};

// danh sách Config
const MODAL_CONFIGS: ModalConfig[] = [
  // --- STANDARD ---
  {
    category: "Standard",
    name: "Confirmation",
    defaultContent: "Bạn có chắc chắn muốn thực hiện hành động này không?",
    confirmBtnText: "Xác nhận",
    props: {
      title: "Xác nhận hành động",
      headerBg: "#f9fafb",
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
    },
  },

  // --- ALERTS ---
  {
    category: "Alerts",
    name: "Success Popup",
    defaultContent: "Dữ liệu đã được lưu thành công vào hệ thống.",
    confirmBtnText: "Hoàn tất",
    props: {
      title: "Thành công!",
      headerBg: "#dcfce7", // Xanh lá nhạt
      titleColor: "#166534",
      borderColor: "#86efac",
      closeBtnColor: "#166534",
    },
  },
  {
    category: "Alerts",
    name: "Error Warning",
    defaultContent: "Đã xảy ra lỗi trong quá trình xử lý. Vui lòng thử lại.",
    confirmBtnText: "Thử lại",
    props: {
      title: "Cảnh báo lỗi",
      headerBg: "#fee2e2", // Đỏ nhạt
      titleColor: "#991b1b",
      background: "#fff1f2",
      borderColor: "#fca5a5",
      closeBtnColor: "#991b1b",
    },
  },

  // --- MARKETING ---
  {
    category: "Marketing",
    name: "Flash Sale",
    defaultContent: "Nhập mã khuyến mãi để được giảm giá 50% ngay hôm nay!",
    confirmBtnText: "NHẬN ƯU ĐÃI",
    props: {
      title: "🔥 FLASH SALE",
      headerBg: "#dc2626", // Đỏ đậm
      titleColor: "#ffffff",
      closeBtnColor: "#ffffff",
      borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
      borderWidth: 2,
      borderColor: "#dc2626",
    },
  },
];

// export group templates
export const ModalTemplateGroups = Object.entries(
  MODAL_CONFIGS.reduce(
    (acc, config) => {
      if (!acc[config.category]) {
        acc[config.category] = [];
      }
      const { component, thumbnail } = createModalTemplate(config);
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
