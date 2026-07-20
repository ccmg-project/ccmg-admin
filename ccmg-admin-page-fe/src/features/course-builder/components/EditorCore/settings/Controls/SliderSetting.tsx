import {
  Slider,
  InputNumber,
  Select,
} from "antd";
import { useId } from "react";
import type { Unit } from "../../utils/unitConfig";

interface SliderSettingProps {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  unit?: Unit;
  onUnitChange?: (unit: Unit) => void;
  showUnitSelector?: boolean;
  availableUnits?: Unit[];
}

const DEFAULT_UNITS: Unit[] = ["px", "%", "em", "rem", "vh", "vw", "deg"];

export const SliderSetting = ({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  defaultValue = 0,
  unit,
  onUnitChange,
  showUnitSelector = false,
  availableUnits = DEFAULT_UNITS,
}: SliderSettingProps) => {
  const id = useId();

  return (
    <div className="mb-4">
      {/* HEADER: Label + Value + Unit */}
      <div className="flex justify-between items-center mb-1.5">
        <label
          htmlFor={id}
          className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0"
        >
          {label}
        </label>
        <div className="flex items-center gap-1">
          {/* Value Input */}
          <InputNumber
            id={id}
            value={value}
            onChange={(val) => onChange(val || defaultValue)}
            min={min}
            max={max}
            step={step}
            size="small"
            className="w-16 text-xs"
            controls={false}
          />

          {/* Unit Selector (if enabled) */}
          {showUnitSelector && unit && onUnitChange ? (
            <Select
              value={unit}
              onChange={onUnitChange}
              size="small"
              className="w-[60px]"
              bordered={false}
              options={availableUnits.map((u) => ({ value: u, label: u }))}
            />
          ) : (
            unit && (
              <span className="text-xs text-gray-500 w-8 text-right">
                {unit}
              </span>
            )
          )}
        </div>
      </div>

      {/* SLIDER */}
      <Slider
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        tooltip={{ open: false }}
        trackStyle={{ backgroundColor: "#3b82f6" }}
        handleStyle={{
          borderColor: "#3b82f6",
          backgroundColor: "#fff",
          boxShadow: "0 0 0 2px rgba(59, 130, 246, 0.2)",
        }}
        railStyle={{ backgroundColor: "#e5e7eb" }}
      />
    </div>
  );
};
