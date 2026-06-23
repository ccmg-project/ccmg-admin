import React from 'react';
import {
  CalendarOutlined,
  MailOutlined,
  PhoneOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Col, Form, Input, Modal, Row, Select, Space, Switch, Typography, Spin } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { fetchRoles, getUserRoles, replaceUserRoles } from '../../../../services/adminAccessApi';
import type { UserFormValues, UserGender, UserItem, UserStatus } from '../../types';

// Mở rộng UserFormValues để chứa roleIds
type ExtendedUserFormValues = UserFormValues & { roleIds: string[] };

type UserModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: Partial<UserFormValues>) => Promise<void> | void;
  initialData?: UserItem | null;
  isViewMode?: boolean;
};

const GENDER_OPTIONS: Array<{ value: UserGender; label: string }> = [
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
  { value: 'other', label: 'Khác' },
];

const USER_PHONE_SANITIZE_PATTERN = /[\s()-]/g;
const USER_PHONE_LOCAL_PATTERN = /^0\d{9}$/;

// Chuẩn hóa số điện thoại để kiểm tra thống nhất cho cả dạng 0xxxxxxxxx và +84xxxxxxxxx.
const normalizeVietnamPhoneNumber = (value: unknown) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';

  const sanitizedValue = rawValue.replace(USER_PHONE_SANITIZE_PATTERN, '');
  if (!sanitizedValue) return '';

  if (sanitizedValue.startsWith('+84')) return `0${sanitizedValue.slice(3)}`;
  if (sanitizedValue.startsWith('84')) return `0${sanitizedValue.slice(2)}`;
  return sanitizedValue;
};

const isValidVietnamPhoneNumber = (value: unknown) => {
  const normalizedValue = normalizeVietnamPhoneNumber(value);
  if (!normalizedValue) return true;
  return USER_PHONE_LOCAL_PATTERN.test(normalizedValue);
};

const normalizeGender = (value?: string): UserGender => {
  const normalizedGender = String(value || '').trim().toLowerCase();
  return ['male', 'female', 'other'].includes(normalizedGender)
    ? normalizedGender as UserGender
    : 'other';
};

const normalizeStatus = (status?: string): UserStatus => (status === 'inactive' ? 'inactive' : 'active');

const formatDateForInput = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().split('T')[0];
};

const buildInitialFormValues = (initialData?: UserItem | null): ExtendedUserFormValues => ({
  name: initialData?.name || '',
  email: initialData?.email || '',
  phoneNumber: initialData?.phoneNumber || '',
  bod: formatDateForInput(initialData?.bod) || null,
  gender: normalizeGender(initialData?.gender),
  status: normalizeStatus(initialData?.status),
  provider: initialData?.provider || 'email',
  roleIds: [], // Sẽ được set sau khi call API
});

const UserModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  isViewMode = false,
}: UserModalProps) => {
  const [form] = Form.useForm<ExtendedUserFormValues>();
  const [isUpdatingRoles, setIsUpdatingRoles] = React.useState(false);

  // Fetch tất cả Role để chọn
  const { data: allRoles, isLoading: isLoadingRoles } = useQuery({
    queryKey: ['roles'],
    queryFn: fetchRoles,
    enabled: isOpen,
  });

  // Fetch Role hiện tại của User
  const { data: userRoles, isLoading: isLoadingUserRoles } = useQuery({
    queryKey: ['userRoles', initialData?.id],
    queryFn: () => getUserRoles(initialData!.id),
    enabled: isOpen && !!initialData?.id,
  });

  React.useEffect(() => {
    if (!isOpen) {
      form.resetFields();
      return;
    }

    const initialValues = buildInitialFormValues(initialData);
    if (userRoles) {
      initialValues.roleIds = userRoles.map(r => r.id);
    }
    
    form.setFieldsValue(initialValues);
  }, [form, initialData, isOpen, userRoles]);

  const handleFinish = async (values: ExtendedUserFormValues) => {
    const phoneNumber = String(values.phoneNumber || '').trim();

    if (phoneNumber && !isValidVietnamPhoneNumber(phoneNumber)) {
      toast.warning('Số điện thoại không hợp lệ. Vui lòng nhập số điện thoại đúng 10 chữ số theo dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.');
      return;
    }

    // Payload cập nhật thông tin cơ bản
    try {
      await onSubmit({
        name: String(values.name || '').trim(),
        email: String(values.email || '').trim(),
        phoneNumber,
        bod: values.bod || null,
        gender: values.gender,
        status: values.status,
      });

      // Cập nhật Role độc lập nếu có id
      if (initialData?.id) {
        setIsUpdatingRoles(true);
        await replaceUserRoles(initialData.id, { roleIds: values.roleIds || [] });
      }
    } finally {
      setIsUpdatingRoles(false);
    }
  };

  const isSaving = isUpdatingRoles;

  return (
    <Modal
      open={isOpen}
      title={isViewMode ? 'Chi tiết người dùng' : 'Chỉnh sửa người dùng'}
      width={760}
      onCancel={onClose}
      destroyOnHidden
      footer={isViewMode ? (
        <Button onClick={onClose}>Đóng</Button>
      ) : (
        <Space>
          <Button onClick={onClose}>Hủy bỏ</Button>
          <Button type="primary" onClick={() => form.submit()} loading={isSaving}>
            Lưu thay đổi
          </Button>
        </Space>
      )}
    >
      <Spin spinning={isLoadingUserRoles && !!initialData}>
      <Form<ExtendedUserFormValues>
        form={form}
        layout="vertical"
        disabled={isViewMode}
        onFinish={handleFinish}
      >
        <Row gutter={16}>
          <Col xs={24}>
            <Form.Item
              name="name"
              label="Họ và tên"
              rules={[{ required: true, message: 'Vui lòng nhập tên người dùng.' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="Nhập họ và tên..." />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              name="email"
              label="Email"
              rules={[{ type: 'email', message: 'Email không hợp lệ.' }]}
            >
              <Input prefix={<MailOutlined />} placeholder="example@email.com" />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              name="phoneNumber"
              label="Số điện thoại"
              rules={[
                {
                  validator: async (_, value) => {
                    if (!value || isValidVietnamPhoneNumber(value)) return;
                    throw new Error('Số điện thoại phải đúng dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.');
                  },
                },
              ]}
            >
              <Input prefix={<PhoneOutlined />} placeholder="0xxxxxxxxx" maxLength={12} />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item name="gender" label="Giới tính">
              <Select<UserGender> options={GENDER_OPTIONS} />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item name="bod" label="Ngày sinh">
              <Input prefix={<CalendarOutlined />} type="date" />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item label="Nhà cung cấp" shouldUpdate>
              {({ getFieldValue }) => (
                <Input disabled readOnly value={String(getFieldValue('provider') || 'email').toUpperCase()} />
              )}
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item name="status" label="Trạng thái tài khoản">
              <Space>
                <Form.Item noStyle shouldUpdate>
                  {({ getFieldValue, setFieldValue }) => {
                    const isActive = getFieldValue('status') !== 'inactive';
                    return (
                      <Switch
                        checked={isActive}
                        disabled={isViewMode}
                        onChange={(checked) => setFieldValue('status', checked ? 'active' : 'inactive')}
                      />
                    );
                  }}
                </Form.Item>
                <Form.Item noStyle shouldUpdate>
                  {({ getFieldValue }) => (
                    <Typography.Text type={getFieldValue('status') === 'inactive' ? 'secondary' : 'success'}>
                      {getFieldValue('status') === 'inactive' ? 'Đã khóa' : 'Đang hoạt động'}
                    </Typography.Text>
                  )}
                </Form.Item>
              </Space>
            </Form.Item>
          </Col>

          <Col xs={24}>
            <Form.Item name="roleIds" label="Vai trò hệ thống (Roles)">
              <Select
                mode="multiple"
                allowClear
                placeholder="Chọn vai trò..."
                loading={isLoadingRoles}
                options={(allRoles || []).map(r => ({ label: r.name.toUpperCase(), value: r.id }))}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
      </Spin>
    </Modal>
  );
};

export default UserModal;
