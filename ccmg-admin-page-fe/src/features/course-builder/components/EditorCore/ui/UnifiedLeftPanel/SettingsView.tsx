import React, { useState } from "react";
import { useEditor } from "@craftjs/core";
import type { DataNode } from "antd/es/tree";
import {
  Button,
  message,
  Tabs,
} from "antd";
import {
  ArrowLeft,
  Layers,
  Settings,
  Trash2,
} from "lucide-react";

import { GroupSetting } from "../../components/Group/GroupSettings";
import {
  getEditorComponentMeta,
  getNodeDisplayName,
} from "../../helper/getEditorComponentMeta";
import { getNodeIcon } from "../../helper/getNodeIcon";
import { isLastSection } from "../../utils/editorCheck";
import TreeTab from "./TreeTab";

const SettingsView = () => {
  const [activeTab, setActiveTab] = useState("settings");

  const { selectedIds, activeNodeId, nodes, actions, query } = useEditor(
    (state) => {
      const ids = Array.from(state.events.selected).filter(
        (id) => id !== "ROOT" && Boolean(state.nodes[id]),
      );

      return {
        selectedIds: ids,
        activeNodeId: ids[0] || null,
        nodes: state.nodes,
      };
    },
  );

  const selectedNode = activeNodeId && nodes[activeNodeId] ? nodes[activeNodeId] : null;
  const componentMeta =
    activeNodeId && selectedNode
      ? getEditorComponentMeta(
          activeNodeId,
          selectedNode,
          query.node(activeNodeId).isDeletable(),
        )
      : null;
  const SettingsComponent = selectedNode?.related?.settings as
    | React.ElementType
    | undefined;

  const constructTree = (
    nodeId: string,
    currentSelectedIds: string[],
  ): DataNode | null => {
    const node = nodes[nodeId];
    if (!node) return null;

    const name = getNodeDisplayName(node);
    const elementId = node.data.props.elementId;
    const isSelected = currentSelectedIds.includes(nodeId);

    return {
      key: nodeId,
      title: (
        <span className="flex items-center font-medium text-gray-600">
          {getNodeIcon(name)} {name}
          {elementId && (
            <span
              className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                isSelected
                  ? "border border-blue-600 bg-blue-500 text-white dark:border-blue-500"
                  : "bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500"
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
              constructTree(childId, currentSelectedIds),
            ).filter((child): child is DataNode => Boolean(child))
          : [],
    };
  };

  const rootTreeNode = nodes.ROOT ? constructTree("ROOT", selectedIds) : null;
  const treeData: DataNode[] = rootTreeNode ? [rootTreeNode] : [];

  const handleSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length > 0) actions.selectNode(String(selectedKeys[0]));
    else actions.clearEvents();
  };

  const handleDelete = () => {
    if (selectedIds.length > 1) {
      selectedIds.forEach((id) => actions.delete(id));
      message.success(`Deleted ${selectedIds.length} elements`);
      return;
    }

    if (!activeNodeId || !componentMeta?.isDeletable) return;

    if (isLastSection(query, activeNodeId)) {
      message.error("The last section cannot be deleted.");
      return;
    }

    actions.delete(activeNodeId);
    message.success("Deleted element");
  };

  const handleBack = () => {
    actions.clearEvents();
  };

  const settingsContent =
    selectedIds.length > 1 || componentMeta?.isGroup ? (
      <GroupSetting />
    ) : SettingsComponent ? (
      <div className="editor-settings-content">
        {React.createElement(SettingsComponent)}
      </div>
    ) : (
      <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 transition-colors dark:bg-gray-800">
          <Settings size={20} className="text-gray-400 dark:text-gray-500" />
        </div>
        <p className="text-sm text-gray-500 transition-colors dark:text-gray-400">
          {componentMeta
            ? "No settings are available for this component."
            : "Select a component to edit its settings."}
        </p>
      </div>
    );

  return (
    <div className="editor-settings-inspector flex h-full flex-col">
      <div className="editor-settings-header">
        <div className="editor-settings-title">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={16} />}
            onClick={handleBack}
            title="Back to components"
            className="dark:text-gray-300 dark:hover:bg-gray-700"
          />
          <div className="min-w-0">
            <div className="editor-settings-title-text">
              {selectedIds.length > 1
                ? `${selectedIds.length} selected`
                : componentMeta?.displayName || "Settings"}
            </div>
            <div className="editor-settings-type">
              {componentMeta?.type || "no selection"}
            </div>
          </div>
        </div>

        {selectedIds.length > 0 && activeTab === "settings" && (
          <Button
            danger
            type="text"
            size="small"
            icon={<Trash2 size={16} />}
            onClick={handleDelete}
            title="Delete selected"
          />
        )}
      </div>

      <Tabs
        centered
        activeKey={activeTab}
        onChange={setActiveTab}
        className="settings-tabs flex min-h-0 flex-1 flex-col"
        items={[
          {
            key: "settings",
            label: (
              <span className="flex items-center gap-2">
                <Settings size={14} />
                <span>Settings</span>
              </span>
            ),
            children: (
              <div className="h-full overflow-y-auto p-4 pb-20">
                {settingsContent}
              </div>
            ),
          },
          {
            key: "tree",
            label: (
              <span className="flex items-center gap-2">
                <Layers size={14} />
                <span>Layers</span>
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
