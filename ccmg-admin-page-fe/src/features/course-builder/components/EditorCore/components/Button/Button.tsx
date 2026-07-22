import { useState } from "react";
import type { MouseEvent } from "react";
import { useNode, useEditor } from "@craftjs/core";

import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useFontLoader } from "../../hooks/useFontLoader";
import { useActionHandler } from "../../hooks/useActionHandler";
import { ButtonSettings } from "./ButtonSettings";
import { useDevice } from "../../contexts/deviceContextState";
import { resolveStyles } from "../../utils/styleResolver";
import { useData } from "../../contexts/dataContextState";
import { parseText } from "../../utils/textParser";
import ContentEditableComponent from "../../settings/ContentEditable";
import type { CraftComponentProps } from "../../../../../../shared/craft-types";
import { CraftButton } from "../../../../../../shared/ui-components/craft";
import type { EditorComponentProps } from "../../types";

export const Button = (props: CraftComponentProps) => {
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
    fontFamily,
    actions,
    isNew, // Ensure isNew is handled if present
  } = activeProps;

  // Logic hiển thị biến động
  const displayText = enabled ? text : parseText(text, userData);

  const actionHandlers = useActionHandler(actions, mode, onSelect);

  useDropAutoPosition(isNew);
  useFontLoader(fontFamily);

  // Định nghĩa style object inline từ activeProps
  // Render component ContentEditableComponent để hỗ trợ sửa text trực tiếp
  return (
    <CraftButton
      as={ContentEditableComponent}
      connect={connect}
      drag={drag}
      className="px-6 py-2 shadow-md font-medium hover:opacity-90"
      html={displayText}
      onChange={(val: string) =>
        setProp((nodeProps: EditorComponentProps) => {
          if (!nodeProps.content) nodeProps.content = {};
          nodeProps.content.text = val;
        })
      }
      id={activeProps.elementId || undefined}
      {...actionHandlers}
      onMouseEnter={(e: MouseEvent<HTMLDivElement>) => {
        setIsHovered(true);
        if (actionHandlers.onMouseEnter) actionHandlers.onMouseEnter(e);
      }}
      onMouseLeave={(e: MouseEvent<HTMLDivElement>) => {
        setIsHovered(false);
        if (actionHandlers.onMouseLeave) actionHandlers.onMouseLeave(e);
      }}
      // Chúng ta truyền activeProps (phẳng) giả lập cấu trúc chuẩn
      content={props.content}
      layout={{...activeProps} as CraftComponentProps["layout"]}
      style={{ default: activeProps } as CraftComponentProps["style"]}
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
