import React, { useState } from "react";
import { Zap } from "lucide-react";
import { Typography } from "antd";

import { SliderSetting } from "./SliderSetting";
import { SelectSetting } from "./SelectSetting";
import type { EditorDynamicValue } from "../../types";

const { Text } = Typography;

interface TransitionSettingProps {
  duration?: string; // "300ms"
  delay?: string; // "0ms"
  timingFunction?: string; // "ease"
  onChange?: (key: string, value: EditorDynamicValue) => void;
}

const timingOptions = [
  {
    label: "Ease (Default)",
    value: "ease",
  },
  { label: "Linear", value: "linear" },
  { label: "Ease In", value: "ease-in" },
  { label: "Ease Out", value: "ease-out" },
  { label: "Ease In Out", value: "ease-in-out" },
];

const presets = [
  { label: "Nhanh", dur: 150, del: 0, time: "ease-out" },
  { label: "Mượt", dur: 300, del: 0, time: "ease" },
  { label: "Chậm", dur: 500, del: 0, time: "ease-in-out" },
  { label: "Instant", dur: 0, del: 0, time: "linear" },
];

export const TransitionSetting: React.FC<TransitionSettingProps> = ({
  duration,
  delay,
  timingFunction,
  onChange,
}) => {
  // Parse values
  const durationValue = duration ? parseInt(duration) : 300;
  const delayValue = delay ? parseInt(delay) : 0;
  const currentTiming = timingFunction || "ease";

  // --- LOGIC PREVIEW ---
  const [isHoverPreview, setIsHoverPreview] = useState(false);

  const applyPreset = (preset: (typeof presets)[0]) => {
    if (onChange) {
      onChange("transitionDuration", `${preset.dur}ms`);
      onChange("transitionDelay", `${preset.del}ms`);
      onChange("transitionTimingFunction", preset.time);
    }
  };

  return (
    <div className="border-t border-gray-100 pt-4 mt-4 space-y-4">
      {/* header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Zap size={16} />
          <Text className="text-sm font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
            Hiệu ứng & Animation
          </Text>
        </div>
      </div>

      {/* preview box */}
      <div
        className="w-full h-24 bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg border border-gray-200 relative overflow-hidden flex items-center justify-center cursor-pointer group shadow-sm hover:shadow-md transition-all"
        onMouseEnter={() => setIsHoverPreview(true)}
        onMouseLeave={() => setIsHoverPreview(false)}
      >
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10 pointer-events-none">
          <span className="bg-black/50 text-white text-[10px] px-2 py-1 rounded backdrop-blur-sm">
            Hover to Preview
          </span>
        </div>

        {/* Moving Object */}
        <div
          className="w-10 h-10 bg-blue-500 rounded-lg shadow-lg"
          style={{
            // Áp dụng chính xác các thông số đang chỉnh
            transition: `all ${durationValue}ms ${currentTiming} ${delayValue}ms`,
            transform: isHoverPreview
              ? "translateX(80px) rotate(180deg) scale(1.1)"
              : "translateX(-80px) rotate(0deg) scale(1)",
            background: isHoverPreview ? "#8b5cf6" : "#3b82f6", // Blue to Purple
            borderRadius: isHoverPreview ? "50%" : "8px",
          }}
        />
      </div>

      {/* presets */}
      <div className="flex gap-2 justify-between">
        {presets.map((p) => (
          <button
            key={p.label}
            onClick={() => applyPreset(p)}
            className="flex-1 py-1 text-[10px] bg-white border border-gray-200 rounded hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 transition-colors shadow-sm"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* slider duration */}
      <SliderSetting
        label="Thời gian (ms)"
        value={durationValue}
        min={0}
        max={2000}
        step={50}
        onChange={(val) => onChange?.("transitionDuration", `${val}ms`)}
      />
      {/* Slider Delay */}
      <SliderSetting
        label="Độ trễ (ms)"
        value={delayValue}
        min={0}
        max={1000}
        step={50}
        onChange={(val) => onChange?.("transitionDelay", `${val}ms`)}
      />

      {/* Select Timing */}
      <SelectSetting
        label="Kiểu chuyển động"
        value={currentTiming}
        options={timingOptions.map((t) => ({
          value: t.value,
          label: t.label,
        }))}
        onChange={(val) => onChange?.("transitionTimingFunction", val)}
      />

      {/* helper text giải thích */}
      <div className="text-[10px] text-gray-400 bg-gray-50 p-2 rounded">
        {currentTiming === "linear" && "Tốc độ không đổi từ đầu đến cuối."}
        {currentTiming === "ease" && "Bắt đầu chậm, nhanh dần, rồi chậm lại."}
        {currentTiming === "ease-in" && "Bắt đầu chậm, kết thúc nhanh."}
        {currentTiming === "ease-out" &&
          "Bắt đầu nhanh, kết thúc chậm (Phổ biến nhất)."}
        {currentTiming === "ease-in-out" && "Tăng giảm tốc độ mượt mà."}
      </div>
    </div>
  );
};
