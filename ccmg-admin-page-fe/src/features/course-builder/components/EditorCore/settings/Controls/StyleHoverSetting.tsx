// settings/common/HoverSettings.tsx
import React from "react";
import { ColorSetting } from "./ColorSetting"; // Giả sử đường dẫn
import { BoxShadowSetting } from "./BoxShadowSetting"; // Giả sử bạn đã có component này
import { TransitionSetting } from "./TransitionSetting";

interface StyleHoverSettingsProps {
  values: any;
  onChange: (key: string, value: any) => void;
}

export const StyleHoverSetting: React.FC<StyleHoverSettingsProps> = ({
  values,
  onChange,
}) => {
  const style = values || {};

  return (
    <div className="space-y-4 pt-2">
      {/* Text Color */}
      <ColorSetting
        label="Text Color"
        value={style.color}
        onChange={(val) => onChange("color", val)}
      />

      {/* Background Color */}
      <ColorSetting
        label="Background Color"
        value={style.backgroundColor || style.background} // Handle cả 2 case
        onChange={(val) => onChange("background", val)}
      />

      {/*  Border Color */}
      <ColorSetting
        label="Border Color"
        value={style.borderColor}
        onChange={(val) => onChange("borderColor", val)}
      />

      {/* Box Shadow */}
      <BoxShadowSetting
        label="Shadow"
        value={style.boxShadow || "none"}
        onChange={(val) => onChange("boxShadow", val)}
      />

      {/* Transition Duration  */}
      <TransitionSetting
        duration={style.transitionDuration}
        timingFunction={style.transitionTimingFunction}
        delay={style.transitionDelay}
        onChange={onChange}
      />
    </div>
  );
};
