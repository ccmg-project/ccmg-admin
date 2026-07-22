import { useEditor, useNode } from "@craftjs/core";
import { useDevice } from "../../contexts/deviceContextState";
import { resolveStyles } from "../../utils/styleResolver";
import type { CraftComponentProps } from "../../../../../../shared/craft-types";
import { CraftPage } from "../../../../../../shared/ui-components/craft";

export const Page = (
  props: CraftComponentProps & { children?: React.ReactNode }
) => {
  const {
    connectors: { connect },
  } = useNode();
  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));
  const { device } = useDevice();

  const activeProps = resolveStyles(props, device, false);

  const { children } = activeProps;

  return (
    <CraftPage
      ref={(ref: HTMLDivElement | null) => {
        if (ref) connect(ref);
      }}
      isMobile={device === "mobile"}
      showFooterOffset={enabled}
      content={props.content}
      layout={{ ...activeProps } as CraftComponentProps["layout"]}
      style={{ default: activeProps } as CraftComponentProps["style"]}
    >
      {children}
    </CraftPage>
  );
};

Page.craft = {
  displayName: "Page",
  props: {
    content: {},
    layout: {
      mobile: {},
    },
    style: {
      default: {
        background: "transparent",
        padding: 0,
      },
    },
  },
  isCanvas: true,
  rules: {
    canDrag: () => false, // page gốc không cho phép kéo
  },
};
