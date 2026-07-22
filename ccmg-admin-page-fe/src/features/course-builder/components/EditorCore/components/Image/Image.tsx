import { useNode, useEditor } from "@craftjs/core";

import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { ImageSettings } from "./ImageSetting";
import { useDevice } from "../../contexts/deviceContextState";
import { useActionHandler } from "../../hooks/useActionHandler";

import { resolveStyles } from "../../utils/styleResolver";
import { useData } from "../../contexts/dataContextState";
import { parseText } from "../../utils/textParser";
import type { EditorComponentProps } from "../../types";

export const Image = (props: EditorComponentProps) => {
  const { device } = useDevice();

  // Use helper to resolve final styles
  const activeProps = resolveStyles(props, device, false);

  const {
    src,
    alt,
    caption,
    isNew = false,
    width,
    height,
    fullBleed,
    borderRadius,
    objectFit,
    elementId,
    position,
    top,
    left,
    zIndex,
    boxShadow,
    opacity,
    borderWidth,
    borderStyle,
    borderColor,
    actions,
  } = activeProps;

  const {
    id,
    connectors: { connect, drag: _drag },
  } = useNode();

  useDropAutoPosition(isNew);

  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const userData = useData();
  const displaySrc = parseText(src, userData);

  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    if (enabled) editorActions.selectNode(id);
  };

  const { style: actionStyle, ...events } = useActionHandler(
    actions || [],
    mode,
    onSelect
  );

  const shouldUseAbsoluteLayout =
    position === "absolute" || top !== undefined || left !== undefined;
  const imagePosition = shouldUseAbsoluteLayout ? "absolute" : "relative";
  const sectionPadding = 20;

  return (
    <div
      ref={(ref) => {
        if (ref) connect(ref);
      }}
      className={`${
        shouldUseAbsoluteLayout ? "absolute inline-block" : "relative block mx-auto my-2"
      } cursor-move ${
        enabled
          ? "hover:border-blue-500 hover:border-dashed"
          : ""
      }`}
      id={elementId || undefined}
      style={{
        position: imagePosition,
        top: shouldUseAbsoluteLayout ? (top === undefined ? "auto" : top) : "auto",
        left: shouldUseAbsoluteLayout ? (left === undefined ? "auto" : left) : "auto",
        width:
          fullBleed && device === "mobile"
            ? `calc(100% + ${sectionPadding * 2}px)`
            : width,
        height,
        maxWidth: fullBleed && device === "mobile" ? "none" : "100%",
        marginLeft:
          fullBleed && device === "mobile" && !shouldUseAbsoluteLayout
            ? `-${sectionPadding}px`
            : undefined,
        marginRight:
          fullBleed && device === "mobile" && !shouldUseAbsoluteLayout
            ? `-${sectionPadding}px`
            : undefined,
        zIndex: zIndex || 10,
        ...actionStyle,
      }}
      {...events}
    >
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={alt}
          className="w-full h-full"
          style={{
            borderTopLeftRadius: `${borderRadius?.tl || 0}px`,
            borderTopRightRadius: `${borderRadius?.tr || 0}px`,
            borderBottomRightRadius: `${borderRadius?.br || 0}px`,
            borderBottomLeftRadius: `${borderRadius?.bl || 0}px`,
            borderWidth,
            borderStyle,
            borderColor,
            objectFit,
            boxShadow: boxShadow !== "none" ? boxShadow : undefined,
            opacity: opacity ? opacity / 100 : 1,
          }}
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 border-[2px] border-dashed border-gray-300 rounded-lg"
          style={{
            borderTopLeftRadius: `${borderRadius?.tl || 0}px`,
            borderTopRightRadius: `${borderRadius?.tr || 0}px`,
            borderBottomRightRadius: `${borderRadius?.br || 0}px`,
            borderBottomLeftRadius: `${borderRadius?.bl || 0}px`,
            ...(borderWidth
              ? {
                  borderWidth,
                  borderStyle,
                  borderColor,
                }
              : {}),
            boxShadow: boxShadow !== "none" ? boxShadow : undefined,
            opacity: opacity ? opacity / 100 : 1,
          }}
        >
          <svg
            className="w-12 h-12 text-gray-400 mb-2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
          <p className="text-sm text-gray-500 font-medium">
            Kéo thả ảnh vào đây
          </p>
          <p className="text-xs text-gray-400 mt-1">hoặc upload từ settings</p>
        </div>
      )}
      {caption && (
        <figcaption className="text-center text-sm text-gray-600 mt-2 px-2">
          {caption}
        </figcaption>
      )}
    </div>
  );
};

Image.craft = {
  props: {
    content: {
      src: "",
      alt: "Image",
      caption: "",
      actions: [],
      isNew: false,
    },
    layout: {
      width: "300px",
      height: "200px",
      mobile: {},
    },
    style: {
      default: {
        borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
        objectFit: "contain",
        zIndex: 10,
        boxShadow: "none",
        opacity: 100,
        borderWidth: 0,
        borderStyle: "solid",
        borderColor: "#000000",
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: ImageSettings },
};
