import { useEditor } from "@craftjs/core";
import { Radio, Typography } from "antd";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Group,
  Ungroup,
} from "lucide-react";

import { useAlignment } from "../../hooks/useAlignment";
import { useGrouping } from "../../hooks/useGrouping";

const { Text } = Typography;

export const GroupSetting = () => {
  const { selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  // logic căn lề
  const { alignNodes } = useAlignment();
  const { handleGroup, handleUngroup } = useGrouping();

  const handleAlign = (type: string) => {
    alignNodes(type);
  };

  return (
    <div className="p-4">
      <div className="mb-4 pb-2 border-b border-gray-200">
        <h3 className="font-bold text-sm text-gray-700">
          Selection ({selectedIds.length})
        </h3>
        <p className="text-xs text-gray-500">Multiple items selected</p>
      </div>

      {/* GROUP / UNGROUP ACTIONS */}
      <div className="mb-3">
        <div className="mb-1">
          <Text type="secondary" style={{ fontSize: 12 }}>
            Nhóm
          </Text>
        </div>
        <Radio.Group value={null} buttonStyle="solid" className="w-full flex">
          <Radio.Button
            value="group"
            onClick={handleGroup}
            className="flex-1 text-center flex justify-center items-center"
            title="Nhóm lại"
          >
            <Group size={16} />
          </Radio.Button>
          <Radio.Button
            value="ungroup"
            onClick={handleUngroup}
            className="flex-1 text-center flex justify-center items-center"
            title="Bỏ nhóm"
          >
            <Ungroup size={16} />
          </Radio.Button>
        </Radio.Group>
      </div>

      {/* ALIGNMENT CONTROLS (Only for Multi-Select) */}
      {selectedIds.length > 1 && (
        <>
          {/* HORIZONTAL ALIGNMENT */}
          <div className="mb-3">
            <div className="mb-1">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Căn ngang
              </Text>
            </div>
            <Radio.Group
              value={null}
              buttonStyle="solid"
              className="w-full flex"
            >
              <Radio.Button
                value="left"
                onClick={() => handleAlign("left")}
                className="flex-1 text-center flex justify-center items-center"
              >
                <AlignLeft size={16} />
              </Radio.Button>
              <Radio.Button
                value="center"
                onClick={() => handleAlign("center")}
                className="flex-1 text-center flex justify-center items-center"
              >
                <AlignCenter size={16} />
              </Radio.Button>
              <Radio.Button
                value="right"
                onClick={() => handleAlign("right")}
                className="flex-1 text-center flex justify-center items-center"
              >
                <AlignRight size={16} />
              </Radio.Button>
            </Radio.Group>
          </div>

          {/* VERTICAL ALIGNMENT */}
          <div className="mb-3">
            <div className="mb-1">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Căn dọc
              </Text>
            </div>
            <Radio.Group
              value={null}
              buttonStyle="solid"
              className="w-full flex"
            >
              <Radio.Button
                value="top"
                onClick={() => handleAlign("top")}
                className="flex-1 text-center flex justify-center items-center"
                title="Trên"
              >
                <AlignVerticalJustifyStart size={16} />
              </Radio.Button>
              <Radio.Button
                value="middle"
                onClick={() => handleAlign("middle")}
                className="flex-1 text-center flex justify-center items-center"
                title="Giữa"
              >
                <AlignVerticalJustifyCenter size={16} />
              </Radio.Button>
              <Radio.Button
                value="bottom"
                onClick={() => handleAlign("bottom")}
                className="flex-1 text-center flex justify-center items-center"
                title="Dưới"
              >
                <AlignVerticalJustifyEnd size={16} />
              </Radio.Button>
            </Radio.Group>
          </div>
        </>
      )}
    </div>
  );
};
