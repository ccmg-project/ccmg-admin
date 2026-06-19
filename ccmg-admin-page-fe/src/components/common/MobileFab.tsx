import type { ReactNode } from 'react';
import { FloatButton } from 'antd';
import './MobileFab.css';

type MobileFabProps = {
  onClick: () => void;
  icon: ReactNode;
  title?: string;
};

const MobileFab = ({ onClick, icon, title = 'Menu' }: MobileFabProps) => (
  // FloatButton chuẩn hóa vị trí, trạng thái focus và accessibility cho nút nổi mobile.
  <FloatButton
    className="mobile-fab-btn"
    icon={icon}
    tooltip={title}
    onClick={onClick}
    aria-label={title}
  />
);

export default MobileFab;
