import { useEditor, useNode } from "@craftjs/core";
import { ContainerSettings } from "./ContainerSettings";
import { useActionHandler } from "../../hooks/useActionHandler";

import { resolveStyles } from "../../utils/styleResolver";
import { useDevice } from "../../contexts/deviceContextState";
import type { EditorComponentProps } from "../../types";
import { isEditorBoxValue, isEditorRadiusValue } from "../../types";

export const Container = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);

  const {
    children,
    background,
    backgroundImage,
    backgroundSize,
    backgroundPosition,
    backgroundRepeat,
    padding,
    width,
    height,
    display,
    flexDirection,
    justifyContent,
    alignItems,
    gap,
    left,
    top,
    position,
    borderWidth,
    borderStyle,
    borderColor,
    borderRadius,
    boxShadow,
    overflow,
    zIndex,
    actions,
    ...rest
  } = activeProps;
  const {
    id,
    connectors: { connect, drag: _drag },
  } = useNode();

  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    if (enabled) editorActions.selectNode(id);
  };

  const { style: actionStyle, ...events } = useActionHandler(
    actions || [],
    mode,
    onSelect,
  );

  return (
    <div
      ref={(ref) => {
        if (ref) connect(ref);
      }}
      className={`${
        enabled ? "hover:border-blue-400" : ""
      }`}
      style={{
        display: display || "block",
        flexDirection,
        justifyContent,
        alignItems,
        gap,
        background,
        backgroundImage: backgroundImage
          ? `url(${backgroundImage})`
          : undefined,
        backgroundSize: backgroundSize || "cover",
        backgroundPosition: backgroundPosition || "center",
        backgroundRepeat: backgroundRepeat || "no-repeat",
        padding:
          isEditorBoxValue(padding)
            ? `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`
            : `${padding}px`,
        width: width || "100%",
        height: height || "auto",
        position: position || "relative",
        left,
        top,
        borderWidth: borderWidth ? `${borderWidth}px` : undefined,
        borderStyle: borderStyle || "solid",
        borderColor: borderColor || "transparent",
        borderRadius: isEditorRadiusValue(borderRadius)
          ? `${borderRadius.tl}px ${borderRadius.tr}px ${borderRadius.br}px ${borderRadius.bl}px`
          : borderRadius,
        boxShadow: boxShadow || "none",
        overflow: overflow || "visible",
        zIndex: zIndex || 0,
        ...actionStyle,
        ...rest.style,
      }}
      {...events}
    >
      {children}
    </div>
  );
};

Container.craft = {
  isCanvas: true,
  props: {
    content: {
      actions: [],
    },
    layout: {
      width: "100%",
      height: "100px",
      mobile: {},
    },
    style: {
      default: {
        background: "transparent",
        backgroundImage: "",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        padding: { top: 20, right: 20, bottom: 20, left: 20 },
        display: "block",
        flexDirection: "row",
        justifyContent: "flex-start",
        alignItems: "stretch",
        gap: 0,
        borderWidth: 0,
        borderStyle: "solid",
        borderColor: "#e5e7eb",
        borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
        boxShadow: "none",
        overflow: "visible",
        zIndex: 0,
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: ContainerSettings },
  displayName: "Container",
};
