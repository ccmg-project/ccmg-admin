import React from "react";
import type { CraftComponentProps } from "../../craft-types";

type CraftConnector = (element: HTMLElement | null) => HTMLElement | null;

interface CraftButtonProps extends CraftComponentProps {
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void;
  id?: string;
  as?: React.ElementType;
  html?: string;
  onChange?: React.FormEventHandler<HTMLElement>;
  connect?: CraftConnector;
  drag?: CraftConnector;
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
    display: "flex",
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

  return (
    <Component {...commonProps}>
      {content?.text}
    </Component>
  );
});

CraftButton.displayName = "CraftButton";
