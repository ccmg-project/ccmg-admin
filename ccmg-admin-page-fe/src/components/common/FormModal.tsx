import React from 'react';
import { Button, Modal, Space, type ModalProps } from 'antd';

type FormModalProps = Omit<ModalProps, 'open' | 'onCancel' | 'footer'> & {
  isOpen: boolean;
  onClose: () => void;
  onSubmit?: () => void;
  submitLabel?: React.ReactNode;
  cancelLabel?: React.ReactNode;
  isLoading?: boolean;
  isViewMode?: boolean;
  footer?: React.ReactNode;
};

// Modal form dùng chung cho create/edit/view, gom hành vi đóng và loading theo chuẩn AntD.
const FormModal = ({
  isOpen,
  onClose,
  onSubmit,
  submitLabel = 'Lưu',
  cancelLabel = 'Hủy bỏ',
  isLoading = false,
  isViewMode = false,
  children,
  footer,
  destroyOnHidden = true,
  maskClosable,
  ...modalProps
}: FormModalProps) => {
  const resolvedFooter = footer ?? (
    <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
      <Button onClick={onClose} disabled={isLoading}>
        {isViewMode ? 'Đóng' : cancelLabel}
      </Button>
      {!isViewMode && onSubmit && (
        <Button type="primary" loading={isLoading} onClick={onSubmit}>
          {submitLabel}
        </Button>
      )}
    </Space>
  );

  return (
    <Modal
      {...modalProps}
      open={isOpen}
      footer={resolvedFooter}
      destroyOnHidden={destroyOnHidden}
      maskClosable={maskClosable ?? !isLoading}
      closable={!isLoading}
      onCancel={onClose}
      zIndex={1050}
      centered
    >
      {children}
    </Modal>
  );
};

export default FormModal;
