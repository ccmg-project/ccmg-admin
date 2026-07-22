import React, { useId } from "react";
import { useNode, useEditor } from "@craftjs/core";

import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { ShapeSvg } from "../../utils/SVGShapes";

import { ShapeSettings } from "./ShapeSettings";
import { useActionHandler } from "../../hooks/useActionHandler";
import { resolveStyles } from "../../utils/styleResolver";
import { useDevice } from "../../contexts/deviceContextState";
import type { EditorComponentProps } from "../../types";

export const Shape = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);
  const isNew = props.content?.isNew || props.isNew;

  const {
    position,
    shapeName = "Circle",
    color = "#e5e7eb",
    imageUrl = "",
    strokeColor,
    strokeWidth,
    opacity,
    rotation,
    width,
    height,
    top,
    left,
    elementId,
    zIndex,
    actions,
  } = activeProps;
  const {
    id,
    connectors: { connect, drag: _drag },
    actions: { setProp },
  } = useNode();

  useDropAutoPosition(isNew);

  const patternId = useId();
  // Xử lý kéo file ảnh từ máy tính thả vào Shape
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setProp((nodeProps: EditorComponentProps) => {
        if (!nodeProps.content) nodeProps.content = {};
        nodeProps.content.imageUrl = url;
      });
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Bắt buộc để cho phép Drop
  };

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

  const fillColor = imageUrl ? `url(#${patternId})` : color;

  return (
    <div
      ref={(ref) => {
        if (ref) connect(ref);
      }}
      id={elementId || undefined}
      className={`inline-block cursor-move ${
        enabled
          ? "hover:border-blue-500 hover:border-dashed"
          : ""
      }`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      style={{
        position: position || "relative",
        top: top === undefined ? "auto" : top,
        left: left === undefined ? "auto" : left,
        width: width,
        height: height,
        zIndex: zIndex || 10,
        transform: `rotate(${rotation || 0}deg)`,
        opacity: opacity ? opacity / 100 : 1,
        ...actionStyle,
      }}
      {...events}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 24 24"
        preserveAspectRatio="none"
        style={{ display: "block" }}
      >
        <defs>
          {imageUrl && (
            <pattern
              id={patternId}
              patternUnits="objectBoundingBox"
              width="1"
              height="1"
            >
              <image
                href={imageUrl}
                x="0"
                y="0"
                width="24"
                height="24"
                preserveAspectRatio="xMidYMid slice"
              />
            </pattern>
          )}
        </defs>
        <ShapeSvg
          shapeName={shapeName}
          fill={fillColor}
          stroke={strokeColor || "transparent"}
          strokeWidth={strokeWidth || 0}
        />
      </svg>
    </div>
  );
};

Shape.craft = {
  props: {
    content: {
      shapeName: "Circle",
      imageUrl: "",
      actions: [],
      isNew: false,
    },
    layout: {
      width: "100px",
      height: "100px",
      rotation: 0,
      mobile: {},
    },
    style: {
      default: {
        color: "#cfcfcf",
        strokeColor: "transparent",
        strokeWidth: 0,
        opacity: 100,
        zIndex: 10,
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: ShapeSettings },
};
