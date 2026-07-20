import {
  Button,
  Dropdown,
  Tooltip,
} from "antd";
import { MoreHorizontal } from "lucide-react";

import type { ToolbarAction } from "../../types/toolbar";

export const ToolbarDivider = () => (
  <span className="editor-toolbar-divider" aria-hidden="true" />
);

export const ToolbarOverflowMenu = ({
  actions,
}: {
  actions: ToolbarAction[];
}) => {
  const menuItems = actions
    .filter((action) => action.visible !== false)
    .map((action) => ({
      key: action.key,
      label: action.label,
      icon: action.icon,
      danger: action.danger,
      disabled: action.enabled === false,
      onClick: action.onExecute,
    }));

  if (menuItems.length === 0) return null;

  return (
    <Dropdown menu={{ items: menuItems }} trigger={["click"]} placement="bottomRight">
      <Tooltip title="More actions" placement="bottom">
        <Button
          aria-label="More actions"
          title="More actions"
          type="text"
          size="small"
          className="editor-toolbar-button"
        >
          <MoreHorizontal size={15} />
        </Button>
      </Tooltip>
    </Dropdown>
  );
};
