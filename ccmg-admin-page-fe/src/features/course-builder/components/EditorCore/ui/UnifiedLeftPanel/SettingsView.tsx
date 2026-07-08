import React, { useState } from "react";
import { useEditor } from "@craftjs/core";
import { Button, message, Tabs } from "antd";
import { Trash2, Layers, Settings, ArrowLeft } from "lucide-react";
import { isLastSection } from "../../utils/editorCheck";
import { getNodeIcon } from "../../helper/getNodeIcon";

import { GroupSetting } from "../../components/Group/GroupSettings";
import TreeTab from "./TreeTab";

const SettingsView = () => {
  const [activeTab, setActiveTab] = useState("settings");

  const { selectedIds, activeNodeId, nodes, actions, query } = useEditor(
    (state) => {
      const ids = Array.from(state.events.selected);
      return {
        selectedIds: ids,
        activeNodeId: ids[0],
        nodes: state.nodes,
      };
    }
  );

  const selectedNode = activeNodeId
    ? {
        id: activeNodeId,
        name: nodes[activeNodeId].data.name,
        settings:
          nodes[activeNodeId].related && nodes[activeNodeId].related.settings,
        isDeletable: query.node(activeNodeId).isDeletable(),
      }
    : null;

  // Tree construction
  const constructTree = (nodeId: string, selectedIds: string[]): any => {
    const node = nodes[nodeId];
    if (!node) return null;
    const name =
      node.data.custom.displayName || node.data.displayName || "Unknown";
    const elementId = node.data.props.elementId;
    const isSelected = selectedIds.includes(nodeId);

    return {
      key: nodeId,
      title: (
        <span className="flex items-center font-medium text-gray-600">
          {getNodeIcon(name)} {name}
          {elementId && (
            <span
              className={`ml-2 text-xs px-1.5 py-0.5 rounded ${
                isSelected
                  ? "text-white bg-blue-500 border border-blue-600 dark:border-blue-500"
                  : "text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800"
              }`}
            >
              #{elementId}
            </span>
          )}
        </span>
      ),
      children:
        node.data.nodes && node.data.nodes.length > 0
          ? node.data.nodes.map((childId) =>
              constructTree(childId, selectedIds)
            )
          : [],
    };
  };

  const treeData = nodes["ROOT"] ? [constructTree("ROOT", selectedIds)] : [];

  const handleSelect = (selectedKeys: any) => {
    if (selectedKeys.length > 0) actions.selectNode(selectedKeys[0]);
    else actions.clearEvents();
  };

  const handleDelete = () => {
    if (selectedIds.length > 1) {
      selectedIds.forEach((id) => actions.delete(id));
      message.success(`Đã xóa ${selectedIds.length} phần tử`);
    } else if (selectedNode) {
      if (isLastSection(query, selectedNode.id)) {
        message.error("Không thể xóa Section duy nhất còn lại!");
        return;
      }
      actions.delete(selectedNode.id);
      message.success("Đã xóa phần tử");
    }
  };

  const handleBack = () => {
    actions.clearEvents();
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-3 border-b dark:border-gray-800 bg-gray-50 dark:bg-[#162338] flex justify-between items-center transition-colors">
        <div className="flex items-center gap-2">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={16} />}
            onClick={handleBack}
            title="Quay lại"
            className="hover:bg-gray-200 dark:hover:bg-gray-700 dark:text-gray-300"
          />
          <span className="font-semibold text-sm text-gray-700 dark:text-gray-200">
            {selectedNode?.name || "Group"}
          </span>
        </div>

        {/* Delete Button */}
        {selectedIds.length > 0 && activeTab === "settings" && (
          <Button
            danger
            type="text"
            size="small"
            icon={<Trash2 size={16} />}
            onClick={handleDelete}
            title={
              selectedIds.length > 1 ? "Xóa các phần tử đã chọn" : "Xóa phần tử"
            }
          />
        )}
      </div>

      {/* Tabs */}
      <Tabs
        centered
        activeKey={activeTab}
        onChange={setActiveTab}
        className="flex-1 overflow-y-auto md:overflow-y-hidden flex flex-col"
        items={[
          {
            key: "settings",
            label: (
              <span className="flex items-center gap-2">
                <Settings size={14} /> <span>Cài đặt</span>
              </span>
            ),
            children: (
              <div
                className="h-[auto] md:h-[calc(100vh-180px)] overflow-y-auto p-4 pb-20"
                style={{ scrollbarGutter: "stable" }}
              >
                {selectedIds.length > 1 || selectedNode?.name === "Group" ? (
                  <GroupSetting />
                ) : selectedNode && selectedNode.settings ? (
                  <div className="">
                    {React.createElement(selectedNode.settings)}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16">
                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-3 transition-colors">
                      <Settings size={20} className="text-gray-400 dark:text-gray-500" />
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 text-sm text-center transition-colors">
                      {selectedNode
                        ? "Không có cài đặt cho thành phần này"
                        : "Chọn một thành phần để xem cài đặt"}
                    </p>
                  </div>
                )}
              </div>
            ),
          },
          {
            key: "tree",
            label: (
              <span className="flex items-center gap-2">
                <Layers size={14} /> <span>Lớp</span>
              </span>
            ),
            children: <TreeTab treeData={treeData} onSelect={handleSelect} />,
          },
        ]}
      />
    </div>
  );
};

export default SettingsView;
