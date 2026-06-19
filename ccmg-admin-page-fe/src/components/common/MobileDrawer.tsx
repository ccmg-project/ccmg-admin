import type { ReactNode } from 'react';
import { Drawer } from 'antd';
import './MobileDrawer.css';

type MobileDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
};

const MobileDrawer = ({ isOpen, onClose, title, children, className = '' }: MobileDrawerProps) => (
  // Drawer của AntD xử lý overlay, khóa scroll body và đóng bằng ESC/overlay thay cho modal tự dựng.
  <Drawer
    open={isOpen}
    onClose={onClose}
    title={title}
    placement="bottom"
    height="85vh"
    rootClassName={`mobile-drawer ${className}`.trim()}
    className="mobile-drawer-panel"
    destroyOnClose
  >
    <div className="drawer-body">{children}</div>
  </Drawer>
);

export default MobileDrawer;
