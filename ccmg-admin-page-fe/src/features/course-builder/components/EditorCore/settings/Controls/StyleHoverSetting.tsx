import React from "react";
import { ColorSetting } from "./ColorSetting";
import { BoxShadowSetting } from "./BoxShadowSetting";
import { TransitionSetting } from "./TransitionSetting";
import type { EditorDynamicValue, EditorRecord } from "../../types";

interface StyleHoverSettingsProps {
  values?: EditorRecord;
  onChange: (key: string, value: EditorDynamicValue) => void;
}

export const StyleHoverSetting: React.FC<StyleHoverSettingsProps> = ({
  values,
  onChange,
}) => {
  const style = values || {};

  return (
    <div className="space-y-4 pt-2">
      <ColorSetting
        label="Text Color"
        value={style.color}
        onChange={(val) => onChange("color", val)}
      />

      <ColorSetting
        label="Background Color"
        value={style.backgroundColor || style.background}
        onChange={(val) => onChange("background", val)}
      />

      <ColorSetting
        label="Border Color"
        value={style.borderColor}
        onChange={(val) => onChange("borderColor", val)}
      />

      <BoxShadowSetting
        label="Shadow"
        value={style.boxShadow || "none"}
        onChange={(val) => onChange("boxShadow", val)}
      />

      <TransitionSetting
        duration={style.transitionDuration}
        timingFunction={style.transitionTimingFunction}
        delay={style.transitionDelay}
        onChange={onChange}
      />
    </div>
  );
};
