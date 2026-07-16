import React, { useRef } from "react";
import { Popover, Button, List, Typography } from "antd";
import { Braces } from "lucide-react";

import { SYSTEM_VARIABLES } from "features/course-builder/constants/editorData";
import { InputSetting } from "./InputSetting";

const { Text } = Typography;

type VariableInputSettingProps = React.ComponentProps<typeof InputSetting> & {
  label: string;
  onVariableSelect?: (variable: string) => void;
  labelStyle?: React.CSSProperties;
  onSelectionChange?: (selection: { start: number; end: number }) => void;
};

export const VariableInputSetting = (props: VariableInputSettingProps) => {
  const {
    label,
    value,
    onChange,
    placeholder,
    labelStyle,
    onSelectionChange,
    ...rest
  } = props;

  // focus vào input
  const inputRef = useRef<any>(null);
  // lưu vị trí con trỏ
  const cursorPositionRef = useRef<number | null>(null);

  // hàm lưu vị trí con trỏ
  const saveCursorPosition = (e: any) => {
    // e.target chính là thẻ input/textarea native
    if (e.target && typeof e.target.selectionStart === "number") {
      const start = e.target.selectionStart;
      const end = e.target.selectionEnd ?? start;

      cursorPositionRef.current = start;
      if (end > start) {
        onSelectionChange?.({ start, end });
      }
    }
  };

  const handleInsertVariables = (variable: string) => {
    const currentVal = (value as string) || "";
    // lấy vị trí con trỏ đã lưu, nếu chưa lưu thì mặc định chèn cuối dòng (currentVal.length)
    const insertPos =
      cursorPositionRef.current !== null
        ? cursorPositionRef.current
        : currentVal.length;

    const newValue =
      currentVal.substring(0, insertPos) +
      variable +
      currentVal.substring(insertPos);

    onChange?.(newValue);

    // cập nhật lại vị trí con trỏ ảo để nếu chèn tiếp sẽ chèn sau biến vừa thêm
    cursorPositionRef.current = insertPos + variable.length;

    // focus lại input
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus?.();
        const realInput =
          inputRef.current.input ||
          inputRef.current.resizableTextArea?.textArea ||
          inputRef.current;

        if (realInput && realInput.setSelectionRange) {
          const newPos = insertPos + variable.length;
          realInput.setSelectionRange(newPos, newPos);
        }
      }
    }, 0);
  };

  const variableContent = (
    <List
      size="small"
      dataSource={SYSTEM_VARIABLES}
      renderItem={(item) => (
        <List.Item
          className="cursor-pointer hover:bg-gray-100 transition-colors p-2 rounded"
          onClick={() => {
            handleInsertVariables(item.value);
          }}
        >
          <div className="flex flex-col">
            <span className="font-medium text-xs">{item.label}</span>
            <span className="text-xs text-gray-500">{item.value}</span>
          </div>
        </List.Item>
      )}
      style={{ maxHeight: "200px", overflowY: "auto", minWidth: "200px" }}
    />
  );

  const labelWithPopover = (
    <div className="flex justify-between items-center w-full">
      <Text
        className={`text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0 mb-1`}
        style={labelStyle}
      >
        {label}
      </Text>
      <Popover
        content={variableContent}
        title="Dynamic Variables"
        trigger="click"
        placement="bottomRight"
      >
        <Button
          size="small"
          type="text"
          icon={<Braces size={14} />}
          className="flex items-center justify-center text-gray-500 hover:text-blue-500"
          title="Chèn biến"
        />
      </Popover>
    </div>
  );

  return (
    <InputSetting
      {...rest}
      label={labelWithPopover}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      ref={inputRef}
      onBlur={saveCursorPosition}
      onClick={saveCursorPosition}
      onKeyUp={saveCursorPosition}
      onSelect={saveCursorPosition}
    />
  );
};
