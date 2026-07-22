import { Select, Typography } from "antd";
import React from "react";
import { useFontLoader } from "../../hooks/useFontLoader";

const { Text } = Typography;

type SelectSettingValue = string | number;

type SelectSettingProps<TValue extends SelectSettingValue = SelectSettingValue> = {
  label?: string;
  value: TValue;
  options: { value: TValue; label: React.ReactNode }[];
  onChange: (value: TValue) => void;
  type?: "default" | "font";
  placeholder?: string;
};

const getSearchableOptionLabel = (label: React.ReactNode): string => {
  if (React.isValidElement<{ label?: string }>(label) && label.props.label) {
    return label.props.label;
  }

  return String(label ?? "");
};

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

export const SelectSetting = <TValue extends SelectSettingValue = SelectSettingValue>({
  label,
  value,
  options,
  onChange,
  type = "default",
  placeholder,
}: SelectSettingProps<TValue>) => {
  const processedOptions = options.map((opt) => ({
    ...opt,
    label:
      type === "font" ? (
        <FontOptionPreview
          label={String(opt.label)}
          value={String(opt.value)}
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
          getSearchableOptionLabel(option?.label)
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
