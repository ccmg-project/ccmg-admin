import React from 'react';
import { Button, Form, Input, Modal, Space } from 'antd';
import type { RoleFormValues, RoleItem } from '../../types';

type RoleFormModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (values: RoleFormValues) => Promise<void>;
  initialData?: RoleItem | null;
  isSaving?: boolean;
};

const RoleFormModal = ({ isOpen, onClose, onSubmit, initialData, isSaving }: RoleFormModalProps) => {
  const [form] = Form.useForm<RoleFormValues>();

  React.useEffect(() => {
    if (isOpen) {
      if (initialData) {
        form.setFieldsValue({
          name: initialData.name,
          description: initialData.description || '',
        });
      } else {
        form.resetFields();
      }
    }
  }, [form, initialData, isOpen]);

  const handleFinish = async (values: RoleFormValues) => {
    await onSubmit({
      name: values.name.trim(),
      description: values.description?.trim(),
    });
  };

  const isSystemRole = initialData?.isSystem;

  return (
    <Modal
      open={isOpen}
      title={initialData ? 'Chỉnh sửa Vai trò' : 'Tạo Vai trò mới'}
      width={500}
      onCancel={onClose}
      footer={null} // Dùng footer custom trong Form
      destroyOnClose
    >
      <Form<RoleFormValues>
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        disabled={isSystemRole}
      >
        <Form.Item
          name="name"
          label="Tên vai trò"
          rules={[{ required: true, message: 'Vui lòng nhập tên vai trò' }]}
        >
          <Input placeholder="Ví dụ: Editor, Moderator..." disabled={isSystemRole || !!initialData} />
        </Form.Item>

        <Form.Item
          name="description"
          label="Mô tả vai trò"
        >
          <Input.TextArea rows={3} placeholder="Mô tả chức năng của vai trò này..." />
        </Form.Item>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
          <Space>
            <Button onClick={onClose}>Hủy bỏ</Button>
            {!isSystemRole && (
              <Button type="primary" htmlType="submit" loading={isSaving}>
                Lưu vai trò
              </Button>
            )}
          </Space>
        </div>
      </Form>
    </Modal>
  );
};

export default RoleFormModal;
