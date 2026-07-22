import {
  ColorPicker,
  Tooltip,
  Typography,
} from "antd";
import type { Color } from "antd/es/color-picker";
import { Globe } from "lucide-react";
import type React from "react";
const { Text } = Typography;

type ColorSettingProps = {
  label: string;
  value: string;
  onChange: (color: string) => void;
};

type LegacyColorPickerPopupProps = {
  overlayStyle: React.CSSProperties;
};

export const ColorSetting = ({ label, value, onChange }: ColorSettingProps) => {
  const handleChange = (color: Color) => {
    onChange(color.toHexString());
  };

  return (
    <div className="mb-3 flex justify-between items-center gap-3">
      <style>
        {`
          /* Class mặc định của Antd Color Picker Popup */
          .ant-popover {
            z-index: 4000 !important;
          }
        `}
      </style>
      <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
        {label}
      </Text>
      <div className="flex items-center ">
        {/* Nút Global  */}
        <Tooltip title="Global Colors (Coming soon)">
          <button className="p-1.5 border-r border-gray-100 hover:bg-gray-50 text-gray-400 transition-colors cursor-pointer">
            <Globe size={14} />
          </button>
        </Tooltip>

        {/* Color Picker */}
        <div className="p-1">
          <ColorPicker
            value={value}
            onChange={handleChange}
            format="hex"
            size="small"
            getPopupContainer={() => document.body}
            {...({ overlayStyle: { zIndex: 4000 } } as LegacyColorPickerPopupProps)}
            presets={[
              {
                label: "Cơ bản",
                colors: [
                  "#000000",
                  "#FFFFFF",
                  "#F44336",
                  "#E91E63",
                  "#9C27B0",
                  "#673AB7",
                  "#3F51B5",
                  "#2196F3",
                ],
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
