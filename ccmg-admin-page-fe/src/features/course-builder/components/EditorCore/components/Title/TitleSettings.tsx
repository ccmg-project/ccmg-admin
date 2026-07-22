import { useNode } from "@craftjs/core";
import {
  PenTool,
  Sparkles,
  Type,
} from "lucide-react";

import {
  ColorSetting,
  SliderSetting,
  SelectSetting,
  TextAlignSetting,
  LayerSettings,
  VerticalAlignSetting,
  ActionsSetting,
  SettingsTabWrapper,
  SettingsSection,
  VariableInputSetting,
} from "../../settings/Controls";
import { getFontWeightOptions } from "../../helper/getFontWeight";
// fonts
import { fontsList } from "../../../../constants/editorData";
import { parseUnit } from "../../utils/textParser";
import { getUnitConfig, type Unit } from "../../utils/unitConfig";
import { TextShadowSetting } from "../../settings/Controls/TextShadowSetting";
import { TextStrokeSetting } from "../../settings/Controls/StrokeSetting";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";
import type { EditorComponentProps } from "../../types";

export const TitleSettings = () => {
  const {
    actions: { setProp },
    level,
    text,
    elementActions,
  } = useNode((node) => ({
    level: node.data.props.content?.level,
    text: node.data.props.content?.text || "",
    elementActions: node.data.props.content?.actions || [],
  }));

  // Responsive props
  const { propValue: fontSize, setValue: setFontSize } =
    useResponsiveProp("fontSize");
  const { propValue: color, setValue: setColor } = useResponsiveProp("color");
  const { propValue: fontWeight, setValue: setFontWeight } =
    useResponsiveProp("fontWeight");
  const { propValue: fontFamily, setValue: setFontFamily } =
    useResponsiveProp("fontFamily");
  const { propValue: textAlign, setValue: setTextAlign } =
    useResponsiveProp("textAlign");
  const { propValue: verticalAlign, setValue: setVerticalAlign } =
    useResponsiveProp("verticalAlign");
  const { propValue: zIndex } = useResponsiveProp("zIndex");
  const { propValue: lineHeight, setValue: setLineHeight } =
    useResponsiveProp("lineHeight");
  const { propValue: letterSpacing, setValue: setLetterSpacing } =
    useResponsiveProp("letterSpacing");

  const { propValue: textDecoration, setValue: setTextDecoration } =
    useResponsiveProp("textDecoration");
  const { propValue: textShadow, setValue: setTextShadow } =
    useResponsiveProp("textShadow");
  const { propValue: textStroke, setValue: setTextStroke } =
    useResponsiveProp("textStroke");

  const textDecorationOptions = [
    {
      value: "none",
      label: "None (Mặc định)",
    },
    {
      value: "underline",
      label: <span>Underline</span>,
    },
    {
      value: "line-through",
      label: <span>Line-through</span>,
    },
    {
      value: "overline",
      label: <span>Overline</span>,
    },
  ];

  // tách unit ra
  const fontSizeData = parseUnit(fontSize || "32px");
  const lineHeightData = parseUnit(lineHeight || "1.2em");
  const letterSpacingData = parseUnit(letterSpacing || "0px");

  // lấy config
  const currentFsConfig = getUnitConfig("size", fontSizeData.unit as Unit);
  const currentLhConfig = getUnitConfig(
    "lineHeight",
    lineHeightData.unit as Unit
  );
  const currentLsConfig = getUnitConfig(
    "letterSpacing",
    letterSpacingData.unit as Unit
  );

  // font weight options
  const fontWeightOptions = getFontWeightOptions(fontFamily);

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Title Content (Textarea) */}
      <VariableInputSetting
        label="Title"
        value={text}
        type="textarea"
        rows={3}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            if (!props.content) props.content = {};
            props.content.text = val;
          })
        }
      />

      {/* HTML Tag (H1-H6, important for SEO) */}
      <SelectSetting
        label="HTML Tag"
        value={level}
        options={[
          { value: 1, label: "H1 (Main heading)" },
          { value: 2, label: "H2 (Subheading)" },
          { value: 3, label: "H3" },
          { value: 4, label: "H4" },
          { value: 5, label: "H5" },
          { value: 6, label: "H6" },
        ]}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            if (!props.content) props.content = {};
            props.content.level = Number(val);
          })
        }
      />

      {/* Alignment */}
      <TextAlignSetting value={textAlign} onChange={setTextAlign} />

      <VerticalAlignSetting value={verticalAlign} onChange={setVerticalAlign} />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Text Color */}
      <ColorSetting label="Text Color" value={color} onChange={setColor} />

      {/* Typography (Accordion) */}
      <SettingsSection
        title="Typography"
        icon={<Type size={14} />}
        defaultExpanded={true}
      >
        <SelectSetting
          label="Font Family"
          value={fontFamily}
          type="font"
          options={fontsList}
          onChange={setFontFamily}
        />
        <SliderSetting
          label="Font Size"
          value={fontSizeData.value}
          onChange={(val) => {
            setFontSize(`${val}${fontSizeData.unit}`);
          }}
          min={currentFsConfig.min}
          max={currentFsConfig.max}
          step={currentFsConfig.step}
          defaultValue={fontSizeData.value}
          unit={fontSizeData.unit as Unit}
          showUnitSelector={true}
          availableUnits={["px", "em", "rem", "%", "vh", "vw"]}
          onUnitChange={(newUnit) => {
            const newRange = getUnitConfig("size", newUnit);
            const newValue = newRange.min;
            setFontSize(`${newValue}${newUnit}`);
          }}
        />
        <SelectSetting
          label="Font Weight"
          value={fontWeight}
          options={fontWeightOptions}
          onChange={setFontWeight}
        />
        <SelectSetting
          label="Text Decoration"
          value={textDecoration}
          options={textDecorationOptions}
          onChange={setTextDecoration}
        />
        <SliderSetting
          label="Line Height"
          value={lineHeightData.value}
          onChange={(val) => {
            setLineHeight(`${val}${lineHeightData.unit}`);
          }}
          min={currentLhConfig.min}
          max={currentLhConfig.max}
          step={currentLhConfig.step}
          defaultValue={lineHeightData.value}
          unit={lineHeightData.unit as Unit}
          showUnitSelector={true}
          availableUnits={["px", "em", "rem"]}
          onUnitChange={(newUnit) => {
            const newRange = getUnitConfig("lineHeight", newUnit);
            const newValue = newRange.min;
            setLineHeight(`${newValue}${newUnit}`);
          }}
        />

        <SliderSetting
          label="Letter Spacing"
          value={letterSpacingData.value}
          onChange={(val) => {
            setLetterSpacing(`${val}${letterSpacingData.unit}`);
          }}
          min={currentLsConfig.min}
          max={currentLsConfig.max}
          step={currentLsConfig.step}
          defaultValue={letterSpacingData.value}
          unit={letterSpacingData.unit as Unit}
          showUnitSelector={true}
          availableUnits={["px", "em"]}
          onUnitChange={(newUnit) => {
            const newRange = getUnitConfig("letterSpacing", newUnit);
            const newValue = newRange.min;
            setLetterSpacing(`${newValue}${newUnit}`);
          }}
        />
      </SettingsSection>

      {/* Text Shadow (Accordion) - Placeholder for future */}
      <SettingsSection
        title="Text Shadow"
        icon={<Sparkles size={14} />}
        defaultExpanded={false}
      >
        <TextShadowSetting
          label="Text Shadow"
          value={textShadow || "none"}
          onChange={setTextShadow}
        />
      </SettingsSection>

      {/* Stroke (Accordion) - Optional, placeholder for future */}
      <SettingsSection
        title="Stroke"
        icon={<PenTool size={14} />}
        defaultExpanded={false}
      >
        <TextStrokeSetting
          label="Text Stroke"
          value={textStroke}
          onChange={setTextStroke}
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
