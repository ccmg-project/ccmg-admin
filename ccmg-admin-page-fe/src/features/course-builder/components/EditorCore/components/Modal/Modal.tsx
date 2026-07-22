import { useState } from "react";
import { useNode, useEditor } from "@craftjs/core";
import { Modal as AntModal } from "antd";
import {
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";
import { useModal } from "../../contexts/modalContextState";
import { ModalSettings } from "./ModalSetting";
import { useDevice } from "../../contexts/deviceContextState";

import { resolveStyles } from "../../utils/styleResolver";
import type { EditorComponentProps } from "../../types";
import { isEditorRadiusValue } from "../../types";

export const Modal = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);
  const {
    position,
    title = "Modal Title",
    width,
    elementId,
    zIndex,
    top,
    left,
    background,
    borderRadius,
    borderWidth,
    borderStyle,
    borderColor,
    headerBg,
    titleColor,
    fontFamily,
    fontWeight,
    showCloseBtn = true,
    contentPadding = "20px",
    overlayColor = "rgba(0,0,0,0.5)",
    closeBtnColor = "#000000",
    children, // Chứa Container Body và Container Footer
  } = activeProps;

  const {
    id,
    connectors: { connect, drag: _drag },
  } = useNode();

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const { activeModalId, closeModal } = useModal();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const radiusString = isEditorRadiusValue(borderRadius)
    ? `${borderRadius.tl}px ${borderRadius.tr}px ${borderRadius.br}px ${borderRadius.bl}px`
    : "8px";

  const isOpen = activeModalId === id || activeModalId === elementId;

  // --- EDIT MODE ---
  if (enabled) {
    return (
      <div
        ref={(ref) => {
          if (ref) connect(ref);
        }}
        id={elementId || undefined}
        className="relative overflow-hidden flex flex-col"
        style={{
          position: position || "relative",
          width: width || "700px",
          zIndex: zIndex || 10,
          top: top || 0,
          left: left || 0,
          backgroundColor: background || "#ffffff",
          borderRadius: radiusString,
          borderWidth: `${borderWidth || 1}px`,
          borderStyle: borderStyle || "solid",
          borderColor: borderColor || "#d9d9d9",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          minHeight: "200px",
        }}
      >
        <div
          className="flex items-center justify-between px-6 py-4 border-b shrink-0"
          style={{
            backgroundColor: headerBg || background || "#ffffff",
            borderBottomColor: borderColor || "#f0f0f0",
          }}
        >
          <div className="flex items-center gap-3">
            <span
              style={{
                color: titleColor,
                fontFamily: fontFamily,
                fontWeight: 600,
              }}
            >
              {title}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {showCloseBtn !== false && (
              <X size={20} style={{ color: closeBtnColor }} />
            )}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 hover:bg-black/5 rounded transition-colors"
            >
              {isCollapsed ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronUp size={16} />
              )}
            </button>
          </div>
        </div>

        {/* NỘI DUNG CHÍNH (Hiển thị các Container con) */}
        {!isCollapsed && (
          <div className="flex flex-col" style={{ padding: contentPadding }}>
            {children}
          </div>
        )}

        {isCollapsed && (
          <div className="p-4 text-center text-gray-400 italic">
            Nội dung đang ẩn (Click mũi tên để hiện)
          </div>
        )}
      </div>
    );
  }

  // --- PREVIEW MODE ---
  return (
    <AntModal
      title={
        <span style={{ color: titleColor, fontFamily: fontFamily }}>
          {title}
        </span>
      }
      open={isOpen}
      onCancel={closeModal}
      width={width}
      zIndex={zIndex || 1000}
      footer={null} // Tắt footer mặc định
      closeIcon={
        showCloseBtn !== false ? (
          <X size={20} style={{ color: closeBtnColor }} />
        ) : (
          false
        )
      }
      styles={{
        mask: {
          backgroundColor: overlayColor,
        },
        container: {
          backgroundColor: background || "#ffffff",
          borderRadius: radiusString,
          ...(borderWidth
            ? {
                borderWidth: typeof borderWidth === 'number' ? `${borderWidth}px` : (String(borderWidth).endsWith('px') ? borderWidth : `${borderWidth}px`),
                borderStyle: borderStyle || 'solid',
                borderColor: borderColor || '#000000',
              }
            : {}),
          overflow: "hidden",
          padding: 0,
        },
        header: {
          backgroundColor: headerBg || background || "#ffffff",
          borderBottom: `1px solid ${borderColor || "#f0f0f0"}`,
          padding: "16px 24px",
          fontWeight: fontWeight,
        },
        body: {
          padding: contentPadding, // Apply Content Padding
        },
      }}
    >
      <div className="flex flex-col">{children}</div>
    </AntModal>
  );
};

// --- CẤU HÌNH CRAFT ---
Modal.craft = {
  displayName: "Popup / Modal",
  props: {
    content: {
      title: "Modal Title",
      showCloseBtn: true,
      actions: [],
    },
    layout: {
      width: "700px",
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        background: "#ffffff",
        headerBg: "#ffffff",
        titleColor: "#000000",
        fontFamily: "Inter, sans-serif",
        fontWeight: "normal",
        borderColor: "#e5e7eb",
        borderWidth: 1,
        borderStyle: "solid",
        borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
        contentPadding: "20px",
        overlayColor: "rgba(0,0,0,0.5)",
        closeBtnColor: "#000000",
        zIndex: 1000,
      },
      hover: {},
      active: {},
    },
  },
  custom: {
    displayName: "Modal",
  },
  related: {
    settings: ModalSettings,
  },
  isCanvas: true,
};
