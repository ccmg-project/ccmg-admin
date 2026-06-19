import React from 'react';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button, Modal, Space, Typography } from 'antd';

type ConfirmationModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: React.ReactNode;
  message?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  cancelLabel?: React.ReactNode;
  isDanger?: boolean;
  isLoading?: boolean;
  showCancel?: boolean;
};

const ConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Xác nhận hành động',
  message = 'Bạn có chắc chắn muốn thực hiện hành động này?',
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  isDanger = false,
  isLoading = false,
  showCancel = true,
}: ConfirmationModalProps) => (
  <Modal
    open={isOpen}
    title={null}
    footer={null}
    centered
    closable={!isLoading}
    maskClosable={!isLoading}
    onCancel={onClose}
    destroyOnHidden
  >
    <Space direction="vertical" size={16} style={{ width: '100%', textAlign: 'center' }}>
      {/* Icon cảnh báo chỉ hiển thị cho thao tác nguy hiểm như xóa hoặc hủy dữ liệu. */}
      {isDanger && (
        <Typography.Text type="danger" style={{ fontSize: 42, lineHeight: 1 }}>
          <ExclamationCircleOutlined />
        </Typography.Text>
      )}

      {/* Nội dung xác nhận dùng Typography để đồng bộ spacing và màu chữ theo Ant Design theme. */}
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
          {message}
        </Typography.Paragraph>
      </Space>

      {/* Footer tự quản lý để giữ API cũ của component và hỗ trợ trạng thái loading rõ ràng. */}
      <Space wrap style={{ justifyContent: 'center', width: '100%' }}>
        {showCancel && (
          <Button onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </Button>
        )}
        <Button
          type="primary"
          danger={isDanger}
          loading={isLoading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </Space>
    </Space>
  </Modal>
);

export default ConfirmationModal;
