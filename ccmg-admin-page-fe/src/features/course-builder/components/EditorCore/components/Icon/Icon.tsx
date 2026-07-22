import { useNode, useEditor } from "@craftjs/core";
import type { ComponentType, CSSProperties } from "react";
import * as Icons from "lucide-react";
import {
  FaFacebookF,
  FaFacebookMessenger,
  FaInstagram,
  FaLinkedinIn,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { FaTelegramPlane } from "react-icons/fa";

import { IconSettings } from "./IconSettings";
import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useActionHandler } from "../../hooks/useActionHandler";

import { resolveStyles } from "../../utils/styleResolver";
import { useDevice } from "../../contexts/deviceContextState";
import type { EditorComponentProps } from "../../types";

type IconComponentProps = {
  size?: string | number;
  color?: string;
  fill?: string;
  strokeWidth?: string | number;
  className?: string;
};

type EditorIconComponent = ComponentType<IconComponentProps>;

const BRAND_ICONS: Record<string, EditorIconComponent> = {
  Facebook: FaFacebookF,
  Instagram: FaInstagram,
  Twitter: FaXTwitter,
  XTwitter: FaXTwitter,
  Youtube: FaYoutube,
  LinkedIn: FaLinkedinIn,
  TikTok: FaTiktok,
  WhatsApp: FaWhatsapp,
  Messenger: FaFacebookMessenger,
  Telegram: FaTelegramPlane,
};

const LUCIDE_ICONS = Icons as unknown as Record<string, EditorIconComponent>;

export const Icon = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);
  // Ensure isNew is taken from nested content or direct props
  const isNew = props.content?.isNew || props.isNew;

  const {
    position,
    iconName,
    viewMode = "default", // default, stacked, framed
    shape = "circle", // circle, square
    size,
    primaryColor,
    secondaryColor,
    padding,
    rotation,
    radius,
    strokeWidth,
    width,
    height,
    top,
    left,
    elementId,
    zIndex,
    verticalAlign,
    actions,
  } = activeProps;

  const {
    id,
    connectors: { connect, drag: _drag },
  } = useNode();
  useDropAutoPosition(isNew);
  const isBrandIcon = Boolean(BRAND_ICONS[iconName]);
  const normalizedIconName = String(iconName || "");
  const IconComponent =
    BRAND_ICONS[normalizedIconName] || LUCIDE_ICONS[normalizedIconName] || Icons.Star;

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
    onSelect
  );

  const getContainerStyle = () => {
    const baseStyle: CSSProperties = {
      position: position || "relative",
      top: top === undefined ? "auto" : top,
      left: left === undefined ? "auto" : left,
      width,
      height,
      display: "flex",
      padding: `${padding}px`,
      zIndex: zIndex || 10,
      transform: `rotate(${rotation || 0}deg)`,
      justifyContent: "center",
      alignItems: verticalAlign || "center", // Vertical alignment
      ...actionStyle,
    };

    if (viewMode === "stacked") {
      // Solid background
      baseStyle.backgroundColor = primaryColor;
      baseStyle.borderRadius =
        shape === "circle"
          ? "50%"
          : typeof radius === "object"
          ? `${radius?.tl || 0}px ${radius?.tr || 0}px ${radius?.br || 0}px ${
              radius?.bl || 0
            }px`
          : `${radius}px`;
    } else if (viewMode === "framed") {
      // Hollow frame with border
      baseStyle.backgroundColor = "transparent";
      baseStyle.border = `2px solid ${primaryColor}`;
      baseStyle.borderRadius =
        shape === "circle"
          ? "50%"
          : typeof radius === "object"
          ? `${radius?.tl || 0}px ${radius?.tr || 0}px ${radius?.br || 0}px ${
              radius?.bl || 0
            }px`
          : `${radius}px`;
    } else {
      // Default: no background
      baseStyle.backgroundColor = "transparent";
    }

    return baseStyle;
  };

  const getIconColor = () => {
    if (viewMode === "stacked") {
      // Secondary color for icon on solid background
      return secondaryColor;
    } else {
      // Primary color for icon
      return primaryColor;
    }
  };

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
      style={getContainerStyle()}
      {...events}
    >
      <IconComponent
        size={size}
        color={getIconColor()}
        {...(!isBrandIcon ? { fill: "none", strokeWidth } : {})}
      />
    </div>
  );
};

Icon.craft = {
  props: {
    content: {
      iconName: "Star",
      actions: [],
      isNew: false,
    },
    layout: {
      width: "60px",
      height: "60px",
      rotation: 0,
      mobile: {},
    },
    style: {
      default: {
        viewMode: "default",
        shape: "circle",
        size: 32,
        primaryColor: "#3b82f6",
        secondaryColor: "#ffffff",
        padding: 8,
        radius: { tl: 8, tr: 8, bl: 8, br: 8 },
        strokeWidth: 2,
        zIndex: 10,
        textAlign: "center",
        verticalAlign: "center",
      },
      hover: {},
      active: {},
    },
  },
  related: { settings: IconSettings },
};
