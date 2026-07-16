import React from "react";
import type { CraftComponentProps } from "../../craft-types";

interface CraftPageProps extends CraftComponentProps {
  children?: React.ReactNode;
  className?: string;
  isMobile?: boolean; // Tương đương với device === "mobile" trên Admin
  showFooterOffset?: boolean; // Tương đương với enabled trên Admin (vùng chứa cảnh báo Footer Offset)
}

export const CraftPage = React.forwardRef<HTMLDivElement, CraftPageProps>(({
  children,
  content,
  layout,
  style,
  className = "",
  isMobile = false,
  showFooterOffset = false,
  ...rest
}, ref) => {
  const activeStyle = style?.default || {};
  const { background, padding, opacity } = activeStyle;

  return (
    <div
      ref={ref}
      className={`min-h-screen h-full w-full relative flex flex-col ${
        isMobile
          ? `rounded-[22px] overflow-x-hidden ${
              showFooterOffset ? "overflow-y-visible" : "overflow-y-auto no-scrollbar"
            }`
          : ""
      } ${className}`}
      style={{
        backgroundColor: background === "#ffffff" ? "transparent" : background,
        padding: typeof padding === "number" ? `${padding}px` : padding,
        opacity,
        transition: "all 0.3s ease",
      }}
      {...rest}
    >
      {children}

      {showFooterOffset && (
        <div
          className="pointer-events-none w-full flex-shrink-0"
          style={{
            flex: "1",
            height: "auto",
            minHeight: "300px",
            marginTop: "0px",
            backgroundImage: `
            linear-gradient(45deg, #e5e7eb 25%, transparent 25%), 
            linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), 
            linear-gradient(45deg, transparent 75%, #e5e7eb 75%), 
            linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)
          `,
            backgroundSize: "20px 20px",
            backgroundColor: "#f3f4f6",
            borderTop: "2px dashed #9ca3af",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#6b7280",
            fontWeight: 500,
          }}
        >
          <span>⚠️ Vùng này sẽ không hiển thị khi xuất ra (Footer Offset)</span>
        </div>
      )}
    </div>
  );
});

CraftPage.displayName = "CraftPage";
