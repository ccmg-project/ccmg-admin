import React from "react";

import { Tooltip, Typography } from "antd";

const { Text } = Typography;

interface Option {
  value: string;
  icon: React.ReactNode;
  tooltip: string;
}
type IconRadioGroupProps = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
};

const IconRadioGroup = ({
  label,
  value,
  onChange,
  options,
}: IconRadioGroupProps) => {
  return (
    <div className="mb-3 flex items-center gap-3">
      {label && (
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
          {label}
        </Text>
      )}

      <div className="flex gap-0.5 bg-gray-100 p-0.5 rounded border border-gray-200">
        {options.map((opt) => (
          <Tooltip title={opt.tooltip} key={opt.value}>
            <button
              type="button"
              onClick={() => onChange(opt.value)}
              className={`
                min-w-[32px] h-8 px-2 rounded transition-all flex items-center justify-center
                ${
                  value === opt.value
                    ? "bg-white text-gray-700 shadow-sm font-medium"
                    : "text-gray-500 hover:text-gray-700 hover:bg-white/50"
                }
              `}
            >
              {opt.icon}
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  );
};

export default IconRadioGroup;
