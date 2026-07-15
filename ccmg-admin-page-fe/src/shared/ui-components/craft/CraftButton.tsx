import React from "react";
import type { CraftComponentProps } from "../../craft-types";

interface CraftButtonProps extends CraftComponentProps {
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void;
  id?: string;
  // Cho phép bọc custom component (như ContentEditable trên Admin)
  as?: React.ElementType;
  html?: string; // Dành riêng cho ContentEditable
  onChange?: any; // Dành riêng cho ContentEditable
  connect?: any; // Dành cho CraftJS
  drag?: any; // Dành cho CraftJS
}

export const CraftButton = React.forwardRef<HTMLElement, CraftButtonProps>(({
  as: Component = "div",
  content,
  layout,
  style,
  className = "",
  onClick,
  onMouseEnter,
  onMouseLeave,
  id,
  html,
  onChange,
  connect,
  drag,
  ...rest
}, ref) => {
  const activeStyle = style?.default || {};
  const {
    background,
    color,
    fontSize,
    fontFamily,
    fontWeight,
    borderRadius,
    borderWidth,
    borderStyle,
    borderColor,
    textAlign,
    verticalAlign,
    boxShadow,
    zIndex,
    backgroundType,
    gradientColor1,
    gradientColor2,
    gradientAngle,
    opacity,
    transitionDuration,
    transitionTimingFunction,
    transitionDelay,
  } = activeStyle;

  const { width, height, position, top, left } = layout || {};

  const combinedStyle: React.CSSProperties = {
    position: position || "relative",
    background:
      backgroundType === "gradient"
        ? `linear-gradient(${gradientAngle}deg, ${gradientColor1}, ${gradientColor2})`
        : background,
    color,
    fontSize: typeof fontSize === "number" ? `${fontSize}px` : fontSize,
    fontFamily: fontFamily || "inherit",
    fontWeight,
    width: width || "auto",
    height: height || "auto",
    borderRadius:
      typeof borderRadius === "object"
        ? `${borderRadius.tl}px ${borderRadius.tr}px ${borderRadius.br}px ${borderRadius.bl}px`
        : typeof borderRadius === "number" ? `${borderRadius}px` : borderRadius,
    ...(borderWidth
      ? {
          borderWidth: typeof borderWidth === "number" ? `${borderWidth}px` : (String(borderWidth).endsWith("px") ? borderWidth : `${borderWidth}px`),
          borderStyle: borderStyle || "solid",
          borderColor: borderColor || "#000000",
        }
      : {}),
    alignItems: verticalAlign,
    justifyContent: textAlign,
    display: "flex", // Đảm bảo verticalAlign và textAlign hoạt động trên div
    top: top === undefined ? "auto" : top,
    left: left === undefined ? "auto" : left,
    boxShadow,
    opacity,
    zIndex: zIndex || 10,
    transition: transitionDuration ? `all ${transitionDuration} ${transitionTimingFunction || "ease"} ${transitionDelay || "0ms"}` : "none",
  };

  const commonProps = {
    ref,
    id,
    className,
    style: combinedStyle,
    onClick,
    onMouseEnter,
    onMouseLeave,
    ...rest
  };

  // Nếu là ContentEditable (trên Admin)
  if (Component !== "div" && html !== undefined) {
    return (
      <Component
        {...commonProps}
        html={html}
        onChange={onChange}
        connect={connect}
        drag={drag}
        tagName="div"
      />
    );
  }

  // Trên Zalo Mini App hoặc Preview
  return (
    <Component {...commonProps}>
      {content?.text}
    </Component>
  );
});

CraftButton.displayName = "CraftButton";
