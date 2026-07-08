import { ColorSetting } from "./ColorSetting";
import { RadiusSetting } from "./RadiusSetting";
import { SliderSetting } from "./SliderSetting";
import { Ban } from "lucide-react";
import { SelectSetting } from "./SelectSetting";

type BorderSettingProps = {
  borderWidth: number;
  borderStyle: string;
  borderColor: string;
  borderRadius?: { tl: number; tr: number; bl: number; br: number };
  onBorderWidthChange: (value: number) => void;
  onBorderStyleChange: (value: string) => void;
  onBorderColorChange: (value: string) => void;
  onBorderRadiusChange?: (value: {
    tl: number;
    tr: number;
    bl: number;
    br: number;
  }) => void;
};

export const BorderSetting = ({
  borderWidth,
  borderStyle,
  borderColor,
  borderRadius,
  onBorderWidthChange,
  onBorderStyleChange,
  onBorderColorChange,
  onBorderRadiusChange,
}: BorderSettingProps) => {
  const borderStyleOptions = [
    {
      value: "none",
      label: (
        <div className="flex justify-center items-center w-full min-w-[100px] h-6">
          <Ban size={14} className="text-gray-400" />
        </div>
      ),
    },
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
  ];

  return (
    <div className="space-y-4">
      {/* kiểu viền */}
      <SelectSetting
        label="Kiểu viền"
        value={borderStyle}
        onChange={onBorderStyleChange}
        options={borderStyleOptions}
      />

      {/* độ dày viền */}
      {borderStyle !== "none" && (
        <>
          <SliderSetting
            label="Độ dày"
            value={borderWidth}
            min={1}
            max={20}
            onChange={onBorderWidthChange}
          />
          <ColorSetting
            label="Màu viền"
            value={borderColor}
            onChange={onBorderColorChange}
          />
        </>
      )}

      {/* Bo góc */}
      {borderRadius && onBorderRadiusChange && (
        <RadiusSetting
          // Bạn nên sửa RadiusSetting để nó nhận prop label cho đồng bộ
          label="Bo góc"
          values={borderRadius}
          onChange={onBorderRadiusChange}
        />
      )}
    </div>
  );
};
