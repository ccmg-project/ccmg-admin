import type { ReactNode } from "react";
import { Button, Tooltip } from "antd";

interface ToolbarIconButtonProps {
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  active?: boolean;
  onClick?: () => void;
}

export const ToolbarIconButton = ({
  label,
  icon,
  disabled = false,
  danger = false,
  active = false,
  onClick,
}: ToolbarIconButtonProps) => (
  <Tooltip title={label} placement="bottom">
    <Button
      aria-label={label}
      title={label}
      type={active ? "primary" : "text"}
      size="small"
      danger={danger}
      disabled={disabled}
      className="editor-toolbar-button"
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
    >
      {icon}
    </Button>
  </Tooltip>
);
