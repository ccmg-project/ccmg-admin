import { useEffect, useMemo, useState } from 'react';
import { Form, Input, Modal, Select, Space, Switch, Typography } from 'antd';
import { LinkOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';

import {
  ANNOUNCEMENT_TYPE_OPTIONS,
  ANNOUNCEMENT_TYPES,
} from '../../constants';
import type {
  Announcement,
  AnnouncementFormValues,
  AnnouncementPayload,
} from '../../types';
import { checkDuplicateAnnouncement } from 'features/announcements/api/announcementApi';
import useDebounce from '../../../../hooks/useDebounce';
import './AnnouncementModal.css';

type AnnouncementModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: AnnouncementPayload) => Promise<void> | void;
  initialData?: Announcement | null;
  isViewMode?: boolean;
};

const EMPTY_FORM_VALUES: AnnouncementFormValues = {
  title: '',
  targetUrl: '',
  status: 'active',
  startDate: '',
  endDate: '',
  type: '',
  isForever: false,
};

const normalizeTitleForCompare = (value = '') =>
  value.toString().trim().replace(/\s+/g, ' ').toLowerCase();

// Chuyển ngày từ API sang định dạng input datetime-local theo timezone trình duyệt.
const formatDateTimeLocal = (date?: string | null) => {
  if (!date) return '';

  const parsedDate = new Date(date);
  const year = parsedDate.getFullYear();
  const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
  const day = String(parsedDate.getDate()).padStart(2, '0');
  const hours = String(parsedDate.getHours()).padStart(2, '0');
  const minutes = String(parsedDate.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

// Gom dữ liệu edit/create về cùng shape để AntD Form có thể reset ổn định mỗi lần mở modal.
const toFormValues = (initialData?: Announcement | null): AnnouncementFormValues => {
  if (!initialData) return EMPTY_FORM_VALUES;

  return {
    title: initialData.title || '',
    targetUrl: initialData.targetUrl || '',
    status: initialData.status || 'active',
    startDate: formatDateTimeLocal(initialData.startDate),
    endDate: formatDateTimeLocal(initialData.endDate),
    type: initialData.type || ANNOUNCEMENT_TYPES.NEWS,
    isForever: !initialData.endDate,
  };
};

const AnnouncementModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isViewMode = false,
}: AnnouncementModalProps) => {
  const [form] = Form.useForm<AnnouncementFormValues>();
  const [titleError, setTitleError] = useState('');
  const title = Form.useWatch('title', form) || '';
  const isForever = Form.useWatch('isForever', form);
  const debouncedTitle = useDebounce(title, 500);

  const modalTitle = useMemo(() => {
    if (isViewMode) return 'Chi tiết thông báo';
    return initialData ? 'Chỉnh sửa thông báo' : 'Thêm thông báo mới';
  }, [initialData, isViewMode]);

  useEffect(() => {
    if (!isOpen) return;

    form.setFieldsValue(toFormValues(initialData));
    setTitleError('');
  }, [form, initialData, isOpen]);

  useEffect(() => {
    let isCancelled = false;
    const normalizedTitle = normalizeTitleForCompare(debouncedTitle);
    const normalizedInitialTitle = normalizeTitleForCompare(initialData?.title || '');
    const currentAnnouncementId = initialData?.id || initialData?._id || null;

    if (!isOpen || !normalizedTitle || isViewMode) {
      setTitleError('');
      return () => {
        isCancelled = true;
      };
    }

    // Tiêu đề không đổi so với dữ liệu gốc thì không cần gọi API kiểm tra trùng.
    if (initialData && normalizedTitle === normalizedInitialTitle) {
      setTitleError('');
      return () => {
        isCancelled = true;
      };
    }

    const checkTitle = async () => {
      try {
        const result = await checkDuplicateAnnouncement(
          debouncedTitle.trim(),
          currentAnnouncementId,
        );

        if (!isCancelled) {
          setTitleError(result.exists ? 'Tiêu đề thông báo đã tồn tại' : '');
        }
      } catch (error) {
        if (!isCancelled) {
          setTitleError('');
          console.error(error);
        }
      }
    };

    checkTitle();

    return () => {
      isCancelled = true;
    };
  }, [
    debouncedTitle,
    initialData,
    initialData?.id,
    initialData?._id,
    initialData?.title,
    isOpen,
    isViewMode,
  ]);

  const handleSubmit = async () => {
    if (titleError) return;

    try {
      const values = await form.validateFields();

      // Backend dùng null để biểu thị thông báo không có ngày kết thúc.
      await onSubmit({
        title: values.title.trim(),
        targetUrl: values.targetUrl.trim(),
        type: values.type || ANNOUNCEMENT_TYPES.NEWS,
        status: values.status,
        startDate: values.startDate,
        endDate: values.isForever ? null : values.endDate || null,
        order: initialData?.order ?? 1,
      });
    } catch (error) {
      toast.warning('Vui lòng kiểm tra lại thông tin thông báo.');
    }
  };

  return (
    <Modal
      centered
      destroyOnClose
      open={isOpen}
      title={modalTitle}
      okText={initialData ? 'Cập nhật' : 'Tạo thông báo'}
      cancelText="Hủy bỏ"
      onCancel={onClose}
      onOk={handleSubmit}
      okButtonProps={{ disabled: isViewMode || Boolean(titleError) }}
      cancelButtonProps={{ hidden: isViewMode }}
      footer={isViewMode ? null : undefined}
      width={720}
      className="announcement-modal"
    >
      <Form
        form={form}
        layout="vertical"
        disabled={isViewMode}
        initialValues={EMPTY_FORM_VALUES}
        preserve={false}
        className="announcement-form"
      >
        <Form.Item
          label="Tiêu đề thông báo"
          name="title"
          validateStatus={titleError ? 'error' : undefined}
          help={titleError || undefined}
          rules={[{ required: true, message: 'Vui lòng nhập tiêu đề thông báo' }]}
        >
          <Input placeholder="Nhập tiêu đề thông báo..." maxLength={180} showCount />
        </Form.Item>

        <Form.Item
          label="Loại thông báo"
          name="type"
          rules={[{ required: true, message: 'Vui lòng chọn loại thông báo' }]}
        >
          <Select options={ANNOUNCEMENT_TYPE_OPTIONS} placeholder="Chọn loại thông báo" />
        </Form.Item>

        <Form.Item
          label="Đường dẫn chi tiết"
          name="targetUrl"
          rules={[
            { required: true, message: 'Vui lòng nhập đường dẫn chi tiết' },
            { type: 'url', message: 'Đường dẫn chi tiết không hợp lệ' },
          ]}
        >
          <Input prefix={<LinkOutlined />} placeholder="https://..." />
        </Form.Item>

        <Space className="announcement-date-row" size={16} align="start">
          <Form.Item
            label="Từ ngày"
            name="startDate"
            rules={[{ required: true, message: 'Vui lòng chọn ngày bắt đầu' }]}
          >
            <Input type="datetime-local" />
          </Form.Item>

          <Form.Item
            label="Đến ngày"
            name="endDate"
            dependencies={['startDate', 'isForever']}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (getFieldValue('isForever')) return Promise.resolve();
                  if (!value) return Promise.reject(new Error('Vui lòng chọn ngày kết thúc'));
                  if (new Date(value) <= new Date(getFieldValue('startDate'))) {
                    return Promise.reject(
                      new Error('Ngày kết thúc phải sau ngày bắt đầu'),
                    );
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <Input type="datetime-local" disabled={Boolean(isForever)} />
          </Form.Item>
        </Space>

        <Form.Item name="isForever" valuePropName="checked">
          <Switch checkedChildren="Vĩnh viễn" unCheckedChildren="Có ngày kết thúc" />
        </Form.Item>

        <Form.Item label="Trạng thái hoạt động" name="status">
          <Select
            options={[
              { label: 'Đang hoạt động', value: 'active' },
              { label: 'Tạm ẩn', value: 'inactive' },
            ]}
          />
        </Form.Item>

        {isViewMode && (
          <Typography.Text type="secondary">
            Chế độ xem chỉ hiển thị dữ liệu, không cho phép chỉnh sửa.
          </Typography.Text>
        )}
      </Form>
    </Modal>
  );
};

export default AnnouncementModal;
