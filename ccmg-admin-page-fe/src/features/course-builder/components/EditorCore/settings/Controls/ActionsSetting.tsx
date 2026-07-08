import { useState } from "react";
import {
  Typography,
  Button,
  Card,
  Select,
  Space,
  Checkbox,
  InputNumber,
  message,
  Dropdown,
} from "antd";
import type { MenuProps } from "antd";
import {
  Plus,
  Trash2,
  Edit,
  ArrowUp,
  ArrowDown,
  MoreVertical,
  ChevronLeft,
} from "lucide-react";

import type {
  Action,
  ActionType,
  EventType,
} from "../../utils/actionExecutor";
import { VariableInputSetting } from "./VariableInputSetting";
import { getActionIcon } from "../../helper/getActionIcon";

const { Text } = Typography;

interface ActionsSettingProps {
  value?: Action[];
  onChange?: (actions: Action[]) => void;
}

export const ActionsSetting = ({
  value = [],
  onChange,
}: ActionsSettingProps) => {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Action>>({
    event: "onClick",
    actionType: "navigate",
    target: "",
    openInNewTab: false,
    smoothScroll: true,
    delay: 0,
  });

  const resetForm = () => {
    setFormData({
      event: "onClick",
      actionType: "navigate",
      target: "",
      openInNewTab: false,
      smoothScroll: true,
      delay: 0,
    });
    setIsAdding(false);
    setEditingId(null);
  };

  const validateAction = (): string | null => {
    if (!formData.target?.trim() && formData.actionType !== "closeModal") {
      return "Target is required";
    }
    const target = formData.target || "";

    const isVariable = target.includes("{") || target.includes("}");

    if (isVariable) {
      return null; // cho qua không check url
    }

    if (formData.actionType === "navigate") {
      if (target.startsWith("/")) return null;

      try {
        new URL(target);
      } catch {
        return "Vui lòng nhập URL hợp lệ (https://...) hoặc dùng biến {{...}}";
      }
    }

    if (
      formData.actionType === "scroll" ||
      formData.actionType === "openModal"
    ) {
      if (!formData.target?.startsWith("#")) {
        return "Target ID must start with # (e.g., #section-1)";
      }
    }

    return null;
  };

  const handleSaveAction = () => {
    const error = validateAction();
    if (error) {
      message.error(error);
      return;
    }

    const action: Action = {
      id: editingId || Date.now().toString(),
      event: formData.event as EventType,
      actionType: formData.actionType as ActionType,
      target:
        formData.actionType === "closeModal"
          ? "active_modal"
          : formData.target!,
      label: getActionLabel(formData as Action),
      openInNewTab: formData.openInNewTab,
      smoothScroll: formData.smoothScroll,
      delay: formData.delay || 0,
    };

    if (editingId) {
      // Update existing
      onChange?.(value.map((a) => (a.id === editingId ? action : a)));
    } else {
      // Add new
      onChange?.([...value, action]);
    }

    resetForm();
  };

  const handleEditAction = (action: Action) => {
    setFormData({
      event: action.event,
      actionType: action.actionType,
      target: action.target,
      openInNewTab: action.openInNewTab || false,
      smoothScroll: action.smoothScroll !== false,
      delay: action.delay || 0,
    });
    setEditingId(action.id);
    setIsAdding(true);
  };

  const handleDeleteAction = (id: string) => {
    onChange?.(value.filter((action) => action.id !== id));
  };

  const handleMoveAction = (id: string, direction: "up" | "down") => {
    const index = value.findIndex((a) => a.id === id);
    if (
      (direction === "up" && index === 0) ||
      (direction === "down" && index === value.length - 1)
    ) {
      return;
    }

    const newActions = [...value];
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    [newActions[index], newActions[targetIndex]] = [
      newActions[targetIndex],
      newActions[index],
    ];
    onChange?.(newActions);
  };

  const getActionLabel = (action: Action) => {
    const eventLabels = {
      onClick: "Click",
      onHover: "Hover",
      onDoubleClick: "Double Click",
    };

    const actionLabels = {
      navigate: "Navigate to",
      scroll: "Scroll to",
      openModal: "Open Modal",
      closeModal: "Close Modal",
      custom: "Custom",
      call: "Call",
      zalo: "Call with Zalo",
      copy: "Copy",
      email: "Send Email",
    };

    if (action.actionType === "closeModal") {
      return `${eventLabels[action.event]} → Close Modal`;
    }

    return `${eventLabels[action.event]} → ${actionLabels[action.actionType]}`;
  };

  const getMenuProps = (action: Action): MenuProps => ({
    items: [
      {
        key: "edit",
        label: "Edit",
        icon: <Edit size={14} />,
        onClick: () => handleEditAction(action),
      },
      {
        key: "delete",
        label: "Delete",
        icon: <Trash2 size={14} />,
        danger: true,
        onClick: () => handleDeleteAction(action.id),
      },
    ],
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {isAdding && (
            <Button
              size="small"
              type="text"
              icon={<ChevronLeft size={16} />}
              onClick={resetForm}
              className="!p-0"
            />
          )}
          <Text strong className="text-xs">
            {isAdding
              ? editingId
                ? "Edit Action"
                : "New Action"
              : "Actions & Events"}
          </Text>
        </div>

        {!isAdding && (
          <Button
            size="small"
            icon={<Plus size={14} />}
            onClick={() => setIsAdding(true)}
          >
            Add
          </Button>
        )}
      </div>

      {/* List of existing actions */}
      {!isAdding && value.length > 0 && (
        <div className="space-y-2 mb-3">
          {value.map((action, index) => (
            <Card
              key={action.id}
              size="small"
              className="bg-gray-50 hover:border-blue-300 transition-colors"
              bodyStyle={{ padding: "8px 12px" }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  <span className="text-blue-600 mt-0.5 flex-shrink-0">
                    {getActionIcon(action.actionType)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <Text className="text-xs font-medium block">
                      {action.label}
                    </Text>
                    <Text
                      className="text-xs text-gray-500 block truncate"
                      type="secondary"
                    >
                      {action.target}
                    </Text>
                    {/* Additional info badges */}
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {action.openInNewTab && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded">
                          New Tab
                        </span>
                      )}
                      {action.smoothScroll &&
                        action.actionType === "scroll" && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded">
                            Smooth
                          </span>
                        )}
                      {action.delay ? (
                        <span className="text-[10px] px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded">
                          {action.delay}ms delay
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <div className="flex flex-col">
                    <Button
                      type="text"
                      size="small"
                      className="!h-5 !min-h-0 !px-1 text-gray-400 hover:text-blue-600"
                      disabled={index === 0}
                      icon={<ArrowUp size={12} />}
                      onClick={() => handleMoveAction(action.id, "up")}
                      title="Move up"
                    />
                    <Button
                      type="text"
                      size="small"
                      className="!h-5 !min-h-0 !px-1 text-gray-400 hover:text-blue-600"
                      disabled={index === value.length - 1}
                      icon={<ArrowDown size={12} />}
                      onClick={() => handleMoveAction(action.id, "down")}
                      title="Move down"
                    />
                  </div>

                  <Dropdown
                    menu={getMenuProps(action)}
                    trigger={["click"]}
                    placement="bottomRight"
                  >
                    <Button
                      type="text"
                      size="small"
                      icon={<MoreVertical size={14} />}
                      className="text-gray-500"
                    />
                  </Dropdown>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit action form  */}
      {isAdding && (
        <Card size="small" className="mb-3 bg-blue-50/30 border-blue-100">
          <Space direction="vertical" className="w-full" size="small">
            <div>
              <Text className="text-xs text-gray-500 block mb-1">Event</Text>
              <Select
                size="small"
                className="w-full"
                value={formData.event}
                onChange={(val) => setFormData({ ...formData, event: val })}
                options={[
                  { value: "onClick", label: "On Click" },
                  { value: "onHover", label: "On Hover" },
                  { value: "onDoubleClick", label: "On Double Click" },
                ]}
              />
            </div>

            <div>
              <Text className="text-xs text-gray-500 block mb-1">
                Action Type
              </Text>
              <Select
                size="small"
                className="w-full"
                value={formData.actionType}
                onChange={(val) =>
                  setFormData({ ...formData, actionType: val, target: "" })
                }
                options={[
                  { value: "navigate", label: "Navigate to URL" },
                  { value: "scroll", label: "Scroll to Section" },
                  { value: "openModal", label: "Open Modal" },
                  { value: "closeModal", label: "Close Modal" },
                  { value: "call", label: "Call" },
                  { value: "zalo", label: "Call with Zalo" },
                  { value: "copy", label: "Copy" },
                  { value: "email", label: "Send Email" },
                  { value: "custom", label: "Custom JavaScript" },
                ]}
              />
            </div>

            <div>
              <VariableInputSetting
                layout="vertical"
                label={
                  formData.actionType === "navigate"
                    ? "URL"
                    : formData.actionType === "scroll"
                    ? "Section ID"
                    : formData.actionType === "openModal"
                    ? "Modal ID"
                    : formData.actionType === "call"
                    ? "Phone Number"
                    : formData.actionType === "zalo"
                    ? "Phone Number"
                    : formData.actionType === "copy"
                    ? "Text to copy"
                    : formData.actionType === "email"
                    ? "Email Address"
                    : formData.actionType === "custom"
                    ? "JavaScript Code"
                    : "Target"
                }
                type={formData.actionType === "custom" ? "textarea" : "text"}
                rows={3}
                placeholder={
                  formData.actionType === "navigate"
                    ? "https://example.com"
                    : formData.actionType === "scroll"
                    ? "section-id"
                    : formData.actionType === "openModal"
                    ? "modal-id"
                    : formData.actionType === "call"
                    ? "123456789"
                    : formData.actionType === "zalo"
                    ? "123456789"
                    : formData.actionType === "copy"
                    ? "Text to copy"
                    : formData.actionType === "email"
                    ? "email@example.com"
                    : "console.log('Hello World');"
                }
                prefix={
                  formData.actionType === "scroll" ||
                  formData.actionType === "openModal" ? (
                    <span className="text-gray-400 font-bold">#</span>
                  ) : formData.actionType === "call" ? (
                    <span className="text-gray-400 font-bold">tel:</span>
                  ) : formData.actionType === "email" ? (
                    <span className="text-gray-400 font-bold">mailto:</span>
                  ) : formData.actionType === "zalo" ? (
                    <span className="text-gray-400 font-bold">https://zalo.me/</span>
                  ) : null
                }
                value={
                  formData.actionType === "scroll" ||
                  formData.actionType === "openModal"
                    ? formData.target?.replace("#", "")
                    : formData.actionType === "call"
                    ? formData.target?.replace("tel:", "")
                    : formData.target
                }
                onChange={(val: string) => {
                  let finalVal = val;
                  if (
                    formData.actionType === "scroll" ||
                    formData.actionType === "openModal"
                  ) {
                    finalVal = `#${val.replace("#", "")}`;
                  }
                  if (formData.actionType === "call") {
                    finalVal = `tel:${val.replace("tel:", "")}`;
                  }
                  setFormData({ ...formData, target: finalVal });
                }}
              />
            </div>

            {/* Navigate options */}
            {formData.actionType === "navigate" && (
              <Checkbox
                checked={formData.openInNewTab}
                onChange={(e) =>
                  setFormData({ ...formData, openInNewTab: e.target.checked })
                }
              >
                <Text className="text-xs">Open in new tab</Text>
              </Checkbox>
            )}

            {/* Scroll options */}
            {formData.actionType === "scroll" && (
              <Checkbox
                checked={formData.smoothScroll}
                onChange={(e) =>
                  setFormData({ ...formData, smoothScroll: e.target.checked })
                }
              >
                <Text className="text-xs">Smooth scroll</Text>
              </Checkbox>
            )}

            {/* Delay option (for all action types) */}
            <div>
              <Text className="text-xs text-gray-500 block mb-1">
                Delay (milliseconds)
              </Text>
              <InputNumber
                size="small"
                className="w-full"
                min={0}
                max={10000}
                step={100}
                value={formData.delay}
                onChange={(val) =>
                  setFormData({ ...formData, delay: val || 0 })
                }
                placeholder="0"
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Button size="small" onClick={resetForm}>
                Cancel
              </Button>
              <Button
                size="small"
                type="primary"
                onClick={handleSaveAction}
                disabled={
                  !formData.target?.trim() &&
                  formData.actionType !== "closeModal"
                }
              >
                {editingId ? "Update" : "Add"}
              </Button>
            </div>
          </Space>
        </Card>
      )}
    </div>
  );
};
