import React, { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { FiChevronDown } from 'react-icons/fi';
import './DataActionsMenu.css';

const DataActionsMenu = ({
  actions,
  triggerLabel,
  triggerIcon,
  className,
  triggerClassName,
  chevronClassName,
  dropdownClassName,
  itemClassName,
  disabled,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  const visibleActions = useMemo(
    () => (Array.isArray(actions) ? actions.filter((action) => action?.visible !== false) : []),
    [actions]
  );

  const isTriggerDisabled = Boolean(disabled) || visibleActions.length === 0;

  useEffect(() => {
    if (!isOpen) return undefined;

    // Đóng menu khi người dùng bấm ra ngoài hoặc nhấn Escape để tránh trạng thái treo.
    const handleCloseByOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleCloseByEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleCloseByOutside);
    document.addEventListener('keydown', handleCloseByEscape);
    return () => {
      document.removeEventListener('mousedown', handleCloseByOutside);
      document.removeEventListener('keydown', handleCloseByEscape);
    };
  }, [isOpen]);

  const handleActionClick = async (action) => {
    setIsOpen(false);
    if (typeof action?.onClick === 'function') {
      await action.onClick();
    }
  };

  return (
    <div className={`data-actions-menu ${className}`.trim()} ref={menuRef}>
      <button
        type="button"
        className={`data-actions-menu__trigger ${triggerClassName}`.trim()}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        disabled={isTriggerDisabled}
      >
        {triggerIcon}
        {triggerLabel}
        <FiChevronDown className={`data-actions-menu__chevron ${isOpen ? 'is-open' : ''} ${chevronClassName}`.trim()} />
      </button>

      {isOpen && (
        <div className={`data-actions-menu__dropdown ${dropdownClassName}`.trim()} role="menu">
          {visibleActions.map((action) => (
            <button
              key={action.key}
              type="button"
              role="menuitem"
              className={`data-actions-menu__item ${itemClassName}`.trim()}
              onClick={() => handleActionClick(action)}
              disabled={Boolean(action?.disabled)}
            >
              {action?.icon}
              {action?.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

DataActionsMenu.propTypes = {
  actions: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    icon: PropTypes.node,
    disabled: PropTypes.bool,
    visible: PropTypes.bool,
    onClick: PropTypes.func,
  })),
  triggerLabel: PropTypes.string,
  triggerIcon: PropTypes.node,
  className: PropTypes.string,
  triggerClassName: PropTypes.string,
  chevronClassName: PropTypes.string,
  dropdownClassName: PropTypes.string,
  itemClassName: PropTypes.string,
  disabled: PropTypes.bool,
};

DataActionsMenu.defaultProps = {
  actions: [],
  triggerLabel: 'Công cụ dữ liệu',
  triggerIcon: null,
  className: '',
  triggerClassName: '',
  chevronClassName: '',
  dropdownClassName: '',
  itemClassName: '',
  disabled: false,
};

export default DataActionsMenu;

