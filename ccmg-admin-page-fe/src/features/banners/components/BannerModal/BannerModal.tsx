import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Alert, Button, Form, Input, Modal, Select, Space, Switch, Upload, type UploadProps } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import useDebounce from '../../../../hooks/useDebounce';
import { checkDuplicateBanner } from '../../../../services/bannerApi';
import type { BannerItem } from '../../types';
import './BannerModal.css';

type BannerModalMode = 'create' | 'edit' | 'view';

type BannerModalProps = {
  banner?: BannerItem | null;
  onClose: () => void;
  onSubmit: (formData: FormData) => void;
  isLoading?: boolean;
  mode?: BannerModalMode;
};

type BannerFormState = {
  title: string;
  description: string;
  imageUrl: string;
  linkUrl: string;
  status: 'active' | 'inactive';
  position: string;
  startDate: string;
  endDate: string;
  imageFile: File | null;
};

const defaultFormState = (): BannerFormState => ({
  title: '',
  description: '',
  imageUrl: '',
  linkUrl: '',
  status: 'active',
  position: 'HOME',
  startDate: '',
  endDate: '',
  imageFile: null,
});

const formatDateTimeLocal = (value?: string | number | Date) => {
  // Input datetime-local yêu cầu chuỗi theo timezone local của trình duyệt.
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const buildFormStateFromBanner = (banner?: BannerItem | null): BannerFormState => {
  if (!banner) return defaultFormState();

  return {
    title: String(banner.title || ''),
    description: String(banner.description || ''),
    imageUrl: String(banner.imageUrl || ''),
    linkUrl: String(banner.linkUrl || ''),
    status: banner.status === 'inactive' ? 'inactive' : 'active',
    position: String(banner.position || 'HOME'),
    startDate: formatDateTimeLocal(banner.startDate),
    endDate: formatDateTimeLocal(banner.endDate),
    imageFile: null,
  };
};

const BannerModal = ({
  banner = null,
  onClose,
  onSubmit,
  isLoading = false,
  mode = 'create',
}: BannerModalProps) => {
  const [formData, setFormData] = useState<BannerFormState>(defaultFormState);
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [dateError, setDateError] = useState('');
  const [titleError, setTitleError] = useState('');
  const dateRowRef = useRef<HTMLDivElement | null>(null);
  const imageUploadRef = useRef<HTMLDivElement | null>(null);
  const debouncedTitle = useDebounce(formData.title, 500);
  const isViewMode = mode === 'view';

  useEffect(() => {
    if (dateError) dateRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [dateError]);

  useEffect(() => {
    if (imageError) imageUploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [imageError]);

  useEffect(() => {
    // Reset dữ liệu mỗi lần mở record khác để tránh giữ state cũ.
    const nextFormState = buildFormStateFromBanner(banner);
    setFormData(nextFormState);
    setPreviewUrl(nextFormState.imageUrl);
    setTitleError('');
    setImageError('');
    setDateError('');
  }, [banner]);

  useEffect(() => {
    const checkTitle = async () => {
      const title = debouncedTitle.trim();
      if (!title) {
        setTitleError('');
        return;
      }

      if (banner && title === banner.title) return;

      try {
        const result = await checkDuplicateBanner(title, banner ? banner.id : null);
        setTitleError(result.exists ? 'Tiêu đề banner đã tồn tại' : '');
      } catch (error) {
        console.error(error);
      }
    };

    if (!isViewMode) checkTitle();
  }, [banner, debouncedTitle, isViewMode]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const updateFormField = <Key extends keyof BannerFormState>(name: Key, value: BannerFormState[Key]) => {
    setFormData((previous) => {
      const next = { ...previous, [name]: value };

      if (name === 'startDate' || name === 'endDate') {
        const start = name === 'startDate' ? String(value || '') : previous.startDate;
        const end = name === 'endDate' ? String(value || '') : previous.endDate;
        setDateError(start && end && new Date(end) <= new Date(start)
          ? 'Ngày kết thúc phải sau ngày bắt đầu'
          : '');
      }

      if (name === 'title' && titleError) setTitleError('');
      return next;
    });
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    updateFormField(name as keyof BannerFormState, value as never);
  };

  const handleUpload: UploadProps['beforeUpload'] = (file) => {
    // Chặn upload tự động của AntD, file chỉ được gửi khi submit FormData.
    setFormData((previous) => ({ ...previous, imageFile: file }));
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl((previousUrl) => {
      if (previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl);
      return objectUrl;
    });
    setImageError('');
    return false;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (titleError) return;

    if (!banner && !formData.imageFile) {
      setImageError('Vui lòng tải lên hình ảnh quảng cáo');
      return;
    }

    if (formData.startDate && formData.endDate && new Date(formData.endDate) <= new Date(formData.startDate)) {
      setDateError('Ngày kết thúc phải sau ngày bắt đầu');
      return;
    }

    const submitData = new FormData();
    submitData.append('title', formData.title);
    submitData.append('description', formData.description);
    submitData.append('linkUrl', formData.linkUrl);
    submitData.append('status', formData.status);
    submitData.append('position', formData.position || 'HOME');
    submitData.append('startDate', formData.startDate);
    submitData.append('endDate', formData.endDate);

    if (formData.imageFile) {
      submitData.append('image', formData.imageFile);
    } else {
      submitData.append('imageUrl', formData.imageUrl);
    }

    onSubmit(submitData);
  };

  const modalTitle = isViewMode
    ? 'Chi tiết banner'
    : banner
      ? 'Chỉnh sửa banner'
      : 'Thêm banner mới';

  return (
    <Modal
      open
      centered
      title={modalTitle}
      onCancel={onClose}
      width={820}
      destroyOnClose
      maskClosable={!isLoading}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={isLoading}>
          {isViewMode ? 'Đóng' : 'Hủy'}
        </Button>,
        !isViewMode && (
          <Button key="submit" type="primary" loading={isLoading} disabled={Boolean(titleError)} htmlType="submit" form="banner-form">
            {banner ? 'Lưu thay đổi' : 'Tạo banner'}
          </Button>
        ),
      ]}
    >
      <Form id="banner-form" layout="vertical" className="banner-modal-form" onSubmitCapture={handleSubmit}>
          <Form.Item label="Tiêu đề" required={!isViewMode} validateStatus={titleError ? 'error' : undefined} help={titleError || undefined}>
            <Input name="title" value={formData.title} onChange={handleInputChange} required={!isViewMode} placeholder="Nhập tiêu đề chiến dịch" disabled={isViewMode} />
          </Form.Item>

          <Form.Item label="Mô tả" required={!isViewMode}>
            <Input.TextArea name="description" value={formData.description} onChange={handleInputChange} rows={3} required={!isViewMode} placeholder="Mô tả ngắn gọn về chiến dịch..." disabled={isViewMode} />
          </Form.Item>

          <Form.Item label="Đường dẫn đích khi bấm vào banner" required={!isViewMode}>
            <Input type="url" name="linkUrl" value={formData.linkUrl} onChange={handleInputChange} required={!isViewMode} placeholder="https://example.com/khuyen-mai" disabled={isViewMode} />
          </Form.Item>

          <div className="banner-modal__date-row" ref={dateRowRef}>
            <Form.Item label="Thời gian bắt đầu" required={!isViewMode}>
              <Input type="datetime-local" name="startDate" value={formData.startDate} onChange={handleInputChange} required={!isViewMode} disabled={isViewMode} status={dateError ? 'error' : undefined} />
            </Form.Item>
            <Form.Item label="Thời gian kết thúc" required={!isViewMode}>
              <Input type="datetime-local" name="endDate" value={formData.endDate} onChange={handleInputChange} required={!isViewMode} disabled={isViewMode} status={dateError ? 'error' : undefined} />
            </Form.Item>
          </div>
          {dateError && <Alert type="error" showIcon message={dateError} className="banner-modal__alert" />}

          <Form.Item label="Trạng thái">
            <Space>
              <Switch checked={formData.status === 'active'} onChange={(checked) => updateFormField('status', checked ? 'active' : 'inactive')} disabled={isViewMode} />
              <span className={`toggle-status-text ${formData.status === 'active' ? 'active' : ''}`}>
                {formData.status === 'active' ? 'Đang hoạt động' : 'Đang ẩn'}
              </span>
            </Space>
          </Form.Item>

          <Form.Item label="Vị trí hiển thị">
            <Select
              value={formData.position || 'HOME'}
              onChange={(value) => updateFormField('position', value)}
              disabled={isViewMode}
              options={[
                { value: 'HOME', label: 'HOME' },
                { value: 'COURSE_HUB', label: 'COURSE_HUB' },
                { value: 'EXAM_HUB', label: 'EXAM_HUB' },
                { value: 'POPUP', label: 'POPUP' },
              ]}
            />
          </Form.Item>

          <div ref={imageUploadRef}>
            <Form.Item label="Hình ảnh quảng cáo" required={!isViewMode}>
              <Upload.Dragger accept="image/*" beforeUpload={handleUpload} showUploadList={false} disabled={isViewMode} className={imageError ? 'banner-upload is-invalid' : 'banner-upload'}>
                {previewUrl ? (
                  <img src={previewUrl} alt="Preview" className="banner-preview" />
                ) : (
                  <div className="upload-content">
                    <UploadOutlined />
                    <span>{isViewMode ? 'Không có hình ảnh' : 'Nhấn để tải ảnh lên'}</span>
                  </div>
                )}
              </Upload.Dragger>
              {imageError && <Alert type="error" showIcon message={imageError} className="banner-modal__alert" />}
            </Form.Item>
          </div>
        </Form>
    </Modal>
  );
};

export default BannerModal;
