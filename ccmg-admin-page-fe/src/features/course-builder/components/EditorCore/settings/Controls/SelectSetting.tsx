import { Select, Typography } from "antd";
import { useFontLoader } from "../../hooks/useFontLoader";
import type React from "react";
const { Text } = Typography;

type SelectSettingProps = {
  label?: string;
  value: string | number;
  options: { value: string | number; label: React.ReactNode }[];
  onChange: (value: any) => void;
  type?: "default" | "font";
  placeholder?: string;
};

// component Font Preview
const FontOptionPreview = ({
  label,
  value,
}: {
  label: string;
  value: string;
}) => {
  useFontLoader(value);
  return (
    <span className="flex items-center justify-between w-full">
      <span style={{ fontFamily: value, fontSize: "14px" }}>{label}</span>
    </span>
  );
};

// Main component
export const SelectSetting = ({
  label,
  value,
  options,
  onChange,
  type = "default",
  placeholder,
}: SelectSettingProps) => {
  const processedOptions = options.map((opt) => ({
    ...opt,
    label:
      type === "font" ? (
        <FontOptionPreview
          label={opt.label as string}
          value={opt.value as string}
        />
      ) : (
        opt.label
      ),
  }));
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      {label && (
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
          {label}
        </Text>
      )}

      <Select
        value={value}
        onChange={onChange}
        options={processedOptions}
        placeholder={placeholder}
        size="small"
        className="flex-1"
        popupClassName="custom-select-dropdown"
        showSearch
        filterOption={(input, option) =>
          // Logic tìm kiếm không phân biệt hoa thường
          (option?.label as any)?.props?.label
            ? (option?.label as any).props.label
                .toLowerCase()
                .includes(input.toLowerCase())
            : String(option?.label ?? "")
                .toLowerCase()
                .includes(input.toLowerCase())
        }
        optionLabelProp="label"
        suffixIcon={
          <svg
            width="10"
            height="6"
            viewBox="0 0 10 6"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M1 1L5 5L9 1"
              stroke="#9CA3AF"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        }
      />
    </div>
  );
};
