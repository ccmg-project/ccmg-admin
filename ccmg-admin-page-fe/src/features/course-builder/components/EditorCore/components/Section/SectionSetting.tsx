import { useNode } from "@craftjs/core";
import { Palette, Square } from "lucide-react";

import {
  ColorSetting,
  LayerSettings,
  ImageUploadSetting,
  SettingsTabWrapper,
  SettingsSection,
  SliderSetting,
} from "../../settings/Controls";
import type { EditorComponentProps, EditorRecord } from "../../types";

export const SectionSettings = () => {
  const {
    background,
    backgroundImage,
    padding,
    height,
    actions: { setProp },
    zIndex,
  } = useNode((node) => {
    const props = node.data.props;
    // Safely access nested properties with fallbacks to root props
    return {
      background: props.style?.default?.background || props.background,
      backgroundImage: props.style?.default?.backgroundImage || props.imageUrl,
      padding: props.style?.default?.padding || props.padding,
      height: props.layout?.height || props.height,
      zIndex: props.style?.default?.zIndex || props.zIndex,
    };
  });

  // Helper to ensure nested objects exist
  const initStyle = (props: EditorComponentProps): EditorRecord => {
    if (!props.style) props.style = { default: {}, hover: {} };
    if (!props.style.default) props.style.default = {};
    return props.style.default;
  };

  const initLayout = (props: EditorComponentProps): EditorRecord => {
    if (!props.layout) props.layout = {};
    return props.layout;
  };

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      <ImageUploadSetting
        label="Background Image"
        value={backgroundImage || ""}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            const style = initStyle(props);
            style.backgroundImage = val;
            props.imageUrl = val; // Sync for legacy
          })
        }
      />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      <SettingsSection
        title="Layout & Spacing"
        icon={<Square size={14} />}
        defaultExpanded={true}
      >
        <SliderSetting
          label="Padding"
          value={padding}
          min={0}
          max={200}
          defaultValue={20}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const style = initStyle(props);
              style.padding = val;
              props.padding = val; // Sync
            })
          }
        />
        <SliderSetting
          label="Height"
          value={height}
          min={0}
          max={1000}
          defaultValue={400}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const layout = initLayout(props);
              layout.height = val;
              props.height = val; // Sync
            })
          }
        />
      </SettingsSection>

      <SettingsSection
        title="Background & Colors"
        icon={<Palette size={14} />}
        defaultExpanded={false}
      >
        <ColorSetting
          label="Background Color"
          value={background}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const style = initStyle(props);
              style.background = val;
              props.background = val; // Sync
            })
          }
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
