import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Alert, Button, Form, Input, Modal, Select, Space, Switch, Upload, type UploadProps } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import useDebounce from '../../../../hooks/useDebounce';
import { checkDuplicateVideoAd } from 'features/videoAds/api/videoAdApi';
import type { VideoAdItem } from '../../types';
import './VideoAdModal.css';

type VideoAdModalMode = 'create' | 'edit' | 'view';

type VideoAdModalProps = {
  videoAd?: VideoAdItem | null;
  onClose: () => void;
  onSubmit: (formData: FormData) => void;
  isLoading?: boolean;
  mode?: VideoAdModalMode;
};

type VideoAdFormState = {
  title: string;
  description: string;
  videoUrl: string;
  linkUrl: string;
  status: 'active' | 'inactive';
  position: string;
  startDate: string;
  endDate: string;
  videoFile: File | null;
};

const defaultFormState = (): VideoAdFormState => ({
  title: '',
  description: '',
  videoUrl: '',
  linkUrl: '',
  status: 'active',
  position: 'HOME',
  startDate: '',
  endDate: '',
  videoFile: null,
});

const formatDateTimeLocal = (value?: string | number | Date) => {
  // Input datetime-local cần format yyyy-MM-ddTHH:mm theo timezone hiện tại của trình duyệt.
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

const buildFormStateFromVideoAd = (videoAd?: VideoAdItem | null): VideoAdFormState => {
  if (!videoAd) return defaultFormState();

  return {
    title: String(videoAd.title || ''),
    description: String(videoAd.description || ''),
    videoUrl: String(videoAd.videoUrl || ''),
    linkUrl: String(videoAd.linkUrl || ''),
    status: videoAd.status === 'inactive' ? 'inactive' : 'active',
    position: String(videoAd.position || 'HOME'),
    startDate: formatDateTimeLocal(videoAd.startDate),
    endDate: formatDateTimeLocal(videoAd.endDate),
    videoFile: null,
  };
};

const VideoAdModal = ({
  videoAd = null,
  onClose,
  onSubmit,
  isLoading = false,
  mode = 'create',
}: VideoAdModalProps) => {
  const [formData, setFormData] = useState<VideoAdFormState>(defaultFormState);
  const [previewUrl, setPreviewUrl] = useState('');
  const [videoError, setVideoError] = useState('');
  const [dateError, setDateError] = useState('');
  const [titleError, setTitleError] = useState('');
  const dateRowRef = useRef<HTMLDivElement | null>(null);
  const videoUploadRef = useRef<HTMLDivElement | null>(null);
  const debouncedTitle = useDebounce(formData.title, 500);
  const isViewMode = mode === 'view';

  useEffect(() => {
    if (dateError) {
      dateRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [dateError]);

  useEffect(() => {
    if (videoError) {
      videoUploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [videoError]);

  useEffect(() => {
    // Reset state theo record đang mở để tránh dữ liệu modal trước rò sang modal sau.
    const nextFormState = buildFormStateFromVideoAd(videoAd);
    setFormData(nextFormState);
    setPreviewUrl(nextFormState.videoUrl);
    setTitleError('');
    setVideoError('');
    setDateError('');
  }, [videoAd]);

  useEffect(() => {
    const checkTitle = async () => {
      const title = debouncedTitle.trim();
      if (!title) {
        setTitleError('');
        return;
      }

      if (videoAd && title === videoAd.title) return;

      try {
        const result = await checkDuplicateVideoAd(title, videoAd ? videoAd.id : null);
        setTitleError(result.exists ? 'Tiêu đề video ads đã tồn tại' : '');
      } catch (error) {
        console.error(error);
      }
    };

    if (!isViewMode) {
      checkTitle();
    }
  }, [debouncedTitle, isViewMode, videoAd]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const updateFormField = <Key extends keyof VideoAdFormState>(name: Key, value: VideoAdFormState[Key]) => {
    setFormData((previous) => {
      const next = { ...previous, [name]: value };

      if (name === 'startDate' || name === 'endDate') {
        const start = name === 'startDate' ? String(value || '') : previous.startDate;
        const end = name === 'endDate' ? String(value || '') : previous.endDate;
        setDateError(start && end && new Date(end) <= new Date(start)
          ? 'Ngày kết thúc phải sau ngày bắt đầu'
          : '');
      }

      if (name === 'title' && titleError) {
        setTitleError('');
      }

      return next;
    });
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    updateFormField(name as keyof VideoAdFormState, value as never);
  };

  const handleUpload: UploadProps['beforeUpload'] = (file) => {
    // Chặn upload tự động của AntD, chỉ lưu file vào FormData khi người dùng submit.
    setFormData((previous) => ({ ...previous, videoFile: file }));
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl((previousUrl) => {
      if (previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl);
      return objectUrl;
    });
    setVideoError('');
    return false;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (titleError) return;

    if (!videoAd && !formData.videoFile && !formData.videoUrl) {
      setVideoError('Vui lòng tải lên video quảng cáo');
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

    if (formData.videoFile) {
      submitData.append('video', formData.videoFile);
    } else {
      submitData.append('videoUrl', formData.videoUrl);
    }

    onSubmit(submitData);
  };

  const modalTitle = isViewMode
    ? 'Chi tiết video ads'
    : videoAd
      ? 'Chỉnh sửa video ads'
      : 'Thêm video ads mới';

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
          <Button key="submit" type="primary" loading={isLoading} disabled={Boolean(titleError)} htmlType="submit" form="video-ad-form">
            {videoAd ? 'Lưu thay đổi' : 'Tạo video ads'}
          </Button>
        ),
      ]}
    >
      <Form id="video-ad-form" layout="vertical" className="video-ad-modal-form" onSubmitCapture={handleSubmit}>
          <Form.Item
            label="Tiêu đề"
            required={!isViewMode}
            validateStatus={titleError ? 'error' : undefined}
            help={titleError || undefined}
          >
            <Input
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              required={!isViewMode}
              placeholder="Nhập tiêu đề video ads"
              disabled={isViewMode}
            />
          </Form.Item>

          <Form.Item label="Mô tả" required={!isViewMode}>
            <Input.TextArea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              rows={3}
              required={!isViewMode}
              placeholder="Mô tả ngắn gọn về video ads..."
              disabled={isViewMode}
            />
          </Form.Item>

          <Form.Item label="Đường dẫn đích khi bấm vào video" required={!isViewMode}>
            <Input
              type="url"
              name="linkUrl"
              value={formData.linkUrl}
              onChange={handleInputChange}
              required={!isViewMode}
              placeholder="https://..."
              disabled={isViewMode}
            />
          </Form.Item>

          <div className="video-ad-modal__date-row" ref={dateRowRef}>
            <Form.Item label="Ngày bắt đầu" required={!isViewMode}>
              <Input
                type="datetime-local"
                name="startDate"
                value={formData.startDate}
                onChange={handleInputChange}
                required={!isViewMode}
                disabled={isViewMode}
                status={dateError ? 'error' : undefined}
              />
            </Form.Item>
            <Form.Item label="Ngày kết thúc" required={!isViewMode}>
              <Input
                type="datetime-local"
                name="endDate"
                value={formData.endDate}
                onChange={handleInputChange}
                required={!isViewMode}
                disabled={isViewMode}
                status={dateError ? 'error' : undefined}
              />
            </Form.Item>
          </div>
          {dateError && <Alert type="error" showIcon message={dateError} className="video-ad-modal__alert" />}

          <Form.Item label="Trạng thái">
            <Space>
              <Switch
                checked={formData.status === 'active'}
                onChange={(checked) => updateFormField('status', checked ? 'active' : 'inactive')}
                disabled={isViewMode}
              />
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

          <div ref={videoUploadRef}>
            <Form.Item label="Video quảng cáo" required={!isViewMode}>
              <Upload.Dragger
                accept="video/*"
                beforeUpload={handleUpload}
                showUploadList={false}
                disabled={isViewMode}
                className={videoError ? 'video-ad-upload is-invalid' : 'video-ad-upload'}
              >
                {previewUrl ? (
                  <video src={previewUrl} controls className="video-ads-preview" />
                ) : (
                  <div className="upload-content">
                    <UploadOutlined />
                    <span>{isViewMode ? 'Không có video' : 'Nhấn để tải video lên'}</span>
                  </div>
                )}
              </Upload.Dragger>
              {videoError && <Alert type="error" showIcon message={videoError} className="video-ad-modal__alert" />}
            </Form.Item>
          </div>
        </Form>
    </Modal>
  );
};

export default VideoAdModal;
