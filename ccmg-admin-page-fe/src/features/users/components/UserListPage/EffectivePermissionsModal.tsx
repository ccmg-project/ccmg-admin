import React from 'react';
import { Modal, Tag, Typography, Spin, Collapse, Empty, theme } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { getUserEffectivePermissions } from '../../../../services/adminAccessApi';
import type { PermissionItem } from '../../../../services/adminAccessApi';

type EffectivePermissionsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  userId: string | null;
  userName: string | null;
};

// Nhóm các quyền theo group để hiển thị trực quan hơn
const groupPermissions = (permissions: PermissionItem[]) => {
  return permissions.reduce((acc, curr) => {
    const group = curr.group || 'Khác';
    if (!acc[group]) acc[group] = [];
    acc[group].push(curr);
    return acc;
  }, {} as Record<string, PermissionItem[]>);
};

const getActionColor = (action: string) => {
  switch (action.toLowerCase()) {
    case 'create': return 'green';
    case 'read': return 'blue';
    case 'update': return 'orange';
    case 'delete': return 'red';
    default: return 'default';
  }
};

const EffectivePermissionsModal = ({ isOpen, onClose, userId, userName }: EffectivePermissionsModalProps) => {
  const { token } = theme.useToken();

  const { data: permissions, isLoading } = useQuery({
    queryKey: ['effectivePermissions', userId],
    queryFn: () => getUserEffectivePermissions(userId!),
    enabled: isOpen && !!userId,
  });

  const grouped = React.useMemo(() => groupPermissions(permissions || []), [permissions]);
  const groupKeys = Object.keys(grouped);

  return (
    <Modal
      title={`Quyền hạn của ${userName || 'người dùng'}`}
      open={isOpen}
      onCancel={onClose}
      footer={null}
      width={700}
      centered
      bodyStyle={{ padding: '24px 0', minHeight: 300, maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}
    >
      <div style={{ padding: '0 24px', marginBottom: 16 }}>
        <Typography.Text type="secondary">
          Đây là danh sách quyền tổng hợp dựa trên các Vai trò (Roles) mà người dùng này đang nắm giữ.
        </Typography.Text>
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin size="large" />
        </div>
      ) : groupKeys.length === 0 ? (
        <Empty description="Người dùng này chưa có quyền hạn nào trong hệ thống." />
      ) : (
        <div style={{ padding: '0 24px' }}>
          <Collapse defaultActiveKey={groupKeys} ghost>
            {groupKeys.map((group) => (
              <Collapse.Panel
                key={group}
                header={
                  <Typography.Text strong style={{ textTransform: 'uppercase', fontSize: 13, color: token.colorTextSecondary }}>
                    {group}
                  </Typography.Text>
                }
                style={{ borderBottom: `1px solid ${token.colorBorderSecondary}` }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingLeft: 8 }}>
                  {grouped[group].map((perm) => (
                    <div key={perm.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Tag 
                        color={getActionColor(perm.action)} 
                        bordered={false}
                        style={{ minWidth: 70, textAlign: 'center', fontWeight: 600, margin: 0 }}
                      >
                        {perm.action.toUpperCase()}
                      </Tag>
                      <Typography.Text type="secondary">{perm.description}</Typography.Text>
                    </div>
                  ))}
                </div>
              </Collapse.Panel>
            ))}
          </Collapse>
        </div>
      )}
    </Modal>
  );
};

export default EffectivePermissionsModal;
