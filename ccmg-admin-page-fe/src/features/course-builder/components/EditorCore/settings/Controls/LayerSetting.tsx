import { useNode } from "@craftjs/core";
import {
  InputNumber,
  Typography,
  Tooltip,
} from "antd";
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Hash,
  Type,
  Code,
} from "lucide-react";

import { InputSetting } from "./InputSetting";
import { useLayerActions } from "../../hooks/useLayerActions";
import type { EditorComponentProps, EditorRecord } from "../../types";

const { Text } = Typography;

export const LayerSettings = ({ zIndex }: { zIndex: number }) => {
  const {
    id,
    customName,
    displayName,
    elementId,
    className,
    actions: { setCustom, setProp },
  } = useNode((node) => ({
    id: node.id,
    customName: node.data.custom.displayName,
    displayName: node.data.displayName,
    elementId: node.data.props.elementId,
    className: node.data.props.className,
  }));

  const { bringToFront, sendToBack, moveLayerUp, moveLayerDown } =
    useLayerActions(id);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2 py-1 bg-blue-50/50 rounded border border-blue-100/50 mb-2">
        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">
          Node ID
        </span>
        <span className="text-[10px] font-mono text-blue-600">#{id}</span>
      </div>

      {/* 1. Tên Laye (Custom Name) */}
      <InputSetting
        label="Layer Name"
        value={customName || ""}
        placeholder={displayName}
        onChange={(val) => setCustom((data: EditorRecord) => (data.displayName = val))}
        prefix={<Type size={12} className="text-gray-400" />}
      />

      {/* 2. HTML ID */}
      <InputSetting
        label="HTML ID"
        value={elementId || ""}
        placeholder="my-section-id"
        onChange={(val) => setProp((props: EditorComponentProps) => (props.elementId = val))}
        prefix={<Hash size={12} className="text-gray-400" />}
      />

      {/* 3. CSS Classes */}
      <InputSetting
        label="CSS Classes"
        value={className || ""}
        placeholder="class-1 class-2"
        onChange={(val) => setProp((props: EditorComponentProps) => (props.className = val))}
        prefix={<Code size={12} className="text-gray-400" />}
      />

      {/* 4. Z-Index Control */}
      <ZIndexSetting
        value={zIndex}
        onChange={(val: number) =>
          setProp((props: EditorComponentProps) => {
            if (!props.style) props.style = {};
            if (!props.style.default) props.style.default = {};
            props.style.default.zIndex = val;
            if (props.zIndex !== undefined) delete props.zIndex;
          })
        }
        onBringToFront={bringToFront}
        onSendToBack={sendToBack}
        onIncrease={moveLayerUp}
        onDecrease={moveLayerDown}
      />
    </div>
  );
};

export const ZIndexSetting = ({
  value,
  onChange,
  onBringToFront,
  onSendToBack,
  onIncrease,
  onDecrease,
}: {
  value?: number;
  onChange: (value: number) => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
}) => {
  return (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-1.5">
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
          Z-Index (Layer)
        </Text>
        <span className="text-[10px] text-gray-400">
          {value === undefined || value === 0 ? "Auto" : value}
        </span>
      </div>

      <div className="flex items-center gap-1">
        {/* Nút Xuống cùng */}
        <Tooltip title="Send to back">
          <button
            onClick={onSendToBack}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            <ChevronsDown size={14} />
          </button>
        </Tooltip>

        {/* Nút Giảm */}
        <Tooltip title="Move down 1 layer">
          <button
            onClick={onDecrease}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            <ArrowDown size={14} />
          </button>
        </Tooltip>

        {/* Input Số Chính Giữa - Nổi bật */}
        <div className="flex-1">
          <InputNumber
            value={value}
            onChange={(val) => onChange(val || 0)}
            className="w-full text-center text-xs font-semibold"
            size="small"
            controls={false} // Tắt nút tăng giảm mặc định
            placeholder="Auto"
          />
        </div>

        {/* Nút Tăng */}
        <Tooltip title="Move up 1 layer">
          <button
            onClick={onIncrease}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            <ArrowUp size={14} />
          </button>
        </Tooltip>

        {/* Nút Lên cùng */}
        <Tooltip title="Bring to front">
          <button
            onClick={onBringToFront}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            <ChevronsUp size={14} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
};
