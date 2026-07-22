import type React from "react";
import { useNode, useEditor } from "@craftjs/core";
import ContentEditableComponent from "../../settings/ContentEditable";

import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useFontLoader } from "../../hooks/useFontLoader";

import { TitleSettings } from "./TitleSettings";
import { useDevice } from "../../contexts/deviceContextState";
import { resolveStyles } from "../../utils/styleResolver";
import { useData } from "../../contexts/dataContextState";
import { parseText } from "../../utils/textParser";

import { useActionHandler } from "../../hooks/useActionHandler";
import type { EditorComponentProps } from "../../types";

export const Title = (props: EditorComponentProps) => {
  const { device } = useDevice();

  const activeProps = resolveStyles(props, device, false);

  const {
    position,
    text,
    level,
    fontSize,
    color,
    fontWeight,
    fontFamily,
    textDecoration,
    textStroke,
    lineHeight,
    letterSpacing,
    textAlign,
    verticalAlign,
    elementId,
    top,
    left,
    width,
    zIndex,
    textShadow,
    textTransform,
    actions,
    isNew,
  } = activeProps;

  const {
    id,
    connectors: { connect, drag },
    actions: { setProp },
  } = useNode();
  useDropAutoPosition(isNew);
  useFontLoader(fontFamily);

  // lấy user data từ context
  const userData = useData();
  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    if (enabled) editorActions.selectNode(id);
  };

  // Logic hiển thị biến động
  const displayText = enabled ? text : parseText(text, userData);

  const layoutWidth =
    device === "mobile"
      ? props.layout?.mobile?.width ?? props.layout?.width ?? width
      : props.layout?.width ?? width;

  const { style: actionStyle, ...events } = useActionHandler(
    actions || [],
    mode,
    onSelect
  );

  const style = {
    display: "block",
    fontSize,
    width: layoutWidth,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    whiteSpace: "pre-wrap",
    color,
    fontWeight,
    fontFamily: fontFamily || "inherit",
    textDecoration,
    textShadow,
    lineHeight,
    letterSpacing,
    textTransform,
    justifyContent: textAlign,
    alignItems: verticalAlign,
    margin: 0,
    top: top || "auto",
    left: left || "auto",
    zIndex: zIndex || 10,
    WebkitTextStrokeWidth: textStroke?.width ? `${textStroke.width}px` : "0px",
    WebkitTextStrokeColor: textStroke?.color || "transparent",
    position: position || "relative",
    ...actionStyle, // Merge cursor style
  };

  const commonClasses = `${
    enabled ? "hover:border-blue-500" : ""
  } transition-colors`;

  const titleElement = (
    <ContentEditableComponent
      connect={connect}
      drag={drag}
      tagName={`h${level}`}
      html={displayText}
      onChange={(val) =>
        setProp((nodeProps: EditorComponentProps) => {
          if (!nodeProps.content) nodeProps.content = {};
          nodeProps.content.text = val;
        })
      }
      id={elementId || undefined}
      style={style as React.CSSProperties}
      className={commonClasses}
      {...events}
    />
  );

  return titleElement;
};

Title.craft = {
  props: {
    content: {
      text: "Tiêu đề",
      level: 2,
      actions: [],
      isNew: false,
    },
    layout: {
      width: "200px",
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        fontSize: "32px",
        color: "#000000",
        fontWeight: "Bold",
        fontFamily: "Inter, sans-serif",
        textDecoration: "none",
        textAlign: "left",
        verticalAlign: "center",
        zIndex: 10,
        lineHeight: "1.2em",
        letterSpacing: "0px",
        textShadow: "none",
        textStroke: { width: 0, color: "transparent" },
      },
      hover: {},
    },
  },
  related: { settings: TitleSettings },
};
