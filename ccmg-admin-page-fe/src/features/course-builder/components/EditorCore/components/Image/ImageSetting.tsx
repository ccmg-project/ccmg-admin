import { useNode } from "@craftjs/core";
import { Square, Sliders } from "lucide-react";

import {
  InputSetting,
  SelectSetting,
  LayerSettings,
  ImageUploadSetting,
  RadiusSetting,
  ActionsSetting,
  SliderSetting,
  BoxShadowSetting,
  SettingsTabWrapper,
  SettingsSection,
  ColorSetting,
} from "../../settings/Controls";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";

export const ImageSettings = () => {
  const {
    actions: { setProp },
    src,
    alt,
    caption,
    elementActions,
  } = useNode((node) => ({
    src: node.data.props.content?.src,
    alt: node.data.props.content?.alt,
    caption: node.data.props.content?.caption,
    elementActions: node.data.props.content?.actions,
  }));

  // ------ Responsive props  ----- //
  const { propValue: width, setValue: setWidth } = useResponsiveProp("width");
  const { propValue: height, setValue: setHeight } =
    useResponsiveProp("height");
  const { propValue: borderRadius, setValue: setBorderRadius } =
    useResponsiveProp("borderRadius");
  const { propValue: objectFit, setValue: setObjectFit } =
    useResponsiveProp("objectFit");
  const { propValue: zIndex } = useResponsiveProp("zIndex");
  const { propValue: boxShadow, setValue: setBoxShadow } =
    useResponsiveProp("boxShadow");
  const { propValue: opacity, setValue: setOpacity } =
    useResponsiveProp("opacity");
  const { propValue: borderWidth, setValue: setBorderWidth } =
    useResponsiveProp("borderWidth");
  const { propValue: borderStyle, setValue: setBorderStyle } =
    useResponsiveProp("borderStyle");
  const { propValue: borderColor, setValue: setBorderColor } =
    useResponsiveProp("borderColor");

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Image Source */}
      <ImageUploadSetting
        label="Upload Image"
        value={src}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.src = val;
          })
        }
      />
      <InputSetting
        label="Alt text"
        value={alt}
        placeholder="Image description"
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.alt = val;
          })
        }
      />

      <InputSetting
        label="Caption"
        value={caption}
        placeholder="Image caption"
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.caption = val;
          })
        }
      />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Size & Dimensions */}
      <SettingsSection
        title="Size & Dimensions"
        icon={<Square size={14} />}
        defaultExpanded={true}
      >
        <InputSetting label="Width" value={width} onChange={setWidth} />
        <InputSetting label="Height" value={height} onChange={setHeight} />
        <p className="text-xs text-gray-500 italic">TODO: Max-Width</p>
        <SelectSetting
          label="Object Fit"
          value={objectFit}
          options={[
            { value: "cover", label: "Cover" },
            { value: "contain", label: "Contain" },
            { value: "fill", label: "Fill" },
            { value: "none", label: "None" },
          ]}
          onChange={setObjectFit}
        />
      </SettingsSection>

      {/* Opacity (Normal/Hover) */}
      <SettingsSection
        title="Opacity"
        icon={<Sliders size={14} />}
        defaultExpanded={false}
      >
        <SliderSetting
          label="Opacity (Normal)"
          value={opacity}
          min={0}
          max={100}
          defaultValue={100}
          onChange={setOpacity}
        />
        <p className="text-xs text-gray-500 italic">TODO: Opacity on Hover</p>
      </SettingsSection>

      {/* CSS Filters */}
      <SettingsSection
        title="CSS Filters"
        icon={<Sliders size={14} />}
        defaultExpanded={false}
      >
        <p className="text-xs text-gray-500 italic">TODO: Blur (0-10px)</p>
        <p className="text-xs text-gray-500 italic">
          TODO: Brightness (0-200%)
        </p>
        <p className="text-xs text-gray-500 italic">TODO: Contrast (0-200%)</p>
        <p className="text-xs text-gray-500 italic">
          TODO: Saturation (0-200%)
        </p>
        <p className="text-xs text-gray-500 italic">
          TODO: Hue Rotate (0-360deg)
        </p>
      </SettingsSection>

      {/* Border & Radius */}
      <SettingsSection
        title="Border & Radius"
        icon={<Square size={14} />}
        defaultExpanded={false}
      >
        <RadiusSetting
          label="Border Radius"
          values={borderRadius}
          onChange={setBorderRadius}
        />
        <SliderSetting
          label="Border Width"
          value={borderWidth}
          min={0}
          max={10}
          defaultValue={0}
          onChange={setBorderWidth}
        />
        <SelectSetting
          label="Border Style"
          value={borderStyle}
          options={[
            {
              value: "solid",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-2 border-solid border-black"></div>
                </div>
              ),
            },
            {
              value: "dashed",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-2 border-dashed border-black"></div>
                </div>
              ),
            },
            {
              value: "dotted",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-[3px] border-dotted border-black"></div>
                </div>
              ),
            },
            {
              value: "double",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-4 border-double border-black"></div>
                </div>
              ),
            },
          ]}
          onChange={setBorderStyle}
        />
        <ColorSetting
          label="Border Color"
          value={borderColor}
          onChange={setBorderColor}
        />
      </SettingsSection>

      {/* Box Shadow */}
      <BoxShadowSetting
        label="Box Shadow"
        value={boxShadow || "none"}
        onChange={setBoxShadow}
      />
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-5">
      {/* Z-Index / ID / Classes */}
      <LayerSettings zIndex={zIndex} />

      {/* Actions */}
      <ActionsSetting
        value={elementActions}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.actions = val;
          })
        }
      />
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
