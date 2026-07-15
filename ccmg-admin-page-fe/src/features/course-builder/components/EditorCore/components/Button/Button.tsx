import { useState } from "react";
import { useNode, useEditor } from "@craftjs/core";

import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useFontLoader } from "../../hooks/useFontLoader";
import { useActionHandler } from "../../hooks/useActionHandler";
import { ButtonSettings } from "./ButtonSettings";
import { useDevice } from "../../contexts/DeviceContext";
import { resolveStyles } from "../../utils/styleResolver";
import { useData } from "../../contexts/DataContext";
import { parseText } from "../../utils/textParser";
import ContentEditableComponent from "../../settings/ContentEditable";

export const Button = (props: any) => {
  const { device } = useDevice();
  const {
    id,
    actions: { setProp },
    connectors: { connect, drag },
  } = useNode();

  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const userData = useData();

  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    editorActions.selectNode(id);
  };

  const [isHovered, setIsHovered] = useState(false);

  // Sử dụng helper resolveStyles để tính toán style cuối cùng
  const activeProps = resolveStyles(props, device, isHovered);

  const {
    text,
    background,
    color,
    fontSize,
    fontFamily,
    fontWeight,
    width,
    height,
    borderRadius,
    borderWidth,
    borderStyle,
    borderColor,
    textAlign,
    verticalAlign,
    elementId,
    actions,
    top,
    left,
    zIndex,
    boxShadow,
    backgroundType,
    gradientColor1,
    gradientColor2,
    gradientAngle,
    isNew, // Ensure isNew is handled if present
    position,
  } = activeProps;

  // Logic hiển thị biến động
  const displayText = enabled ? text : parseText(text, userData);

  // hover props
  const hoverStyle = props.style?.hover || {};
  const transitionDuration = hoverStyle.transitionDuration || "300ms";
  const transitionDelay = hoverStyle.transitionDelay || "0ms";
  const transitionTimingFunction =
    hoverStyle.transitionTimingFunction || "ease";

  const actionHandlers = useActionHandler(actions, mode, onSelect);

  useDropAutoPosition(isNew);
  useFontLoader(fontFamily);

  // Định nghĩa style object inline từ activeProps
  const style = {
    position: position || "relative",
    background:
      backgroundType === "gradient"
        ? `linear-gradient(${gradientAngle}deg, ${gradientColor1}, ${gradientColor2})`
        : background,
    color,
    fontSize: `${fontSize}px`,
    fontFamily: fontFamily || "inherit",
    fontWeight,
    width: width || "auto",
    height: height || "auto",
    borderRadius:
      typeof borderRadius === "object"
        ? `${borderRadius.tl}px ${borderRadius.tr}px ${borderRadius.br}px ${borderRadius.bl}px`
        : `${borderRadius}px`,
    ...(borderWidth
      ? {
          borderWidth: typeof borderWidth === 'number' ? `${borderWidth}px` : (String(borderWidth).endsWith('px') ? borderWidth : `${borderWidth}px`),
          borderStyle: borderStyle || 'solid',
          borderColor: borderColor || '#000000',
        }
      : {}),
    alignItems: verticalAlign,
    justifyContent: textAlign,

    top: top === undefined ? "auto" : top,
    left: left === undefined ? "auto" : left,
    boxShadow,
    zIndex: zIndex || 10,
    backgroundType,
    gradientColor1,
    gradientColor2,
    gradientAngle,
    transition: `${
      enabled
        ? `none`
        : `all ${transitionDuration} ${transitionTimingFunction} ${transitionDelay}`
    }`,
  };

  // Render component ContentEditableComponent để hỗ trợ sửa text trực tiếp
  return (
    <ContentEditableComponent
      connect={connect}
      drag={drag}
      tagName="div"
      className="px-6 py-2 shadow-md font-medium hover:opacity-90"
      html={displayText}
      onChange={(val) =>
        setProp((props: any) => {
          if (!props.content) props.content = {};
          props.content.text = val;
        })
      }
      id={elementId || undefined}
      {...actionHandlers}
      onMouseEnter={(e: any) => {
        setIsHovered(true);
        if (actionHandlers.onMouseEnter) {
          actionHandlers.onMouseEnter(e);
        }
      }}
      onMouseLeave={(e: any) => {
        setIsHovered(false);
        if (actionHandlers.onMouseLeave) {
          actionHandlers.onMouseLeave(e);
        }
      }}
      style={style as React.CSSProperties}
    />
  );
};

Button.craft = {
  props: {
    content: {
      text: "Click Me",
      actions: [],
      isNew: false,
    },
    layout: {
      width: "130px",
      height: "50px",
      mobile: {},
    },
    style: {
      default: {
        background: "#3b82f6",
        color: "#ffffff",
        fontSize: 16,
        fontFamily: "Inter, sans-serif",
        fontWeight: "Medium",

        borderRadius: { tl: 6, tr: 6, bl: 6, br: 6 },
        borderWidth: 0,
        borderStyle: "solid",
        borderColor: "#000000",
        verticalAlign: "center",
        textAlign: "center",
        zIndex: 10,
        boxShadow: "none",
        backgroundType: "solid",
        gradientColor1: "#3b82f6",
        gradientColor2: "#9333ea",
        gradientAngle: 90,
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: ButtonSettings },
};
