import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import useDebounce from '../../../../hooks/useDebounce';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import { checkDuplicateDictionary } from '../../../../services/dictionaryApi';
import './DictionaryModal.css';

const DictionaryModal = ({ show, isEditing, isViewing, dictionaryItem, onClose, onSubmit }) => {
  const [formData, setFormData] = useState({ term: '', definition: '' });
  const [termError, setTermError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const debouncedTerm = useDebounce(formData.term, 400);

  useEffect(() => {
    if (!show) {
      setFormData({ term: '', definition: '' });
      setTermError('');
      setIsChecking(false);
      return;
    }

    if (dictionaryItem) {
      setFormData({
        term: dictionaryItem.term || '',
        definition: dictionaryItem.definition || '',
      });
      return;
    }

    setFormData({ term: '', definition: '' });
  }, [show, dictionaryItem]);

  useEffect(() => {
    if (isViewing || !show) return;

    const normalizedTerm = normalizeQuestionContent(debouncedTerm);
    const initialTerm = normalizeQuestionContent(dictionaryItem?.term || '');

    if (!normalizedTerm) {
      setTermError('');
      return;
    }

    if (isEditing && normalizedTerm === initialTerm) {
      setTermError('');
      return;
    }

    let isActive = true;

    const validateDuplicate = async () => {
      setIsChecking(true);
      try {
        const result = await checkDuplicateDictionary(
          normalizedTerm,
          isEditing ? dictionaryItem?.id : null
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
  }, [debouncedTerm, isEditing, isViewing, show, dictionaryItem]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'term' && termError) {
      setTermError('');
    }
  };

  const handleSubmit = async (event) => {
    if (event?.preventDefault) {
      event.preventDefault();
    }

    if (isViewing) return;

    if (isChecking) {
      toast.warning('Đang kiểm tra trùng thuật ngữ...');
      return;
    }

    const normalizedTerm = normalizeQuestionContent(formData.term);
    const normalizedDefinition = normalizeMultilineContent(formData.definition);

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

    onSubmit({
      term: normalizedTerm,
      definition: normalizedDefinition,
    });
  };

  if (!show) return null;

  return (
    <div className="dictionary-modal" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dictionary-modal-content">
        <div className="dictionary-modal-header">
          <h3>
            {isViewing ? 'Chi tiết mục từ' : isEditing ? 'Cập nhật mục từ' : 'Thêm mục từ mới'}
          </h3>
          <button type="button" className="close-btn-custom" onClick={onClose}>
            &times;
          </button>
        </div>

        {/* Không dùng thẻ form để tránh lỗi nested form khi mở modal từ trang QuestionForm */}
        <div
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.target?.tagName !== 'TEXTAREA') {
              handleSubmit(event);
            }
          }}
        >
          <div className="dictionary-modal-body">
            <div className="form-group-custom">
              <label>
                Thuật ngữ {!isViewing && <span className="text-danger">*</span>}
              </label>
              <input
                type="text"
                name="term"
                className={`form-input-custom ${termError ? 'input-error' : ''}`}
                value={formData.term}
                onChange={handleChange}
                required={!isViewing}
                placeholder={isViewing ? '' : 'Nhập thuật ngữ...'}
                readOnly={isViewing}
                autoFocus={!isViewing}
              />
              {termError && (
                <div className="text-danger mt-1 small" style={{ fontSize: '0.85rem' }}>
                  {termError}
                </div>
              )}
            </div>

            <div className="form-group-custom">
              <label>
                Định nghĩa {!isViewing && <span className="text-danger">*</span>}
              </label>
              <textarea
                name="definition"
                className="form-input-custom dictionary-definition-input"
                rows="5"
                value={formData.definition}
                onChange={handleChange}
                required={!isViewing}
                placeholder={isViewing ? 'Không có định nghĩa' : 'Nhập định nghĩa...'}
                readOnly={isViewing}
              />
            </div>
          </div>

          <div className="dictionary-modal-footer">
            <button type="button" className="btn-cancel" onClick={onClose}>
              {isViewing ? 'Đóng' : 'Hủy bỏ'}
            </button>

            {!isViewing && (
              <button
                type="button"
                className="btn-submit"
                disabled={Boolean(termError) || isChecking}
                onClick={handleSubmit}
              >
                {isEditing ? 'Lưu thay đổi' : 'Tạo mục từ'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DictionaryModal;
