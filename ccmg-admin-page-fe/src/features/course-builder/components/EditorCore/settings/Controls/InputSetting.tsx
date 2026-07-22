import { Input, Typography } from "antd";
import type { InputRef } from "antd";
import React, { forwardRef } from "react";
import TextArea from "antd/es/input/TextArea";
import type { TextAreaRef } from "antd/es/input/TextArea";

const { Text } = Typography;

export type InputSettingRef = InputRef & Partial<TextAreaRef>;

type InputSettingProps = {
  label?: React.ReactNode;
  value?: string;
  placeholder?: string;
  addonBefore?: string;
  type?: "text" | "textarea";
  rows?: number; // Số dòng mặc định cho textarea
  prefix?: React.ReactNode; // Icon đầu
  suffix?: React.ReactNode; // Icon cuối
  addonAfter?: React.ReactNode;
  disabled?: boolean;
  ref?: React.RefObject<InputSettingRef | null>;
  layout?: "horizontal" | "vertical";
  css?: React.CSSProperties;
  onChange: (value: string) => void;
  // hàm xử lý sự kiện
  onClick?: React.MouseEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onSelect?: React.ReactEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onKeyUp?: React.KeyboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
};

export const InputSetting = forwardRef<InputSettingRef, InputSettingProps>(
  (
    {
      label,
      value,
      placeholder,
      onChange,
      type = "text",
      rows = 3,
      prefix,
      suffix,
      addonAfter,
      disabled = false,
      layout = "horizontal",
      ...rest
    }: InputSettingProps,
    ref
  ) => {
    return (
      <div
        className={`mb-3 ${
          type === "textarea" || layout === "vertical"
            ? "block"
            : "flex items-center justify-between"
        }`}
      >
        {label && (
          <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0 mb-1">
            {label}
          </Text>
        )}

        <div className="flex-1">
          {type === "textarea" ? (
            <TextArea
              ref={ref as React.Ref<TextAreaRef>}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              rows={rows}
              size="small"
              disabled={disabled}
              className="text-xs"
              {...rest}
            />
          ) : (
            <Input
              value={value}
              ref={ref as React.Ref<InputRef>}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              prefix={prefix}
              suffix={suffix}
              addonAfter={addonAfter}
              size="small"
              disabled={disabled}
              className="text-xs"
              {...rest}
            />
          )}
        </div>
      </div>
    );
  }
);
