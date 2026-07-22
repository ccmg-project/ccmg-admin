import { useNode } from "@craftjs/core";
import { Palette, RotateCw } from "lucide-react";

import {
  SelectSetting,
  ColorSetting,
  SliderSetting,
  LayerSettings,
  ImageUploadSetting,
  ActionsSetting,
  SettingsTabWrapper,
  SettingsSection,
} from "../../settings/Controls";
import type { EditorComponentProps, EditorRecord } from "../../types";
import { SHAPE_OPTIONS } from "../../utils/shapeOptions";

const getContentProps = (props: EditorComponentProps): EditorRecord => {
  if (!props.content) props.content = {};
  return props.content;
};

const getLayoutProps = (props: EditorComponentProps): EditorRecord => {
  if (!props.layout) props.layout = {};
  return props.layout;
};

const getDefaultStyleProps = (props: EditorComponentProps): EditorRecord => {
  if (!props.style) props.style = {};
  if (!props.style.default) props.style.default = {};
  return props.style.default;
};

export const ShapeSettings = () => {
  const {
    shapeName,
    color,
    imageUrl,
    strokeColor,
    strokeWidth,
    opacity,
    width,
    height,
    zIndex,
    elementActions,
    actions: { setProp },
  } = useNode((node) => ({
    shapeName: node.data.props.content?.shapeName,
    color: node.data.props.style?.default?.color,
    imageUrl: node.data.props.content?.imageUrl,
    strokeColor: node.data.props.style?.default?.strokeColor,
    strokeWidth: node.data.props.style?.default?.strokeWidth,
    opacity: node.data.props.style?.default?.opacity,
    rotation: node.data.props.layout?.rotation,
    width: node.data.props.layout?.width,
    height: node.data.props.layout?.height,
    zIndex: node.data.props.style?.default?.zIndex, // zIndex is sometimes in style or layout. Let's put in style.default based on Button.
    elementActions: node.data.props.content?.actions,
  }));

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Shape Type */}
      <SelectSetting
        label="Shape Type"
        value={shapeName}
        options={SHAPE_OPTIONS}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            getContentProps(props).shapeName = val;
          })
        }
      />
      <ImageUploadSetting
        label="Fill with Image"
        value={imageUrl}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            getContentProps(props).imageUrl = val;
          })
        }
      />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Size Section */}
      <SettingsSection
        title="Size & Transform"
        icon={<RotateCw size={14} />}
        defaultExpanded={true}
      >
        <SliderSetting
          label="Width"
          value={parseInt(width)}
          min={20}
          max={500}
          defaultValue={100}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getLayoutProps(props).width = `${val}px`;
            })
          }
        />
        <SliderSetting
          label="Height"
          value={parseInt(height)}
          min={20}
          max={500}
          defaultValue={100}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getLayoutProps(props).height = `${val}px`;
            })
          }
        />
      </SettingsSection>

      {/* Colors Section */}
      <SettingsSection
        title="Colors"
        icon={<Palette size={14} />}
        defaultExpanded={true}
      >
        <ColorSetting
          label="Fill Color"
          value={color}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getDefaultStyleProps(props).color = val;
            })
          }
        />
        <ColorSetting
          label="Stroke Color"
          value={strokeColor || "transparent"}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getDefaultStyleProps(props).strokeColor = val;
            })
          }
        />
        <SliderSetting
          label="Stroke Width"
          value={strokeWidth || 0}
          min={0}
          max={10}
          defaultValue={0}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getDefaultStyleProps(props).strokeWidth = val;
            })
          }
        />
        <SliderSetting
          label="Opacity"
          value={opacity || 100}
          min={0}
          max={100}
          defaultValue={100}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              getDefaultStyleProps(props).opacity = val;
            })
          }
        />
      </SettingsSection>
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
          setProp((props: EditorComponentProps) => {
            getContentProps(props).actions = val;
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
