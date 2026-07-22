import {
  Popover,
  Button,
  Typography,
} from "antd";
import { Settings2, X } from "lucide-react";

import { ColorSetting } from "./ColorSetting";
import { SliderSetting } from "../Controls/SliderSetting";

const { Text } = Typography;

type TextStroke = {
  width: number;
  color: string;
};

const DEFAULT_TEXT_STROKE: TextStroke = {
  width: 0,
  color: "#000000",
};

interface TextStrokeSettingProps {
  label?: string;
  value: TextStroke;
  onChange: (value: TextStroke) => void;
}

export const TextStrokeSetting = ({
  label = "Viền chữ (Stroke)",
  value = DEFAULT_TEXT_STROKE,
  onChange,
}: TextStrokeSettingProps) => {
  // Xử lý thay đổi từng phần
  const handleChange = (key: keyof TextStroke, newVal: string | number) => {
    const newStroke: TextStroke = {
      ...value,
      [key]: key === "width" ? Number(newVal) : String(newVal),
    };

    if (
      key === "width" &&
      Number(newVal) > 0 &&
      (!value.color || value.color === "transparent")
    ) {
      newStroke.color = "#000000";
    }

    onChange(newStroke);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({ width: 0, color: "transparent" });
  };

  const isActive =
    value.width > 0 && value.color && value.color !== "transparent";

  const content = (
    <div className="w-64 space-y-3">
      {/* Màu viền */}
      <ColorSetting
        label="Màu viền"
        value={value.color}
        onChange={(val) => handleChange("color", val)}
      />

      {/* Độ dày */}
      <SliderSetting
        label="Độ dày (px)"
        value={value.width}
        onChange={(val) => handleChange("width", val)}
        min={0}
        max={10}
        step={0.1}
        unit="px"
        showUnitSelector={false}
      />
    </div>
  );

  return (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-2">
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
          {label}
        </Text>
        {isActive && (
          <button
            onClick={handleReset}
            className="text-gray-400 hover:text-red-500 transition-colors"
          >
            <X size={12} />
          </button>
        )}
      </div>

      <Popover
        content={
          <div
            // CHẶN SỰ KIỆN KÉO THẢ
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ cursor: "auto" }}
          >
            {content}
          </div>
        }
        trigger="click"
        placement="left"
        overlayClassName="settings-popover"
        getPopupContainer={() => document.body}
      >
        <Button
          block
          size="middle"
          className={`flex items-center justify-between px-3 text-xs border-gray-200 hover:border-blue-400 group ${
            isActive
              ? "text-blue-600 border-blue-200 bg-blue-50/30"
              : "text-gray-600"
          }`}
        >
          <span className="flex items-center gap-2">
            <Settings2 size={14} />
            <span>
              {isActive ? `Đang bật (${value.width}px)` : "Tùy chỉnh viền"}
            </span>
          </span>

          {isActive ? (
            <div
              className="w-4 h-4 rounded-full border border-gray-200 shadow-sm"
              style={{ backgroundColor: value.color }}
            />
          ) : (
            <></>
          )}
        </Button>
      </Popover>
    </div>
  );
};
