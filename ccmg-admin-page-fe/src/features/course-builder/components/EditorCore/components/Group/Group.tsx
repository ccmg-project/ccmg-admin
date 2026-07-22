import { useEditor, useNode } from "@craftjs/core";
import { resolveStyles } from "../../utils/styleResolver";
import { useDevice } from "../../contexts/deviceContextState";
import type { EditorComponentProps } from "../../types";

export const Group = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);

  const {
    children,
    background,
    padding: _padding,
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
    ...rest
  } = activeProps;

  const {
    connectors: { connect, drag: _drag },
  } = useNode();

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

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
        background: background || "transparent",
        padding: 0, // Force 0 padding for Groups
        width: width || "auto",
        height: height || "auto",
        position: position || "absolute", // Default to absolute
        left,
        top,
        ...rest.style,
      }}
    >
      {children}
    </div>
  );
};

Group.craft = {
  props: {
    content: {},
    layout: {
      position: "absolute",
      width: "auto",
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        background: "transparent",
        padding: 0,
        display: "block",
      },
      hover: {},
      active: {},
    },
  },
  displayName: "Group",
};
