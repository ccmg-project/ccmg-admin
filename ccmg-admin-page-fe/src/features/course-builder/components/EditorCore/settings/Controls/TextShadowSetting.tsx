import {
  Popover,
  Button,
  Typography,
} from "antd";
import { Settings2, X } from "lucide-react";
import { ColorSetting } from "./ColorSetting";
import { SliderSetting } from "./SliderSetting";
import {
  parseTextShadow,
  stringifyTextShadow,
  type TextShadow,
} from "../../utils/textShadowParser";

const { Text } = Typography;

interface TextShadowSettingProps {
  label?: string;
  value: string; // Chuỗi CSS đầy đủ
  onChange: (value: string) => void;
}

export const TextShadowSetting = ({
  label = "Đổ bóng chữ",
  value,
  onChange,
}: TextShadowSettingProps) => {
  // Parse giá trị hiện tại
  const shadow = parseTextShadow(value);

  // Hàm update từng phần tử nhỏ
  const handleChange = (key: keyof TextShadow, newVal: string | number) => {
    const newShadow = { ...shadow, [key]: newVal };
    onChange(stringifyTextShadow(newShadow));
  };

  const handleReset = () => {
    onChange("none");
  };

  // Nội dung bên trong Popover (Hoặc Accordion)
  const content = (
    <div className="w-64 space-y-3">
      {/* Màu  */}
      <ColorSetting
        label="Màu bóng"
        value={shadow.color}
        onChange={(val) => handleChange("color", val)}
      />

      {/* Blur (Độ mờ) */}
      <SliderSetting
        label="Độ nhòe (Blur)"
        value={shadow.blur}
        onChange={(val) => handleChange("blur", val)}
        min={0}
        max={100}
        unit="px"
        showUnitSelector={false} // Text shadow chỉ dùng px
      />

      {/*Horizontal */}
      <SliderSetting
        label="Ngang (X)"
        value={shadow.x}
        onChange={(val) => handleChange("x", val)}
        min={-100}
        max={100} // Cho phép số âm
        unit="px"
        showUnitSelector={false}
      />

      {/*  Vertical  */}
      <SliderSetting
        label="Dọc (Y)"
        value={shadow.y}
        onChange={(val) => handleChange("y", val)}
        min={-100}
        max={100}
        unit="px"
        showUnitSelector={false}
      />
    </div>
  );

  return (
    <div className="mb-4">
      {/* HEADER */}
      <div className="flex justify-between items-center mb-2">
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
          {label}
        </Text>
        {value && value !== "none" && (
          <button
            onClick={handleReset}
            className="text-gray-400 hover:text-red-500"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* TRIGGER BUTTON */}
      <Popover
        content={
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            style={{ cursor: "auto" }}
          >
            {content}
          </div>
        }
        trigger="click"
        placement="left"
        overlayClassName="settings-popover"
      >
        <Button
          block
          size="middle" // Antd size
          className="flex items-center justify-between px-3 text-xs text-gray-600 border-gray-200 hover:border-blue-400 hover:text-blue-500"
        >
          <span className="flex items-center gap-2">
            <Settings2 size={14} />
            <span>Tùy chỉnh bóng</span>
          </span>

          {/* Preview màu bóng nhỏ */}
          {value && value !== "none" && (
            <div
              className="w-4 h-4 rounded-full border border-gray-200 shadow-sm"
              style={{ backgroundColor: shadow.color }}
            />
          )}
        </Button>
      </Popover>
    </div>
  );
};
