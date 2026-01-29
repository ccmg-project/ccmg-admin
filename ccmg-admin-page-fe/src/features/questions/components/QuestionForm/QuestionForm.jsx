// Form tạo/chỉnh sửa câu hỏi - hỗ trợ cả trắc nghiệm và tự luận
import React, { useState } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import 'bootstrap/dist/css/bootstrap.min.css';
import { FiSave, FiCheck, FiBook, FiZap, FiAlertCircle } from 'react-icons/fi';
import './QuestionForm.css';

import AutoResizeTextarea from '../../../../components/common/AutoResizeTextarea';
import QuestionPreviewModal from '../QuestionList/QuestionPreviewModal';
import TagInput from '../../../../components/common/TagInput';
import EditModeBadge from '../../../../components/common/EditModeBadge';
import { checkDuplicate } from '../../../../services/questionApi';
import DraggableOption from './DraggableOption';

const QuestionForm = ({
  draft,
  onSave,
  isEditing,
  onCancel,
  isSaving
}) => {
  // Giá trị mặc định cho form
  const defaultValues = {
    type: 'multiple-choice',
    content: '',
    options: [
      { text: '', isCorrect: false },
      { text: '', isCorrect: false },
      { text: '', isCorrect: false },
      { text: '', isCorrect: false }
    ],
    hint: '',
    explanation: '',
    youtubeUrl: '',
    group: '',
    category: '',
    keywords: [],
    isVerified: false,
  };

  // Merge draft với default values
  const initialValues = draft ? {
    ...defaultValues,
    ...draft,
    options: (draft.options && draft.options.length > 0)
      ? [...draft.options, ...Array(4).fill({ text: '', isCorrect: false })].slice(0, 4)
      : defaultValues.options,
    youtubeUrl: draft.youtubeUrl || draft.explanationUrl || '',
    keywords: Array.isArray(draft.keywords) ? draft.keywords : [],
    isVerified: draft.isVerified || false
  } : defaultValues;

  const { control, handleSubmit, watch, setValue, setError, clearErrors, reset, formState: { errors } } = useForm({
    defaultValues: initialValues,
    mode: 'onSubmit',
    reValidateMode: 'onChange'
  });

  // Reset form khi draft thay đổi
  React.useEffect(() => {
    if (draft) {
      reset(initialValues);
    }
  }, [draft, reset]);

  // Field array cho đáp án
  const { fields, move } = useFieldArray({
    control,
    name: 'options'
  });

  // Di chuyển đáp án khi kéo thả
  const moveOption = (dragIndex, hoverIndex) => {
    move(dragIndex, hoverIndex);
  };

  const [showPreview, setShowPreview] = useState(false);
  const questionType = watch('type');
  const watchedOptions = watch('options');

  // Đánh dấu đáp án đúng
  const handleMarkCorrect = (index) => {
    const updatedOptions = watchedOptions.map((opt, i) => ({
      ...opt,
      isCorrect: i === index
    }));
    setValue('options', updatedOptions, { shouldValidate: true });
    if (errors.root?.correctOption) {
      clearErrors('root.correctOption');
    }
  };

  // Scroll đến lỗi đầu tiên
  const scrollToFirstError = (errors) => {
    const errorIds = Object.keys(errors);
    if (errorIds.length > 0) {
      const errorField = document.querySelector('.is-invalid, .error-scroll-target, .group-error-target');
      if (errorField) {
        errorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorField.focus({ preventScroll: true });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const onInvalid = (errors) => {
    scrollToFirstError(errors);
  };

  // Kiểm tra trùng lặp khi blur khỏi nội dung
  const handleContentBlur = async (field, value) => {
    field.onBlur();

    if (!value || value.trim().length < 10) return;

    try {
      const excludeId = draft?.id;
      const result = await checkDuplicate(value, questionType, watch('group'), excludeId);
      if (result.exists) {
        setError('content', {
          type: 'manual',
          message: result.message
        });
      } else {
        if (errors.content?.message === 'Câu hỏi này đã tồn tại trong hệ thống.') {
          clearErrors('content');
        }
      }
    } catch (err) {
      console.error("Duplicate check failed", err);
    }
  };

  // Submit form
  const onSubmit = (data) => {
    // Validate đáp án đúng cho trắc nghiệm
    if (data.type === 'multiple-choice') {
      const hasCorrect = data.options.some(o => o.isCorrect);
      if (!hasCorrect) {
        setError('root.correctOption', {
          type: 'manual',
          message: 'Vui lòng chọn một đáp án đúng.'
        });
        const optionsSection = document.getElementById('options-section');
        if (optionsSection) optionsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    // Validate từ khóa cho tự luận
    if (data.type === 'essay') {
      if (!data.keywords || data.keywords.length === 0) {
        setError('keywords', {
          type: 'manual',
          message: 'Cần ít nhất một từ khóa cho câu hỏi tự luận.'
        });
        const keywordsField = document.querySelector('.tag-list, .tag-input-container');
        if (keywordsField) keywordsField.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    // Validate nội dung
    if (!data.content || data.content.trim().length < 10) {
      setError('content', {
        type: 'manual',
        message: 'Nội dung câu hỏi phải có ít nhất 10 ký tự.'
      });
      const contentField = document.querySelector('textarea[name="content"]');
      if (contentField) contentField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    onSave(data, { setError });
  };

  // Label cho đáp án A, B, C, D
  const getOptionLabel = (index) => String.fromCharCode(65 + index);

  return (
    <form className="question-form-container" onSubmit={handleSubmit(onSubmit, onInvalid)}>
      {/* Header */}
      <div className="question-form-header">
        <div>
          <h2>
            {isEditing ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
            {isEditing && <EditModeBadge />}
          </h2>
          <p className="text-muted">Nhập thông tin câu hỏi, đáp án và giải thích chi tiết.</p>
        </div>
        <div className="d-flex gap-2 align-items-center">
          <button
            type="button"
            className="btn-preview d-flex align-items-center gap-2"
            onClick={() => setShowPreview(true)}
          >
            Xem trước
          </button>
          <button type="button" className="btn-cancel" onClick={onCancel} disabled={isSaving}>
            Hủy
          </button>
          <button type="submit" className="btn-save d-flex align-items-center gap-2" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : <><FiSave /> Lưu câu hỏi</>}
          </button>
        </div>
      </div>

      {/* 1. Cấu hình loại và lĩnh vực */}
      <div className="question-form-card mb-4 bounce-in">
        <div className="card-section-title">Cấu hình chung</div>
        <div className="row g-4">
          <div className="col-md-5">
            <label className="form-label small fw-bold text-uppercase text-secondary">Loại câu hỏi</label>
            <div className="type-toggle-group">
              <button
                type="button"
                className={`type-btn ${questionType === 'multiple-choice' ? 'active' : ''}`}
                onClick={() => setValue('type', 'multiple-choice')}
              >
                Trắc nghiệm
              </button>
              <button
                type="button"
                className={`type-btn ${questionType === 'essay' ? 'active' : ''}`}
                onClick={() => setValue('type', 'essay')}
              >
                Tự luận
              </button>
            </div>
          </div>
          <div className="col-md-7">
            <label className="form-label small fw-bold text-uppercase text-secondary">Lĩnh vực kiến thức <span className="text-danger">*</span></label>
            <Controller
              name="group"
              control={control}
              rules={{ required: 'Vui lòng chọn lĩnh vực kiến thức' }}
              render={({ field }) => (
                <div className={`category-select-group ${errors.group ? 'group-error-target' : ''}`}>
                  <button
                    type="button"
                    className={`category-card ${field.value === 'co-so' ? 'active' : ''} ${errors.group ? 'border-danger' : ''}`}
                    onClick={() => field.onChange('co-so')}
                  >
                    <div className="cat-icon-box bg-blue-100 text-blue-600">
                      <FiBook />
                    </div>
                    <div className="cat-info">
                      <span className="cat-title">Cơ sở</span>
                      <span className="cat-desc">Lý thuyết nền tảng</span>
                    </div>
                    {field.value === 'co-so' && <div className="check-circle"><FiCheck /></div>}
                  </button>

                  <button
                    type="button"
                    className={`category-card ${field.value === 'chuyen-mon' ? 'active' : ''} ${errors.group ? 'border-danger' : ''}`}
                    onClick={() => field.onChange('chuyen-mon')}
                  >
                    <div className="cat-icon-box bg-orange-100 text-orange-600">
                      <FiZap />
                    </div>
                    <div className="cat-info">
                      <span className="cat-title">Chuyên môn</span>
                      <span className="cat-desc">Kỹ năng nâng cao</span>
                    </div>
                    {field.value === 'chuyen-mon' && <div className="check-circle"><FiCheck /></div>}
                  </button>
                </div>
              )}
            />
            {errors.group && (
              <div className="error-text d-flex align-items-center gap-1 mt-2">
                <FiAlertCircle /> {errors.group.message}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Nội dung câu hỏi */}
      <div className="question-form-card mb-4 bounce-in delay-1">
        <div className="card-section-title">Nội dung câu hỏi <span className="text-danger">*</span></div>
        <Controller
          name="content"
          control={control}
          rules={{ required: 'Nội dung câu hỏi là bắt buộc' }}
          render={({ field }) => (
            <div className="input-group-modern">
              <AutoResizeTextarea
                {...field}
                className={`form-control modern-input ${errors.content ? 'is-invalid' : ''}`}
                placeholder="Nhập nội dung câu hỏi..."
                minRows={3}
                onBlur={(e) => handleContentBlur(field, e.target.value)}
              />
            </div>
          )}
        />
        {errors.content && (
          <div className="error-text d-flex align-items-center gap-1 mt-2">
            <FiAlertCircle /> {errors.content.message}
          </div>
        )}
      </div>

      {/* 3. Thông tin chi tiết cho tự luận */}
      {questionType === 'essay' && (
        <div className="question-form-card mb-4 bounce-in delay-2">
          <div className="card-section-title">Thông tin chi tiết</div>
          <div className="row g-4">
            <div className="col-md-6">
              <label className="form-label small fw-bold text-uppercase text-secondary">Chủ đề <span className="text-danger">*</span></label>
              <Controller
                name="category"
                control={control}
                rules={{ required: 'Vui lòng nhập chủ đề câu hỏi' }}
                render={({ field }) => (
                  <input
                    {...field}
                    type="text"
                    className={`form-control modern-input ${errors.category ? 'is-invalid' : ''}`}
                    placeholder='Ví dụ: "Sàn giao dịch BĐS"'
                  />
                )}
              />
              {errors.category && <div className="text-danger small mt-1">{errors.category.message}</div>}
            </div>

            <div className="col-md-6">
              <label className="form-label small fw-bold text-uppercase text-secondary">Từ khóa (Keywords)</label>
              <Controller
                name="keywords"
                control={control}
                render={({ field }) => (
                  <TagInput
                    value={field.value}
                    onChange={field.onChange}
                    placeholder='Nhập từ khóa và nhấn Enter...'
                    isInvalid={!!errors.keywords}
                    className={errors.keywords ? 'is-invalid' : ''}
                  />
                )}
              />
              <div className="form-text small mt-1">Nhập từ khóa và nhấn Enter hoặc dấu phẩy để thêm.</div>
              {errors.keywords && (
                <div className="text-danger small mt-1">
                  <FiAlertCircle className="me-1" />
                  {errors.keywords.message}
                </div>
              )}
            </div>

            {/* Toggle kiểm duyệt */}
            <div className="col-12">
              <div className="form-check form-switch d-flex align-items-center gap-2 ps-0">
                <label className="form-check-label small fw-bold text-uppercase text-secondary mb-0 me-3" htmlFor="verifySwitch">
                  Trạng thái kiểm duyệt
                </label>
                <Controller
                  name="isVerified"
                  control={control}
                  render={({ field }) => (
                    <input
                      className="form-check-input ms-0"
                      type="checkbox"
                      role="switch"
                      id="verifySwitch"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      style={{ width: '3em', height: '1.5em', cursor: 'pointer' }}
                    />
                  )}
                />
                <span className={`ms-2 fw-bold ${watch('isVerified') ? 'text-success' : 'text-muted'}`}>
                  {watch('isVerified') ? 'Đã kiểm duyệt' : 'Chưa kiểm duyệt'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Đáp án và giải thích cho trắc nghiệm */}
      {questionType === 'multiple-choice' && (
        <>
          <div className="question-form-card mb-4 bounce-in delay-2" id="options-section">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <div className="card-section-title mb-0">Các đáp án lựa chọn</div>
              {errors.root?.correctOption && (
                <div className="error-text d-flex align-items-center gap-1 text-danger error-scroll-target">
                  <FiAlertCircle /> {errors.root.correctOption.message}
                </div>
              )}
            </div>

            {/* Danh sách đáp án có thể kéo thả */}
            <div className="question-options-stack">
              {fields.map((field, index) => (
                <DraggableOption
                  key={field.id}
                  field={field}
                  index={index}
                  moveOption={moveOption}
                  control={control}
                  errors={errors}
                  watchedOptions={watchedOptions}
                  handleMarkCorrect={handleMarkCorrect}
                  getOptionLabel={getOptionLabel}
                />
              ))}
            </div>
          </div>

          {/* Giải thích */}
          <div className="question-form-card bounce-in delay-3">
            <div className="card-section-title">Giải thích & Tham khảo</div>

            <div className="form-group mb-4">
              <label className="form-label small fw-bold text-secondary">GIẢI THÍCH CHI TIẾT</label>
              <Controller
                name="explanation"
                control={control}
                render={({ field }) => (
                  <AutoResizeTextarea
                    {...field}
                    className="form-control modern-input bg-light-blue"
                    placeholder="Giải thích vì sao đáp án này đúng..."
                    minRows={3}
                  />
                )}
              />
            </div>

            <div className="form-group">
              <label className="form-label small fw-bold text-secondary">YOUTUBE URL (VIDEO)</label>
              <Controller
                name="youtubeUrl"
                control={control}
                render={({ field }) => (
                  <input {...field} type="text" className="form-control modern-input" placeholder="https://youtube.com/..." />
                )}
              />
            </div>
          </div>
        </>
      )}

      {/* Modal xem trước */}
      {showPreview && (
        <QuestionPreviewModal
          question={{ ...draft, ...watch() }}
          onClose={() => setShowPreview(false)}
        />
      )}
    </form>
  );
};

export default QuestionForm;
