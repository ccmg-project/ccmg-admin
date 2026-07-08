import { useEditor, useNode } from "@craftjs/core";
import { useState } from "react";

import { SectionSettings } from "./SectionSetting";
import { useDevice } from "../../contexts/DeviceContext";
import { resolveStyles } from "../../utils/styleResolver";

export const Section = (props: any) => {
  const { device } = useDevice();
  const [isHovered, setIsHovered] = useState(false);

  const {
    connectors: { connect },
  } = useNode();

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  // Style Resolver
  const activeProps = resolveStyles(props, device, isHovered);

  const {
    children,
    background,
    backgroundImage, // changed from imageUrl to be more consistent with standard css, but keeping legacy support if needed
    padding,
    height,
    elementId,
    zIndex,
  } = activeProps;

  // Backwards compatibility for imageUrl if it exists in props but not in resolved style
  const bgImage = backgroundImage || props.imageUrl;

  return (
    <div className="relative">
      <div
        ref={(ref) => {
          if (ref) connect(ref);
        }}
        id={elementId || undefined}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`${
          enabled ? "border border-dashed border-primary" : ""
        } !w-full`}
        style={{
          background: bgImage
            ? `url(${bgImage}) center/cover no-repeat`
            : background,
          padding: `${padding}px`,
          height: height ? `${height}px` : "auto",
          minHeight: "200px",
          overflow: "hidden",
          position: "relative",
          zIndex: zIndex || 10,
        }}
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
};

Section.craft = {
  props: {
    content: {},
    layout: {
      height: 400,
      mobile: {},
    },
    style: {
      default: {
        background: "#fff",
        backgroundImage: "",
        padding: 20,
        zIndex: 10,
      },
      hover: {},
    },
  },
  related: { settings: SectionSettings },
};
