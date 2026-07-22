import type React from "react";
import { useEditor, useNode } from "@craftjs/core";
import styled, { css } from "styled-components";

import { useData } from "../../contexts/dataContextState";
import { useDevice } from "../../contexts/deviceContextState";
import { useActionHandler } from "../../hooks/useActionHandler";
import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useFontLoader } from "../../hooks/useFontLoader";
import ContentEditableComponent from "../../settings/ContentEditable";
import { resolveStyles } from "../../utils/styleResolver";
import { parseText } from "../../utils/textParser";
import { TextSettings } from "./TextSettings";
import type { EditorComponentProps } from "../../types";

const StyledContentEditable = styled(ContentEditableComponent)<{
  $dropCap?: boolean;
  $dcColor?: string;
  $dcFont?: string;
  $dcSize?: string; // Restore missing prop
  $dcSpacing?: string;
}>`
  /* CSS cơ bản cho văn bản */
  width: auto;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: pre-wrap;

  &,
  & * {
    min-width: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  /* LOGIC DROP CAP */
  ${(p) =>
    p.$dropCap &&
    css`
      /* Chọn chữ cái đầu tiên của block text */
      &::first-letter {
        font-weight: bold;
        line-height: 0.8;

        color: ${p.$dcColor || "inherit"};
        font-family: ${p.$dcFont || "inherit"};

        font-size: ${p.$dcSize || "3em"};
        margin-right: ${p.$dcSpacing || "10px"};
      }
    `}
`;

export const Text = (props: EditorComponentProps) => {
  const { device } = useDevice();

  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const userData = useData();

  const activeProps = resolveStyles(props, device, false); // No hover logic needed for Text yet, or maybe add later

  const {
    text,
    isNew = false,
    fontSize,
    color,
    fontWeight,
    fontFamily,
    textAlign,
    verticalAlign,
    elementId,
    top,
    left,
    width,
    zIndex,
    lineHeight,
    letterSpacing,
    textTransform,
    fontStyle,
    textShadow,
    textStroke,
    dropCap,
    dropCapColor,
    dropCapFont,
    dropCapSize,
    dropCapSpacing,
    actions,
    position,
    background,
    backgroundClip,
    WebkitBackgroundClip,
    WebkitTextFillColor,
  } = activeProps;

  const layoutWidth =
    device === "mobile"
      ? props.layout?.mobile?.width ?? props.layout?.width ?? width
      : props.layout?.width ?? width;

  // logic hiển thị biến động
  const displayText = enabled ? text : parseText(text, userData);

  const {
    id,
    connectors: { connect, drag },
    actions: { setProp },
  } = useNode();
  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    if (enabled) editorActions.selectNode(id);
  };

  const actionHandlers = useActionHandler(actions || [], mode, onSelect);

  useDropAutoPosition(isNew);
  useFontLoader(fontFamily);

  const style = {
    fontSize,
    width: layoutWidth,
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    whiteSpace: "pre-wrap",
    color,
    fontWeight,
    fontFamily: fontFamily || "inherit",
    display: "block",
    textAlign: textAlign,
    justifyContent: textAlign,
    alignItems: verticalAlign,
    fontStyle,
    margin: 0,
    lineHeight,
    letterSpacing,
    textTransform,
    top: top === undefined ? "auto" : top,
    left: left === undefined ? "auto" : left,
    zIndex: zIndex || 10,
    textShadow,
    WebkitTextStrokeWidth: textStroke?.width ? `${textStroke.width}px` : "0px",
    WebkitTextStrokeColor: textStroke?.color || "transparent",
    position: position || "relative",
    background,
    backgroundClip,
    WebkitBackgroundClip,
    WebkitTextFillColor,
  };

  return (
    <>
      <StyledContentEditable
        connect={connect}
        drag={drag}
        tagName="p"
        html={displayText}
        onChange={(value: string) =>
          setProp((nodeProps: EditorComponentProps) => {
            if (!nodeProps.content) nodeProps.content = {};
            nodeProps.content.text = value;
          })
        }
        id={elementId || undefined}
        {...actionHandlers}
        style={style as React.CSSProperties}
        $dropCap={dropCap}
        $dcColor={dropCapColor || color}
        $dcFont={dropCapFont || fontFamily}
        $dcSize={
          dropCapSize
            ? `${dropCapSize}px`
            : fontSize
            ? `${parseInt(fontSize) * 3}px`
            : "3em"
        }
        $dcSpacing={dropCapSpacing ? `${dropCapSpacing}px` : "8px"}
      />
    </>
  );
};

Text.craft = {
  props: {
    content: {
      text: "",
      actions: [],
      isNew: false,
    },
    layout: {
      width: "300px",
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        fontSize: "16px",
        color: "#000000",
        fontWeight: "Normal",
        fontFamily: "Inter, sans-serif",
        textAlign: "left",
        verticalAlign: "center",
        zIndex: 10,
        textTransform: "none",
        fontStyle: "Normal",
        textShadow: "none",
        textStroke: { width: 0, color: "transparent" },
        dropCap: false,
        dropCapColor: "",
        dropCapFont: "",
        dropCapSize: 48,
        dropCapSpacing: 8,
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: TextSettings },
};
