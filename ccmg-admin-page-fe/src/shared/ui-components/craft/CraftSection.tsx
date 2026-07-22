import React from "react";
import type { CraftComponentProps } from "../../craft-types";

interface CraftSectionProps extends CraftComponentProps {
  children?: React.ReactNode;
  className?: string;
  id?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  // Hỗ trợ backwards compatibility
  imageUrl?: string;
}

export const CraftSection = React.forwardRef<HTMLDivElement, CraftSectionProps>(({
  children,
  content: _content,
  layout,
  style,
  className = "",
  id,
  onMouseEnter,
  onMouseLeave,
  imageUrl,
  ...rest
}, ref) => {
  const activeStyle = style?.default || {};
  const {
    background,
    backgroundImage,
    padding,
    zIndex,
    opacity,
  } = activeStyle;

  const { height } = layout || {};
  const bgImage = backgroundImage || imageUrl;

  return (
    <div className="relative">
      <div
        ref={ref}
        id={id}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className={`!w-full ${className}`}
        style={{
          background: bgImage
            ? `url(${bgImage}) center/cover no-repeat`
            : background,
          padding: typeof padding === "number" ? `${padding}px` : padding,
          height: height ? (typeof height === "number" ? `${height}px` : height) : "auto",
          minHeight: "200px",
          overflow: "hidden",
          position: "relative",
          opacity,
          zIndex: zIndex || 10,
        }}
        {...rest}
      >
        {children}
      </div>
      {!children && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20 text-2xl font-bold text-gray-400">
          SECTION
        </div>
      )}
    </div>
  );
});

CraftSection.displayName = "CraftSection";
