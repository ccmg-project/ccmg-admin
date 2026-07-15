import { useEditor, useNode } from "@craftjs/core";
import { useState } from "react";

import { SectionSettings } from "./SectionSetting";
import { useDevice } from "../../contexts/DeviceContext";
import { resolveStyles } from "../../utils/styleResolver";
import type { CraftComponentProps } from "../../../../../../shared/craft-types";
import { CraftSection } from "../../../../../../shared/ui-components/craft";

export const Section = (props: CraftComponentProps & { children?: React.ReactNode; imageUrl?: string }) => {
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
    <CraftSection
      ref={(ref: HTMLDivElement | null) => {
        if (ref) connect(ref);
      }}
      id={elementId || undefined}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`${enabled ? "border border-dashed border-primary" : ""}`}
      content={props.content}
      layout={{...activeProps} as any}
      style={{ default: activeProps } as any}
      imageUrl={bgImage}
    >
      {children}
    </CraftSection>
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
