import { useNode } from "@craftjs/core";
import { Palette, Square, RotateCw } from "lucide-react";

import {
  ColorSetting,
  SliderSetting,
  SelectSetting,
  RadiusSetting,
  SettingsTabWrapper,
  SettingsSection,
  ActionsSetting,
  TextAlignSetting,
  VerticalAlignSetting,
  LayerSettings,
} from "../../settings/Controls";
import { commonIcons } from "features/course-builder/constants/editorData";

export const IconSettings = () => {
  const {
    actions: { setProp },
    iconName,
    viewMode,
    shape,
    size,
    primaryColor,
    secondaryColor,
    padding,
    rotation,
    radius,
    strokeWidth,
    width,
    height,
    zIndex,
    elementActions, // Alias for actions prop
    textAlign,
    verticalAlign,
  } = useNode((node) => ({
    iconName: node.data.props.content?.iconName,
    viewMode: node.data.props.style?.default?.viewMode,
    shape: node.data.props.style?.default?.shape,
    size: node.data.props.style?.default?.size,
    primaryColor: node.data.props.style?.default?.primaryColor,
    secondaryColor: node.data.props.style?.default?.secondaryColor,
    padding: node.data.props.style?.default?.padding,
    rotation: node.data.props.layout?.rotation,
    radius: node.data.props.style?.default?.radius,
    strokeWidth: node.data.props.style?.default?.strokeWidth,
    width: node.data.props.layout?.width,
    height: node.data.props.layout?.height,
    zIndex: node.data.props.style?.default?.zIndex,
    elementActions: node.data.props.content?.actions,
    textAlign: node.data.props.style?.default?.textAlign,
    verticalAlign: node.data.props.style?.default?.verticalAlign,
  }));

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Icon Selection */}
      <SelectSetting
        label="Choose Icon"
        value={iconName}
        options={commonIcons}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.iconName = val;
          })
        }
      />

      {/* View Mode */}
      <SelectSetting
        label="View Mode"
        value={viewMode}
        options={[
          { value: "default", label: "Default" },
          { value: "stacked", label: "Stacked" },
          { value: "framed", label: "Framed" },
        ]}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.style) props.style = {};
            if (!props.style.default) props.style.default = {};
            props.style.default.viewMode = val;
          })
        }
      />

      {/* Shape (for Stacked/Framed only) */}
      {(viewMode === "stacked" || viewMode === "framed") && (
        <SelectSetting
          label="Shape"
          value={shape}
          options={[
            { value: "circle", label: "Circle" },
            { value: "square", label: "Square" },
          ]}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.style) props.style = {};
              if (!props.style.default) props.style.default = {};
              props.style.default.shape = val;
            })
          }
        />
      )}

      <TextAlignSetting
        value={textAlign}
        onChange={(val: string) =>
          setProp((props: any) => {
            if (!props.style) props.style = {};
            if (!props.style.default) props.style.default = {};
            props.style.default.textAlign = val;
          })
        }
      />
      
      <VerticalAlignSetting
        value={verticalAlign}
        onChange={(val: string) =>
          setProp((props: any) => {
            if (!props.style) props.style = {};
            if (!props.style.default) props.style.default = {};
            props.style.default.verticalAlign = val;
          })
        }
      />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Colors Section */}
      <SettingsSection
        title="Colors"
        icon={<Palette size={14} />}
        defaultExpanded={true}
      >
        <ColorSetting
          label={
            viewMode === "stacked"
              ? "Background Color"
              : viewMode === "framed"
              ? "Border Color"
              : "Icon Color"
          }
          value={primaryColor}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.style) props.style = {};
              if (!props.style.default) props.style.default = {};
              props.style.default.primaryColor = val;
            })
          }
        />

        {viewMode === "stacked" && (
          <ColorSetting
            label="Icon Color"
            value={secondaryColor}
            onChange={(val) =>
              setProp((props: any) => {
                if (!props.style) props.style = {};
                if (!props.style.default) props.style.default = {};
                props.style.default.secondaryColor = val;
              })
            }
          />
        )}
        {viewMode === "framed" && (
          <ColorSetting
            label="Icon Color"
            value={primaryColor}
            onChange={(val) =>
              setProp((props: any) => {
                if (!props.style) props.style = {};
                if (!props.style.default) props.style.default = {};
                props.style.default.primaryColor = val;
              })
            }
          />
        )}
      </SettingsSection>

      {/* Size & Transform Section */}
      <SettingsSection
        title="Size & Transform"
        icon={<RotateCw size={14} />}
        defaultExpanded={true}
      >
        <SliderSetting
          label="Icon Size"
          value={size}
          min={16}
          max={128}
          defaultValue={32}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.style) props.style = {};
              if (!props.style.default) props.style.default = {};
              props.style.default.size = val;
            })
          }
        />
        <SliderSetting
          label="Stroke Width"
          value={strokeWidth}
          min={1}
          max={4}
          step={0.5}
          defaultValue={2}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.style) props.style = {};
              if (!props.style.default) props.style.default = {};
              props.style.default.strokeWidth = val;
            })
          }
        />
        <SliderSetting
          label="Container Width"
          value={parseInt(width)}
          min={20}
          max={200}
          defaultValue={60}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.layout) props.layout = {};
              props.layout.width = `${val}px`;
            })
          }
        />
        <SliderSetting
          label="Container Height"
          value={parseInt(height)}
          min={20}
          max={200}
          defaultValue={60}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.layout) props.layout = {};
              props.layout.height = `${val}px`;
            })
          }
        />
        <SliderSetting
          label="Padding"
          value={padding}
          min={0}
          max={50}
          defaultValue={8}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.style) props.style = {};
              if (!props.style.default) props.style.default = {};
              props.style.default.padding = val;
            })
          }
        />
        <SliderSetting
          label="Rotation"
          value={rotation || 0}
          min={0}
          max={360}
          defaultValue={0}
          onChange={(val) =>
            setProp((props: any) => {
              if (!props.layout) props.layout = {};
              props.layout.rotation = val;
            })
          }
        />
      </SettingsSection>

      {/* Border Radius (for Square shape only) */}
      {(viewMode === "stacked" || viewMode === "framed") &&
        shape === "square" && (
          <SettingsSection
            title="Border Radius"
            icon={<Square size={14} />}
            defaultExpanded={false}
          >
            <RadiusSetting
              label="Corner Radius"
              values={radius}
              onChange={(val) =>
                setProp((props: any) => {
                  if (!props.style) props.style = {};
                  if (!props.style.default) props.style.default = {};
                  props.style.default.radius = val;
                })
              }
            />
          </SettingsSection>
        )}

      <p className="text-xs text-gray-500 italic">
        TODO: Hover Animation (Grow, Shrink, Rotate, etc.)
      </p>
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-5">
      <p className="text-xs text-gray-500 italic">
        TODO: Margin (SpacingControl)
      </p>
      <p className="text-xs text-gray-500 italic">
        TODO: Padding (SpacingControl)
      </p>
      <p className="text-xs text-gray-500 italic">TODO: Background</p>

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
