import { useState, useEffect } from "react";
import {
  Tooltip,
  Popover,
  Typography,
} from "antd";
import { Ban, Settings2 } from "lucide-react";

import { SliderSetting } from "./SliderSetting";
import { ColorSetting } from "./ColorSetting";

const { Text } = Typography;

interface BoxShadowSettingProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

interface ShadowValues {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

const parseShadow = (shadowString: string): ShadowValues => {
  if (!shadowString || shadowString === "none") {
    return {
      x: 0,
      y: 4,
      blur: 6,
      spread: 0,
      color: "rgba(0, 0, 0, 0.1)",
      inset: false,
    };
  }

  const inset = shadowString.includes("inset");
  const parts = shadowString.replace("inset", "").trim().split(/\s+/);

  return {
    x: parseInt(parts[0]) || 0,
    y: parseInt(parts[1]) || 0,
    blur: parseInt(parts[2]) || 0,
    spread: parseInt(parts[3]) || 0,
    color: parts[4] || "rgba(0, 0, 0, 0.1)",
    inset,
  };
};

const buildShadow = (values: ShadowValues): string => {
  if (
    values.x === 0 &&
    values.y === 0 &&
    values.blur === 0 &&
    values.spread === 0
  ) {
    return "none";
  }

  const { x, y, blur, spread, color, inset } = values;
  return `${inset ? "inset " : ""}${x}px ${y}px ${blur}px ${spread}px ${color}`;
};

export const BoxShadowSetting = ({
  label,
  value,
  onChange,
}: BoxShadowSettingProps) => {
  const [shadow, setShadow] = useState<ShadowValues>(parseShadow(value));

  useEffect(() => {
    setShadow(parseShadow(value));
  }, [value]);

  const handleChange = (updates: Partial<ShadowValues>) => {
    const newShadow = { ...shadow, ...updates };
    setShadow(newShadow);
    onChange(buildShadow(newShadow));
  };

  // Content của Popover chỉnh sửa chi tiết
  const content = (
    <div className="w-64">
      {/* 1. MÀU SẮC */}
      <ColorSetting
        label="Màu bóng"
        value={shadow.color}
        onChange={(val) => handleChange({ color: val })}
      />

      {/* 2. VỊ TRÍ (Horizontal & Vertical) */}
      <SliderSetting
        label="Ngang (X)"
        value={shadow.x}
        min={-50}
        max={50}
        onChange={(val) => handleChange({ x: val })}
      />
      <SliderSetting
        label="Dọc (Y)"
        value={shadow.y}
        min={-50}
        max={50}
        onChange={(val) => handleChange({ y: val })}
      />

      {/* 3. ĐỘ MỜ & LAN TỎA */}
      <SliderSetting
        label="Độ mờ (Blur)"
        value={shadow.blur}
        min={0}
        max={100}
        onChange={(val) => handleChange({ blur: val })}
      />
      <SliderSetting
        label="Lan tỏa (Spread)"
        value={shadow.spread}
        min={-50}
        max={50}
        onChange={(val) => handleChange({ spread: val })}
      />

      {/* 4. LOẠI BÓNG (Outline / Inset) */}
      <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
        <span className="text-xs font-semibold text-gray-500 uppercase">
          Vị trí
        </span>
        <div className="flex bg-gray-100 p-0.5 rounded">
          <button
            onClick={() => handleChange({ inset: false })}
            className={`px-3 py-1 text-xs rounded-sm transition-all ${
              !shadow.inset
                ? "bg-white shadow-sm text-blue-600 font-medium"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Outline
          </button>
          <button
            onClick={() => handleChange({ inset: true })}
            className={`px-3 py-1 text-xs rounded-sm transition-all ${
              shadow.inset
                ? "bg-white shadow-sm text-blue-600 font-medium"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Inset
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-1.5">
        {label && (
          <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
            {label}
          </Text>
        )}

        <div className="flex gap-1">
          {/* Nút Xóa Shadow (Reset về none) */}
          <Tooltip title="Xóa bóng">
            <button
              onClick={() => onChange("none")}
              className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors"
            >
              <Ban size={14} />
            </button>
          </Tooltip>

          {/* Nút Mở Popover Chỉnh Sửa */}
          <Popover
            content={content}
            trigger="click"
            placement="left"
            overlayClassName="shadow-setting-popover"
            arrow={false}
          >
            <button className="flex items-center gap-2 px-2 py-1 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 border border-transparent hover:border-blue-200 rounded transition-all text-xs text-gray-600">
              <Settings2 size={12} />
              <span>Chỉnh sửa</span>
            </button>
          </Popover>
        </div>
      </div>

      <div className="flex items-center gap-3 p-2 bg-gray-50 rounded border border-gray-100 border-dashed">
        <div
          className="w-8 h-8 bg-white rounded-full border border-gray-200"
          style={{ boxShadow: value === "none" ? "none" : value }}
        />
        <span className="text-xs text-gray-400 font-mono truncate flex-1">
          {value === "none" ? "Không có bóng" : value}
        </span>
      </div>
    </div>
  );
};
