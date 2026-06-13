import React from 'react';
import { Button, Form, Input, Modal, Space, Typography } from 'antd';
import { toast } from 'react-toastify';
import useDebounce from '../../../../hooks/useDebounce';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import { checkDuplicateDictionary } from '../../../../services/dictionaryApi';
import type { DictionaryItem, DictionaryPayload } from '../../types';

type DictionaryModalProps = {
  show: boolean;
  isEditing: boolean;
  isViewing: boolean;
  dictionaryItem: Partial<DictionaryItem> | null;
  onClose: () => void;
  onSubmit: (payload: DictionaryPayload) => Promise<void> | void;
};

type DictionaryFormState = {
  term: string;
  definition: string;
};

const getModalTitle = ({
  isViewing,
  isEditing,
}: {
  isViewing: boolean;
  isEditing: boolean;
}) => {
  if (isViewing) return 'Chi tiết mục từ';
  if (isEditing) return 'Cập nhật mục từ';
  return 'Thêm mục từ mới';
};

const DictionaryModal = ({
  show,
  isEditing,
  isViewing,
  dictionaryItem,
  onClose,
  onSubmit,
}: DictionaryModalProps) => {
  const [form] = Form.useForm<DictionaryFormState>();
  const [formData, setFormData] = React.useState<DictionaryFormState>({ term: '', definition: '' });
  const [termError, setTermError] = React.useState('');
  const [isChecking, setIsChecking] = React.useState(false);
  const debouncedTerm = useDebounce(formData.term, 400);

  React.useEffect(() => {
    if (!show) {
      form.resetFields();
      setFormData({ term: '', definition: '' });
      setTermError('');
      setIsChecking(false);
      return;
    }

    // Form lấy dữ liệu từ item hiện tại để view/edit không phụ thuộc state còn sót của lần mở trước.
    const nextFormData = {
      term: dictionaryItem?.term || '',
      definition: dictionaryItem?.definition || '',
    };
    setFormData(nextFormData);
    form.setFieldsValue(nextFormData);
  }, [dictionaryItem, form, show]);

  React.useEffect(() => {
    if (isViewing || !show) return undefined;

    const normalizedTerm = normalizeQuestionContent(debouncedTerm);
    const initialTerm = normalizeQuestionContent(dictionaryItem?.term || '');

    if (!normalizedTerm || (isEditing && normalizedTerm === initialTerm)) {
      setTermError('');
      return undefined;
    }

    let isActive = true;

    const validateDuplicate = async () => {
      setIsChecking(true);
      try {
        const result = await checkDuplicateDictionary(
          normalizedTerm,
          isEditing ? dictionaryItem?.id || null : null
        );
        if (isActive) {
          setTermError(result.exists ? 'Thuật ngữ đã tồn tại trong từ điển.' : '');
        }
      } catch (error) {
        // Lỗi kiểm tra trùng không chặn nhập liệu; submit vẫn validate lại dữ liệu bắt buộc.
        console.error(error);
      } finally {
        if (isActive) setIsChecking(false);
      }
    };

    validateDuplicate();

    return () => {
      isActive = false;
    };
  }, [debouncedTerm, dictionaryItem, isEditing, isViewing, show]);

  const handleValuesChange = (_: Partial<DictionaryFormState>, values: DictionaryFormState) => {
    setFormData(values);

    // Khi người dùng sửa thuật ngữ, thông báo lỗi cũ được xóa để tránh trạng thái stale.
    if (termError) {
      setTermError('');
    }
  };

  const handleSubmit = async () => {
    if (isViewing) return;

    if (isChecking) {
      toast.warning('Đang kiểm tra trùng thuật ngữ...');
      return;
    }

    const values = form.getFieldsValue();
    const normalizedTerm = normalizeQuestionContent(values.term);
    const normalizedDefinition = normalizeMultilineContent(values.definition);

    if (!normalizedTerm) {
      toast.warning('Vui lòng nhập thuật ngữ.');
      return;
    }

    if (!normalizedDefinition) {
      toast.warning('Vui lòng nhập định nghĩa.');
      return;
    }

    if (termError) {
      toast.warning('Vui lòng xử lý lỗi trước khi lưu.');
      return;
    }

    await onSubmit({
      term: normalizedTerm,
      definition: normalizedDefinition,
    });
  };

  return (
    <Modal
      open={show}
      title={getModalTitle({ isViewing, isEditing })}
      onCancel={onClose}
      footer={(
        <Space>
          <Button onClick={onClose}>
            {isViewing ? 'Đóng' : 'Hủy bỏ'}
          </Button>
          {!isViewing && (
            <Button
              type="primary"
              disabled={Boolean(termError) || isChecking}
              loading={isChecking}
              onClick={handleSubmit}
            >
              {isEditing ? 'Lưu thay đổi' : 'Tạo mục từ'}
            </Button>
          )}
        </Space>
      )}
      destroyOnHidden
      width={720}
    >
      <Form
        form={form}
        layout="vertical"
        component={false}
        onValuesChange={handleValuesChange}
      >
        {/* Không dùng thẻ form thật để tránh nested form khi modal được mở từ màn hình soạn câu hỏi. */}
        <Form.Item
          label="Thuật ngữ"
          name="term"
          validateStatus={termError ? 'error' : undefined}
          help={termError || (isChecking ? 'Đang kiểm tra trùng thuật ngữ...' : undefined)}
          required={!isViewing}
        >
          <Input
            readOnly={isViewing}
            autoFocus={!isViewing}
            placeholder={isViewing ? '' : 'Nhập thuật ngữ...'}
          />
        </Form.Item>

        <Form.Item
          label="Định nghĩa"
          name="definition"
          required={!isViewing}
        >
          <Input.TextArea
            rows={5}
            readOnly={isViewing}
            placeholder={isViewing ? 'Không có định nghĩa' : 'Nhập định nghĩa...'}
          />
        </Form.Item>

        {isViewing && (
          <Typography.Text type="secondary">
            Dữ liệu đang ở chế độ xem, các trường không thể chỉnh sửa.
          </Typography.Text>
        )}
      </Form>
    </Modal>
  );
};

export default DictionaryModal;
