import { useNode } from "@craftjs/core";
import {
  Square,
  Maximize,
  Palette,
  Type,
  XCircle,
} from "lucide-react";
import { Typography, Switch } from "antd";

import {
  InputSetting,
  ColorSetting,
  BorderSetting,
  LayerSettings,
  SettingsSection,
  SettingsTabWrapper,
  SliderSetting,
  SelectSetting,
} from "../../settings/Controls";
import { fontsList } from "../../../../constants/editorData";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";
import type { EditorComponentProps } from "../../types";

const { Text } = Typography;

export const ModalSettings = () => {
  // Props nội dung (Dùng chung - Content)
  const {
    actions: { setProp },
    title,
    showCloseBtn,
  } = useNode((node) => ({
    title: node.data.props.content?.title,
    showCloseBtn: node.data.props.content?.showCloseBtn,
  }));

  // 1. Size & Layout
  const { propValue: width, setValue: setWidth } = useResponsiveProp("width");
  const { propValue: contentPadding, setValue: setContentPadding } =
    useResponsiveProp("contentPadding");

  // 2. Colors
  const { propValue: background, setValue: setBackground } =
    useResponsiveProp("background");
  const { propValue: overlayColor, setValue: setOverlayColor } =
    useResponsiveProp("overlayColor");

  // 3. Header
  const { propValue: headerBg, setValue: setHeaderBg } =
    useResponsiveProp("headerBg");
  const { propValue: titleColor, setValue: setTitleColor } =
    useResponsiveProp("titleColor");
  const { propValue: fontFamily, setValue: setFontFamily } =
    useResponsiveProp("fontFamily");

  // 4. Borders
  const { propValue: borderRadius, setValue: setBorderRadius } =
    useResponsiveProp("borderRadius");
  const { propValue: borderWidth, setValue: setBorderWidth } =
    useResponsiveProp("borderWidth");
  const { propValue: borderStyle, setValue: setBorderStyle } =
    useResponsiveProp("borderStyle");
  const { propValue: borderColor, setValue: setBorderColor } =
    useResponsiveProp("borderColor");

  // 5. Close Button Color
  const { propValue: closeBtnColor, setValue: setCloseBtnColor } =
    useResponsiveProp("closeBtnColor");

  const { propValue: zIndex } = useResponsiveProp("zIndex");

  // --- CONTENT TAB ---
  const contentTab = (
    <div className="space-y-5">
      <InputSetting
        label="Modal Title"
        value={title}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            if (!props.content) props.content = {};
            props.content.title = val;
          })
        }
      />
    </div>
  );

  // --- STYLE TAB ---
  const styleTab = (
    <div className="space-y-5">
      {/* 1. Size & Spacing */}
      <SettingsSection
        title="Size & Spacing"
        icon={<Maximize size={14} />}
        defaultExpanded
      >
        <SliderSetting
          label="Width"
          value={parseInt(width) || 520}
          unit="px"
          min={300}
          max={1200}
          onChange={(val) => setWidth(`${val}px`)}
        />
        <SliderSetting
          label="Content Padding"
          value={parseInt(contentPadding) || 20}
          unit="px"
          min={0}
          max={100}
          onChange={(val) => setContentPadding(`${val}px`)}
        />
      </SettingsSection>

      {/* 2. Header Style */}
      <SettingsSection
        title="Header Style"
        icon={<Type size={14} />}
        defaultExpanded
      >
        <ColorSetting
          label="Header Background"
          value={headerBg}
          onChange={setHeaderBg}
        />
        <ColorSetting
          label="Title Color"
          value={titleColor}
          onChange={setTitleColor}
        />
        <SelectSetting
          label="Font Family"
          value={fontFamily}
          type="font"
          options={fontsList}
          onChange={setFontFamily}
        />
      </SettingsSection>

      {/* 3. Background & Overlay */}
      <SettingsSection
        title="Background & Overlay"
        icon={<Palette size={14} />}
      >
        <ColorSetting
          label="Modal Background"
          value={background}
          onChange={setBackground}
        />
        <ColorSetting
          label="Overlay Color"
          value={overlayColor || "rgba(0,0,0,0.5)"}
          onChange={setOverlayColor}
        />
      </SettingsSection>

      {/* 4. Close Button Style */}
      <SettingsSection title="Close Button" icon={<XCircle size={14} />}>
        <div className="flex items-center justify-between mb-2">
          <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
            Show Close Button
          </Text>
          <Switch
            size="small"
            checked={showCloseBtn !== false}
            onChange={(checked) =>
              setProp((p: EditorComponentProps) => {
                if (!p.content) p.content = {};
                p.content.showCloseBtn = checked;
              })
            }
          />
        </div>
        <ColorSetting
          label="Close Icon Color"
          value={closeBtnColor || "#000000"}
          onChange={setCloseBtnColor}
        />
      </SettingsSection>

      {/* 5. Border & Style */}
      <SettingsSection title="Border & Radius" icon={<Square size={14} />}>
        <BorderSetting
          borderWidth={borderWidth}
          borderStyle={borderStyle}
          borderColor={borderColor}
          borderRadius={borderRadius}
          onBorderWidthChange={setBorderWidth}
          onBorderStyleChange={setBorderStyle}
          onBorderColorChange={setBorderColor}
          onBorderRadiusChange={setBorderRadius}
        />
      </SettingsSection>
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-5">
      <LayerSettings zIndex={zIndex} />
    </div>
  );

  return (
    <SettingsTabWrapper
      content={contentTab}
      style={styleTab}
      advanced={advancedTab}
    />
  );
};
