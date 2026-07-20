import {
  forwardRef,
  useMemo,
  useState,
} from "react";
import {
  Button,
  Popover,
  Tooltip,
} from "antd";

import {
  type Alignment,
  getToolbarActions,
} from "../../helper/getToolbarActions";
import type {
  EditorComponentMeta,
  ToolbarAction,
  ToolbarOrientation,
} from "../../types/toolbar";
import { ToolbarIconButton } from "../Toolbar/ToolbarIconButton";
import { ToolbarDivider, ToolbarOverflowMenu } from "../Toolbar/ToolbarParts";

interface QuickToolbarProps {
  actions?: ToolbarAction[];
  orientation?: ToolbarOrientation;
  componentMeta?: EditorComponentMeta | null;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onAlign: (alignment: Alignment) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onOpenSettings?: () => void;
  isMultiSelect: boolean;
  isGroup: boolean;
}

const GROUP_ORDER = [
  "selection",
  "settings",
  "typography",
  "alignment",
  "layer",
  "edit",
  "danger",
];

const MAX_VISIBLE_ACTIONS = 9;

const groupActions = (actions: ToolbarAction[]) => {
  const grouped = new Map<string, ToolbarAction[]>();

  actions
    .filter((action) => action.visible !== false)
    .forEach((action) => {
      const list = grouped.get(action.group) || [];
      list.push(action);
      grouped.set(action.group, list);
    });

  return GROUP_ORDER.flatMap((group) => {
    const groupItems = grouped.get(group);
    return groupItems?.length ? [groupItems] : [];
  });
};

const QuickToolbar = forwardRef<HTMLDivElement, QuickToolbarProps>(
  (
    {
      actions,
      orientation = "horizontal",
      componentMeta,
      onDelete,
      onDuplicate,
      onBringToFront,
      onSendToBack,
      onAlign,
      onGroup,
      onUngroup,
      onOpenSettings,
      isMultiSelect,
      isGroup,
    },
    ref,
  ) => {
    const [activePopoverKey, setActivePopoverKey] = useState<string | null>(null);

    const toolbarActions = useMemo(
      () =>
        actions ||
        getToolbarActions({
          componentMeta: componentMeta || null,
          handlers: {
            onDelete,
            onDuplicate,
            onBringToFront,
            onSendToBack,
            onAlign,
            onGroup,
            onUngroup,
            onOpenSettings,
          },
          isMultiSelect,
          isGroup,
        }),
      [
        actions,
        componentMeta,
        isGroup,
        isMultiSelect,
        onAlign,
        onBringToFront,
        onDelete,
        onDuplicate,
        onGroup,
        onOpenSettings,
        onSendToBack,
        onUngroup,
      ],
    );

    const visibleActions = toolbarActions.filter((action) => action.visible !== false);
    const isVertical = orientation === "vertical";
    const shouldUseOverflow = !isVertical && visibleActions.length > MAX_VISIBLE_ACTIONS;
    const primaryActions = shouldUseOverflow
      ? visibleActions.slice(0, MAX_VISIBLE_ACTIONS - 1)
      : visibleActions;
    const overflowActions = shouldUseOverflow
      ? visibleActions.slice(MAX_VISIBLE_ACTIONS - 1)
      : [];

    const renderAction = (action: ToolbarAction) => {
      if (action.children?.length) {
        return (
          <Popover
            key={action.key}
            content={
              <div className="editor-toolbar-menu">
                {action.children.map((child) => (
                  <Button
                    key={child.key}
                    type="text"
                    size="small"
                    danger={child.danger}
                    disabled={child.enabled === false}
                    icon={child.icon}
                    className="editor-toolbar-menu-item"
                    onClick={() => {
                      child.onExecute?.();
                      setActivePopoverKey(null);
                    }}
                  >
                    {child.label}
                  </Button>
                ))}
              </div>
            }
            trigger="click"
            placement={isVertical ? "rightTop" : "bottom"}
            overlayInnerStyle={{ padding: 4 }}
            open={activePopoverKey === action.key}
            onOpenChange={(open) => setActivePopoverKey(open ? action.key : null)}
          >
            <span>
              <ToolbarIconButton
                label={action.label}
                icon={action.icon}
                disabled={action.enabled === false}
              />
            </span>
          </Popover>
        );
      }

      return (
        <ToolbarIconButton
          key={action.key}
          label={action.label}
          icon={action.icon}
          danger={action.danger}
          disabled={action.enabled === false}
          onClick={action.onExecute}
        />
      );
    };

    return (
      <div
        ref={ref}
        className={`editor-quick-toolbar editor-quick-toolbar--${orientation}`}
        style={{
          top: 0,
          left: 0,
          willChange: "transform",
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {groupActions(primaryActions).map((group, groupIndex) => (
          <div className="editor-toolbar-group" key={group[0].group}>
            {groupIndex > 0 && <ToolbarDivider />}
            {group.map(renderAction)}
          </div>
        ))}

        {overflowActions.length > 0 && (
          <div className="editor-toolbar-group">
            <ToolbarDivider />
            <ToolbarOverflowMenu actions={overflowActions} />
          </div>
        )}

        {visibleActions.length === 0 && (
          <Tooltip title="No available actions">
            <span className="editor-toolbar-empty">...</span>
          </Tooltip>
        )}
      </div>
    );
  },
);

export default QuickToolbar;
