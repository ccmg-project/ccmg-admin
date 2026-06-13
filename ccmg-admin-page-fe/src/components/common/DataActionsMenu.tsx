import React from 'react';
import { DownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Space, type MenuProps } from 'antd';
import type { DataActionItem } from '../../shared/types/ui';
import './DataActionsMenu.css';

type DataActionsMenuProps = {
  actions?: DataActionItem[];
  triggerLabel?: React.ReactNode;
  triggerIcon?: React.ReactNode;
  className?: string;
  triggerClassName?: string;
  chevronClassName?: string;
  dropdownClassName?: string;
  itemClassName?: string;
  disabled?: boolean;
};

const DataActionsMenu = ({
  actions = [],
  triggerLabel = 'Công cụ dữ liệu',
  triggerIcon = null,
  className = '',
  triggerClassName = '',
  chevronClassName = '',
  dropdownClassName = '',
  itemClassName = '',
  disabled = false,
}: DataActionsMenuProps) => {
  const visibleActions = React.useMemo(
    () => (Array.isArray(actions) ? actions.filter((action) => action?.visible !== false) : []),
    [actions]
  );

  const isTriggerDisabled = Boolean(disabled) || visibleActions.length === 0;

  const menuItems = React.useMemo<MenuProps['items']>(() => (
    visibleActions.map((action) => ({
      key: action.key,
      disabled: Boolean(action.disabled),
      label: (
        <Space className={itemClassName} size={10}>
          {action.icon}
          {action.label}
        </Space>
      ),
    }))
  ), [itemClassName, visibleActions]);

  const handleMenuClick: MenuProps['onClick'] = async ({ key }) => {
    const selectedAction = visibleActions.find((action) => action.key === key);
    if (!selectedAction || selectedAction.disabled) return;

    // Callback được gọi sau khi AntD tự đóng menu để tránh trạng thái dropdown treo.
    await selectedAction.onClick();
  };

  return (
    <Dropdown
      trigger={['click']}
      disabled={isTriggerDisabled}
      overlayClassName={dropdownClassName}
      menu={{
        items: menuItems,
        onClick: handleMenuClick,
      }}
    >
      <span className={className}>
        <Button className={triggerClassName} disabled={isTriggerDisabled}>
          <Space size={8}>
            {triggerIcon}
            {triggerLabel}
            <DownOutlined className={chevronClassName} />
          </Space>
        </Button>
      </span>
    </Dropdown>
  );
};

export default DataActionsMenu;
