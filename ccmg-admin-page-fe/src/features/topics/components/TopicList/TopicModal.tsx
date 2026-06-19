import { useEffect, useState } from 'react';
import { Form, Input, Modal, Tag } from 'antd';
import { toast } from 'react-toastify';

import { checkDuplicateTopic } from '../../../../services/topicApi';
import useDebounce from '../../../../hooks/useDebounce';
import { getTopicCategoryLabel } from '../../constants';
import type { Topic, TopicCategory, TopicFormValues } from '../../types';
import './TopicModal.css';

type TopicModalProps = {
  show: boolean;
  isEditing: boolean;
  isViewing: boolean;
  topic?: Topic | null;
  category: TopicCategory;
  courseId: string;
  onClose: () => void;
  onSubmit: (values: TopicFormValues & Partial<Topic>) => Promise<void> | void;
};

const EMPTY_VALUES: TopicFormValues = {
  topicName: '',
  description: '',
};

const normalizeName = (value = '') => value.trim().replace(/\s+/g, ' ').toLowerCase();

const TopicModal = ({
  show,
  isEditing,
  isViewing,
  topic = null,
  category,
  courseId,
  onClose,
  onSubmit,
}: TopicModalProps) => {
  const [form] = Form.useForm<TopicFormValues>();
  const [nameError, setNameError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const topicName = Form.useWatch('topicName', form) || '';
  const debouncedName = useDebounce(topicName, 500);

  useEffect(() => {
    if (!show) return;

    form.setFieldsValue(topic ? {
      topicName: topic.topicName || '',
      description: topic.description || '',
    } : EMPTY_VALUES);
    setNameError('');
    setIsChecking(false);
  }, [form, show, topic]);

  useEffect(() => {
    if (!show || isViewing) return;

    let isActive = true;
    const currentName = normalizeName(debouncedName);
    const originalName = normalizeName(topic?.topicName || '');

    if (!currentName || (isEditing && currentName === originalName)) {
      setNameError('');
      return () => {
        isActive = false;
      };
    }

    const checkName = async () => {
      setIsChecking(true);
      try {
        const result = await checkDuplicateTopic(courseId, debouncedName, isEditing ? topic?.id || null : null);
        if (isActive) {
          setNameError(result.exists ? 'Tên chủ đề đã tồn tại trong danh mục này.' : '');
        }
      } catch (error) {
        if (isActive) {
          setNameError('');
          console.error(error);
        }
      } finally {
        if (isActive) setIsChecking(false);
      }
    };

    checkName();

    return () => {
      isActive = false;
    };
  }, [courseId, debouncedName, isEditing, isViewing, show, topic?.id, topic?.topicName]);

  const handleSubmit = async () => {
    if (isViewing) return;

    if (isChecking) {
      toast.warning('Đang kiểm tra tên chủ đề...');
      return;
    }

    if (nameError) {
      toast.warning('Vui lòng sửa lỗi tên chủ đề.');
      return;
    }

    const values = await form.validateFields();
    await onSubmit({
      ...topic,
      topicName: values.topicName.trim(),
      description: values.description.trim(),
    });
  };

  return (
    <Modal
      centered
      destroyOnClose
      open={show}
      title={
        <span>
          {isViewing ? 'Chi tiết Chủ đề' : isEditing ? 'Cập nhật Chủ đề' : 'Thêm Chủ đề Mới'}
          {!isViewing && <Tag color="blue" className="topic-modal-category">{getTopicCategoryLabel(category)}</Tag>}
        </span>
      }
      okText={isEditing ? 'Lưu thay đổi' : 'Tạo chủ đề'}
      cancelText={isViewing ? 'Đóng' : 'Hủy bỏ'}
      onCancel={onClose}
      onOk={handleSubmit}
      okButtonProps={{ hidden: isViewing, disabled: Boolean(nameError) || isChecking }}
      footer={isViewing ? null : undefined}
      className="topic-modal"
    >
      <Form form={form} layout="vertical" preserve={false} disabled={isViewing}>
        <Form.Item
          label="Tên Chủ đề"
          name="topicName"
          validateStatus={nameError ? 'error' : undefined}
          help={nameError || undefined}
          rules={[{ required: true, message: 'Vui lòng nhập tên chủ đề' }]}
        >
          <Input placeholder="Nhập tên chủ đề..." autoFocus={!isViewing} maxLength={160} showCount />
        </Form.Item>

        <Form.Item
          label="Mô tả ngắn"
          name="description"
          rules={[{ required: true, message: 'Vui lòng nhập mô tả ngắn' }]}
        >
          <Input.TextArea rows={4} placeholder="Nhập mô tả ngắn gọn..." maxLength={500} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default TopicModal;
