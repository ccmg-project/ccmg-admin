import {
  Button,
  Switch,
  message,
} from "antd";
import {
  PenTool,
  Sparkles,
  Type,
} from "lucide-react";
import { useState } from "react";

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
  InputSetting,
} from "../../settings/Controls";
import { fontsList } from "../../../../constants/editorData";
import { parseUnit } from "../../utils/textParser";
import { getUnitConfig, type Unit } from "../../utils/unitConfig";
import { TextShadowSetting } from "../../settings/Controls/TextShadowSetting";
import { TextStrokeSetting } from "../../settings/Controls/StrokeSetting";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";
import { getFontWeightOptions } from "../../helper/getFontWeight";
import { useNode } from "@craftjs/core";
import type { EditorComponentProps } from "../../types";

export const TextSettings = () => {
  const [inlineColor, setInlineColor] = useState("#111827");
  const [inlineFontSize, setInlineFontSize] = useState("16px");

  const {
    actions: { setProp },
    dom,
    text,
    elementActions,
  } = useNode((node) => ({
    dom: node.dom as HTMLElement | null,
    text: node.data.props.content?.text,
    elementActions: node.data.props.content?.actions,
  }));

  // ------ Responsive props  ----- //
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
  const { propValue: textTransform, setValue: setTextTransform } =
    useResponsiveProp("textTransform");
  const { propValue: textShadow, setValue: setTextShadow } =
    useResponsiveProp("textShadow");
  const { propValue: fontStyle, setValue: setFontStyle } =
    useResponsiveProp("fontStyle");
  const { propValue: textStroke, setValue: setTextStroke } =
    useResponsiveProp("textStroke");

  // Drop Cap Responsive
  const { propValue: dropCap, setValue: setDropCap } =
    useResponsiveProp("dropCap");
  const { propValue: dropCapColor, setValue: setDropCapColor } =
    useResponsiveProp("dropCapColor");
  const { propValue: dropCapFont, setValue: setDropCapFont } =
    useResponsiveProp("dropCapFont");
  const { propValue: dropCapSize, setValue: setDropCapSize } =
    useResponsiveProp("dropCapSize");
  const { propValue: dropCapSpacing, setValue: setDropCapSpacing } =
    useResponsiveProp("dropCapSpacing");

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

  const fontWeightOptions = getFontWeightOptions(fontFamily);

  const cleanupNestedInlineSpans = (root: HTMLElement) => {
    root.querySelectorAll("span").forEach((span) => {
      if (!span.getAttribute("style") && span.childNodes.length === 0) {
        span.remove();
      }
    });

    root.querySelectorAll("span").forEach((span) => {
      const parent = span.parentElement;
      if (
        parent?.tagName === "SPAN" &&
        parent.getAttribute("style") === span.getAttribute("style")
      ) {
        span.replaceWith(...Array.from(span.childNodes));
      }
    });

    root.normalize();
  };

  const applyInlineStyle = (styles: Record<string, string>) => {
    const selection = window.getSelection();

    if (
      !dom ||
      !selection ||
      selection.rangeCount === 0 ||
      selection.isCollapsed
    ) {
      message.warning("Select text on the canvas before applying inline style.");
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !dom.contains(range.startContainer) ||
      !dom.contains(range.endContainer)
    ) {
      message.warning(
        "Inline style can only be applied to the selected text component."
      );
      return;
    }

    const span = document.createElement("span");
    Object.entries(styles).forEach(([key, value]) => {
      if (value) span.style.setProperty(key, value);
    });

    try {
      const selectedContent = range.extractContents();
      span.appendChild(selectedContent);
      range.insertNode(span);
      cleanupNestedInlineSpans(dom);
    } catch {
      message.error("Unable to apply style to this selection.");
      return;
    }

    setProp((props: EditorComponentProps) => {
      if (!props.content) props.content = {};
      props.content.text = dom.innerHTML;
    });

    selection.removeAllRanges();
  };

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Text Editor (Textarea) with Variable Selector */}
      <VariableInputSetting
        label="Text Content"
        value={text}
        type="textarea"
        rows={6}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            if (!props.content) props.content = {};
            props.content.text = val;
          })
        }
      />

      <SettingsSection
        title="Inline Text Style"
        icon={<Type size={14} />}
        defaultExpanded={true}
      >
        <div className="grid grid-cols-2 gap-2 mb-3">
          <Button
            size="small"
            onClick={() => applyInlineStyle({ "font-weight": "700" })}
            onMouseDown={(event) => event.preventDefault()}
          >
            Bold
          </Button>
          <Button
            size="small"
            onClick={() => applyInlineStyle({ "font-style": "italic" })}
            onMouseDown={(event) => event.preventDefault()}
          >
            Italic
          </Button>
        </div>

        <ColorSetting
          label="Inline Color"
          value={inlineColor}
          onChange={setInlineColor}
        />
        <Button
          size="small"
          className="w-full mb-3"
          onClick={() => applyInlineStyle({ color: inlineColor })}
          onMouseDown={(event) => event.preventDefault()}
        >
          Apply color to selected text
        </Button>

        <InputSetting
          label="Inline Size"
          value={inlineFontSize}
          onChange={setInlineFontSize}
        />
        <Button
          size="small"
          className="w-full"
          onClick={() => applyInlineStyle({ "font-size": inlineFontSize })}
          onMouseDown={(event) => event.preventDefault()}
        >
          Apply size to selected text
        </Button>
      </SettingsSection>
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Alignment */}
      <TextAlignSetting value={textAlign} onChange={setTextAlign} />

      <VerticalAlignSetting value={verticalAlign} onChange={setVerticalAlign} />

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
          availableUnits={["px", "em", "rem"]}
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
          label="Font Style"
          value={fontStyle}
          options={[
            {
              label: <span style={{ fontStyle: "normal" }}>Normal</span>,
              value: "normal",
            },
            {
              label: <span style={{ fontStyle: "italic" }}>Italic</span>,
              value: "italic",
            },
            {
              label: <span style={{ fontStyle: "oblique" }}>Oblique</span>,
              value: "oblique",
            },
          ]}
          onChange={setFontStyle}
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
        <SelectSetting
          label="Text Transform"
          value={textTransform}
          type="font"
          options={[
            { label: "None", value: "none" },
            { label: "Uppercase", value: "uppercase" },
            { label: "Lowercase", value: "lowercase" },
            { label: "Capitalize", value: "capitalize" },
          ]}
          onChange={setTextTransform}
        />
      </SettingsSection>

      {/* Drop Cap Style (Only when Drop Cap is enabled) */}
      <SettingsSection
        title="Drop Cap Style"
        icon={<Sparkles size={14} />}
        defaultExpanded={false}
      >
        <div className="flex justify-between items-center mb-4">
          <span className="text-xs font-semibold text-gray-600">Kích hoạt</span>
          <Switch size="small" checked={dropCap} onChange={setDropCap} />
        </div>

        {dropCap && (
          <>
            <ColorSetting
              label="Drop Cap Color"
              value={dropCapColor || color}
              onChange={setDropCapColor}
            />
            <SelectSetting
              label="Drop Cap Font"
              type="font"
              value={dropCapFont || fontFamily}
              options={fontsList}
              onChange={setDropCapFont}
            />
            <SliderSetting
              label="Drop Cap Size"
              value={dropCapSize || parseInt(fontSize) * 3}
              onChange={setDropCapSize}
              min={20}
              max={200}
              defaultValue={48}
            />
            <SliderSetting
              label="Drop Cap Spacing"
              value={dropCapSpacing || 8}
              onChange={setDropCapSpacing}
              min={0}
              max={30}
              defaultValue={8}
              unit="px"
            />
          </>
        )}
      </SettingsSection>

      {/* Text Shadow */}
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

      {/* Stroke (Optional) */}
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
