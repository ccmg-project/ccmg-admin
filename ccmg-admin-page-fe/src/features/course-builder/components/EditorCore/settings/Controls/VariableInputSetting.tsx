import React, { useRef } from "react";
import {
  Button,
  List,
  Popover,
  Typography,
} from "antd";
import { Braces } from "lucide-react";

import { SYSTEM_VARIABLES } from "../../../../constants/editorData";
import { InputSetting, type InputSettingRef } from "./InputSetting";

const { Text } = Typography;

type VariableInputSettingProps = React.ComponentProps<typeof InputSetting> & {
  label: string;
  labelStyle?: React.CSSProperties;
};

export const VariableInputSetting = (props: VariableInputSettingProps) => {
  const { label, value, onChange, placeholder, labelStyle, ...rest } = props;

  const inputRef = useRef<InputSettingRef | null>(null);
  const cursorPositionRef = useRef<number | null>(null);

  const saveCursorPosition = (
    e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (typeof e.currentTarget.selectionStart === "number") {
      cursorPositionRef.current = e.currentTarget.selectionStart;
    }
  };

  const handleInsertVariables = (variable: string) => {
    const currentVal = (value as string) || "";
    const insertPos =
      cursorPositionRef.current !== null
        ? cursorPositionRef.current
        : currentVal.length;

    const newValue =
      currentVal.substring(0, insertPos) +
      variable +
      currentVal.substring(insertPos);

    onChange?.(newValue);
    cursorPositionRef.current = insertPos + variable.length;

    setTimeout(() => {
      if (!inputRef.current) return;

      inputRef.current.focus?.();
      const realInput: HTMLInputElement | HTMLTextAreaElement | undefined =
        inputRef.current.input ||
        inputRef.current.resizableTextArea?.textArea;

      if (realInput?.setSelectionRange) {
        const newPos = insertPos + variable.length;
        realInput.setSelectionRange(newPos, newPos);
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
        className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0 mb-1"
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
          title="Insert variable"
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
