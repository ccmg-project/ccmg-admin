import React from 'react';
import { Button, Form, Input, Modal, Space, Typography, Tabs } from 'antd';
import { toast } from 'react-toastify';
import useDebounce from '../../../../hooks/useDebounce';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import { checkDuplicateDictionary } from 'features/dictionaries/api/dictionaryApi';
import type { DictionaryItem, DictionaryPayload, DictionaryTranslation } from '../../types';

type DictionaryModalProps = {
  show: boolean;
  isEditing: boolean;
  isViewing: boolean;
  dictionaryItem: Partial<DictionaryItem> | null;
  onClose: () => void;
  onSubmit: (payload: DictionaryPayload) => Promise<void> | void;
};

type DictionaryFormState = {
  translations: Record<string, DictionaryTranslation>;
};

const LANGUAGES = [
  { key: 'vi', label: 'Tiếng Việt' },
  { key: 'en', label: 'Tiếng Anh' },
];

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
  const [formData, setFormData] = React.useState<DictionaryFormState>({ translations: {} });
  const [termError, setTermError] = React.useState('');
  const [isChecking, setIsChecking] = React.useState(false);
  
  // Lấy ra thuật ngữ tiếng Việt để kiểm tra trùng (hoặc tiếng Anh nếu tiếng Việt trống)
  const viTerm = formData.translations?.vi?.term || '';
  const enTerm = formData.translations?.en?.term || '';
  
  const debouncedViTerm = useDebounce(viTerm, 400);
  const debouncedEnTerm = useDebounce(enTerm, 400);

  React.useEffect(() => {
    if (!show) {
      form.resetFields();
      setFormData({ translations: {} });
      setTermError('');
      setIsChecking(false);
      return;
    }

    // Nạp dữ liệu ban đầu cho Form dựa trên item truyền vào
    const nextFormData: DictionaryFormState = {
      translations: {
        vi: {
          term: dictionaryItem?.translations?.vi?.term || '',
          definition: dictionaryItem?.translations?.vi?.definition || '',
        },
        en: {
          term: dictionaryItem?.translations?.en?.term || '',
          definition: dictionaryItem?.translations?.en?.definition || '',
        },
      },
    };
    
    setFormData(nextFormData);
    form.setFieldsValue(nextFormData);
  }, [dictionaryItem, form, show]);

  // Kiểm tra trùng lặp mỗi khi term thay đổi
  React.useEffect(() => {
    if (isViewing || !show) return undefined;

    const normalizedViTerm = normalizeQuestionContent(debouncedViTerm);
    const normalizedEnTerm = normalizeQuestionContent(debouncedEnTerm);
    const initialViTerm = normalizeQuestionContent(dictionaryItem?.translations?.vi?.term || '');
    const initialEnTerm = normalizeQuestionContent(dictionaryItem?.translations?.en?.term || '');

    // Nếu không có cả 2 term, hoặc term đang sửa chưa thay đổi so với ban đầu
    const isViChanged = normalizedViTerm && (!isEditing || normalizedViTerm !== initialViTerm);
    const isEnChanged = normalizedEnTerm && (!isEditing || normalizedEnTerm !== initialEnTerm);

    if (!isViChanged && !isEnChanged) {
      setTermError('');
      return undefined;
    }

    let isActive = true;

    const validateDuplicate = async () => {
      setIsChecking(true);
      try {
        // Kiểm tra ưu tiên Tiếng Việt trước, nếu không thì kiểm tra Tiếng Anh
        const termToCheck = isViChanged ? normalizedViTerm : normalizedEnTerm;
        const result = await checkDuplicateDictionary(
          termToCheck,
          isEditing ? dictionaryItem?.id || null : null
        );
        if (isActive) {
          setTermError(result.exists ? 'Thuật ngữ đã tồn tại trong từ điển.' : '');
        }
      } catch (error) {
        console.error(error);
      } finally {
        if (isActive) setIsChecking(false);
      }
    };

    validateDuplicate();

    return () => {
      isActive = false;
    };
  }, [debouncedViTerm, debouncedEnTerm, dictionaryItem, isEditing, isViewing, show]);

  const handleValuesChange = (_: Partial<DictionaryFormState>, values: DictionaryFormState) => {
    setFormData(values);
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
    const payloadTranslations: Record<string, DictionaryTranslation> = {};

    let hasValidViTranslation = false;

    // Lặp qua từng ngôn ngữ để chuẩn hóa dữ liệu
    LANGUAGES.forEach(({ key }) => {
      const rawTerm = values.translations?.[key]?.term || '';
      const rawDef = values.translations?.[key]?.definition || '';
      
      const normalizedTerm = normalizeQuestionContent(rawTerm);
      const normalizedDefinition = normalizeMultilineContent(rawDef);
      
      if (normalizedTerm && normalizedDefinition) {
        payloadTranslations[key] = {
          term: normalizedTerm,
          definition: normalizedDefinition,
        };
        if (key === 'vi') hasValidViTranslation = true;
      } else if (normalizedTerm || normalizedDefinition) {
        // Nếu người dùng nhập thiếu term hoặc def ở một ngôn ngữ phụ
        toast.warning(`Vui lòng nhập đầy đủ thuật ngữ và định nghĩa cho ngôn ngữ: ${key.toUpperCase()}`);
        throw new Error('Incomplete translation');
      }
    });

    // Tiếng Việt là ngôn ngữ bắt buộc để đảm bảo hệ thống tương thích
    if (!hasValidViTranslation) {
      toast.warning('Vui lòng nhập tối thiểu thuật ngữ và định nghĩa Tiếng Việt.');
      return;
    }

    if (termError) {
      toast.warning('Vui lòng xử lý lỗi trước khi lưu.');
      return;
    }

    try {
      await onSubmit({ translations: payloadTranslations });
    } catch (error) {
      // Ignore
    }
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
        <Tabs
          defaultActiveKey="vi"
          items={LANGUAGES.map(({ key, label }) => ({
            key,
            label,
            children: (
              <>
                <Form.Item
                  label="Thuật ngữ"
                  name={['translations', key, 'term']}
                  validateStatus={key === 'vi' && termError ? 'error' : undefined}
                  help={key === 'vi' ? (termError || (isChecking ? 'Đang kiểm tra trùng thuật ngữ...' : undefined)) : undefined}
                  required={key === 'vi' && !isViewing}
                >
                  <Input
                    readOnly={isViewing}
                    autoFocus={key === 'vi' && !isViewing}
                    placeholder={isViewing ? '' : `Nhập thuật ngữ (${label})...`}
                  />
                </Form.Item>

                <Form.Item
                  label="Định nghĩa"
                  name={['translations', key, 'definition']}
                  required={key === 'vi' && !isViewing}
                >
                  <Input.TextArea
                    rows={5}
                    readOnly={isViewing}
                    placeholder={isViewing ? 'Không có định nghĩa' : `Nhập định nghĩa (${label})...`}
                  />
                </Form.Item>
              </>
            ),
          }))}
        />

        {isViewing && (
          <Typography.Text type="secondary" style={{ marginTop: 16, display: 'block' }}>
            Dữ liệu đang ở chế độ xem, các trường không thể chỉnh sửa.
          </Typography.Text>
        )}
      </Form>
    </Modal>
  );
};

export default DictionaryModal;
