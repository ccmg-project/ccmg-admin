import { useNode } from "@craftjs/core";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";
import {
  Palette,
  Square,
  Layers,
} from "lucide-react";

import {
  ColorSetting,
  InputSetting,
  SpacingControl,
  SelectSetting,
  BoxShadowSetting,
  ImageUploadSetting,
  ActionsSetting,
  SettingsTabWrapper,
  SettingsSection,
  LayerSettings,
  BorderSetting,
} from "../../settings/Controls";
import type { EditorComponentProps } from "../../types";

export const ContainerSettings = () => {
  const {
    actions: { setProp },
  } = useNode();

  const { propValue: background, setValue: setBackground } =
    useResponsiveProp("background");
  const { propValue: backgroundImage, setValue: setBackgroundImage } =
    useResponsiveProp("backgroundImage");
  const { propValue: backgroundSize, setValue: setBackgroundSize } =
    useResponsiveProp("backgroundSize");
  const { propValue: backgroundPosition, setValue: setBackgroundPosition } =
    useResponsiveProp("backgroundPosition");
  const { propValue: padding, setValue: setPadding } =
    useResponsiveProp("padding");
  const { propValue: width, setValue: setWidth } = useResponsiveProp("width");
  const { propValue: height, setValue: setHeight } =
    useResponsiveProp("height");
  const { propValue: borderWidth, setValue: setBorderWidth } =
    useResponsiveProp("borderWidth");
  const { propValue: borderStyle, setValue: setBorderStyle } =
    useResponsiveProp("borderStyle");
  const { propValue: borderColor, setValue: setBorderColor } =
    useResponsiveProp("borderColor");
  const { propValue: borderRadius, setValue: setBorderRadius } =
    useResponsiveProp("borderRadius");
  const { propValue: boxShadow, setValue: setBoxShadow } =
    useResponsiveProp("boxShadow");
  const { propValue: overflow, setValue: setOverflow } =
    useResponsiveProp("overflow");
  const { propValue: zIndex } = useResponsiveProp("zIndex");

  const paddingValue =
    typeof padding === "object"
      ? padding
      : { top: padding, right: padding, bottom: padding, left: padding };

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Appearance Group */}
      <SettingsSection
        title="Background"
        icon={<Palette size={14} />}
        defaultExpanded={true}
      >
        <ColorSetting
          label="Background Color"
          value={background}
          onChange={(val) => setBackground(val)}
        />
        <ImageUploadSetting
          label="Background Image"
          value={backgroundImage}
          onChange={(val) => setBackgroundImage(val)}
        />
        {backgroundImage && (
          <>
            <SelectSetting
              label="Background Size"
              value={backgroundSize}
              options={[
                { value: "cover", label: "Cover" },
                { value: "contain", label: "Contain" },
                { value: "auto", label: "Auto" },
              ]}
              onChange={(val) => setBackgroundSize(val)}
            />
            <SelectSetting
              label="Background Position"
              value={backgroundPosition}
              options={[
                { value: "center", label: "Center" },
                { value: "top", label: "Top" },
                { value: "bottom", label: "Bottom" },
                { value: "left", label: "Left" },
                { value: "right", label: "Right" },
              ]}
              onChange={(val) => setBackgroundPosition(val)}
            />
          </>
        )}
      </SettingsSection>

      <SettingsSection
        title="Border"
        icon={<Square size={14} />}
        defaultExpanded={false}
      >
        <BorderSetting
          borderWidth={borderWidth || 0}
          borderStyle={borderStyle || "solid"}
          borderColor={borderColor || "#e5e7eb"}
          borderRadius={borderRadius || { tl: 0, tr: 0, bl: 0, br: 0 }}
          onBorderWidthChange={(val) => setBorderWidth(val)}
          onBorderStyleChange={(val) => setBorderStyle(val)}
          onBorderColorChange={(val) => setBorderColor(val)}
          onBorderRadiusChange={(val) => setBorderRadius(val)}
        />
      </SettingsSection>

      {/* Effects Group */}
      <SettingsSection
        title="Shadow & Effects"
        icon={<Layers size={14} />}
        defaultExpanded={false}
      >
        <BoxShadowSetting
          label="Box Shadow"
          value={boxShadow}
          onChange={(val) => setBoxShadow(val)}
        />
        <SelectSetting
          label="Overflow"
          value={overflow}
          options={[
            { value: "visible", label: "Visible" },
            { value: "hidden", label: "Hidden" },
            { value: "scroll", label: "Scroll" },
            { value: "auto", label: "Auto" },
          ]}
          onChange={(val) => setOverflow(val)}
        />
      </SettingsSection>

      {/* Layout Group */}
      <SettingsSection
        title="Size & Spacing"
        icon={<Square size={14} />}
        defaultExpanded={false}
      >
        {width !== "100%" && (
          <>
            <InputSetting
              label="Width"
              value={width}
              onChange={(val) => setWidth(val)}
            />
            <InputSetting
              label="Height"
              value={height}
              onChange={(val) => setHeight(val)}
            />
          </>
        )}
        <SpacingControl
          label="Padding"
          values={paddingValue}
          onChange={(val) => setPadding(val)}
        />
      </SettingsSection>
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-4">
      <LayerSettings zIndex={zIndex} />
      <ActionsSetting
        value={[]}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            if (!props.content) props.content = {};
            props.content.actions = val;
          })
        }
      />
    </div>
  );

  return (
    <SettingsTabWrapper
      content={
        <div className="p-4 text-sm text-gray-500">No content settings</div>
      }
      style={styleTab}
      advanced={advancedTab}
    />
  );
};
