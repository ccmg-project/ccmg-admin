import React, { useRef } from 'react';
import {
  DeleteOutlined,
  HolderOutlined,
  SyncOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import {
  Button,
  Tooltip,
} from 'antd';
import { useDrag, useDrop } from 'react-dnd';
import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import AnnotatedContentEditor from './AnnotatedContentEditor';
import { useQuestionFormContext } from './QuestionFormContext';
import type { QuestionFormValues } from '../../hooks/useQuestionForm';
import type { TextAnnotation } from '../QuestionList/AnnotatedText';
import { getCdnBaseUrl } from 'config/runtimeConfig';

type QuestionOption = {
  id?: string;
  fieldKey?: string;
  text?: string;
  isCorrect?: boolean;
  [key: string]: unknown;
};

type DragOptionItem = {
  id?: string;
  index: number;
};

type AnnotationClickPayload = {
  term: string;
  definition: string;
  dictionaryId: string;
  startIndex: number;
  endIndex: number;
  rect: DOMRect;
};

type DraggableOptionProps = {
  field: QuestionOption;
  index: number;
  moveOption: (fromIndex: number, toIndex: number) => void;
  control: Control<QuestionFormValues>;
  errors: FieldErrors<QuestionFormValues>;
  watchedOptions: QuestionOption[];
  handleMarkCorrect: (index: number) => void;
  getOptionLabel: (index: number) => string;
  onRemove: (index: number) => void;
  canRemove: boolean;
  onTextSelection?: (event: React.SyntheticEvent<HTMLElement>, optionIndex: number) => void;
  annotations?: TextAnnotation[];
  dictionaryDefinitions?: Record<string, string>;
  onAnnotationClick?: (payload: AnnotationClickPayload, optionIndex: number) => void;
  onLiveTextChange?: (optionIndex: number, value: string) => void;
  namePrefix: string;
};

const getOptionTextError = (
  errors: FieldErrors<QuestionFormValues>,
  index: number
): { message?: string } | undefined => {
  // react-hook-form có thể trả object hoặc array tùy cấu trúc field, nên cần đọc phòng thủ.
  const optionsError = errors.options as unknown;
  if (!Array.isArray(optionsError)) return undefined;

  const optionError = optionsError[index] as { text?: { message?: string } } | undefined;
  return optionError?.text;
};

const DraggableOption = ({
  field,
  index,
  moveOption,
  control,
  errors,
  watchedOptions,
  handleMarkCorrect,
  getOptionLabel,
  onRemove,
  canRemove,
  onTextSelection,
  annotations = [],
  dictionaryDefinitions = {},
  onAnnotationClick,
  onLiveTextChange,
  namePrefix,
}: DraggableOptionProps) => {
  const optionRef = useRef<HTMLDivElement | null>(null);
  const { 
    isGeneratingOptionVoiceById, 
    handleTTSOptionGenerate, 
    isUploadingOptionVoiceById,
  } = useQuestionFormContext();
  
  const isGeneratingThisOption = isGeneratingOptionVoiceById[index] || false;
  const isUploadingThisOption = isUploadingOptionVoiceById[index] || false;

  const [{ handlerId }, drop] = useDrop<DragOptionItem, void, { handlerId: unknown }>({
    accept: 'OPTION_ROW',
    collect: (monitor) => ({
      handlerId: monitor.getHandlerId(),
    }),
    hover: (draggedItem, monitor) => {
      // Chỉ đổi vị trí khi con trỏ vượt qua nửa chiều cao của item hiện tại.
      if (!optionRef.current) return;

      const dragIndex = draggedItem.index;
      const hoverIndex = index;
      if (dragIndex === hoverIndex) return;

      const hoverBoundingRect = optionRef.current.getBoundingClientRect();
      const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
      const clientOffset = monitor.getClientOffset();
      if (!clientOffset) return;

      const hoverClientY = clientOffset.y - hoverBoundingRect.top;
      if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
      if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;

      moveOption(dragIndex, hoverIndex);
      draggedItem.index = hoverIndex;
    },
  });

  const [{ isDragging }, drag] = useDrag<DragOptionItem, void, { isDragging: boolean }>({
    type: 'OPTION_ROW',
    item: () => ({
      id: field.fieldKey || field.id,
      index,
    }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  // React DnD cần gắn cả drag và drop vào cùng một DOM node cho thao tác sắp xếp.
  drag(drop(optionRef));

  const optionError = getOptionTextError(errors, index);
  const isCorrect = Boolean(watchedOptions[index]?.isCorrect);
  const optionLabel = getOptionLabel(index);

  return (
    <div
      ref={optionRef}
      style={{
        opacity: isDragging ? 0.3 : 1,
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        padding: '12px 16px',
        marginBottom: '12px',
        backgroundColor: isCorrect ? 'var(--semantic-success-bg)' : 'var(--bg-surface)',
        border: isCorrect ? '1px solid var(--semantic-success-border, #b7eb8f)' : (optionError ? '1px solid #ff4d4f' : '1px solid transparent'),
        borderRadius: '8px',
        cursor: 'pointer',
        transition: 'all 0.3s'
      }}
      onClick={() => handleMarkCorrect(index)}
      data-handler-id={String(handlerId ?? '')}
    >
      <Tooltip title="Kéo để sắp xếp">
        <div style={{ cursor: 'grab', color: '#bfbfbf', padding: '8px 4px', display: 'flex', alignItems: 'center' }}>
          <HolderOutlined />
        </div>
      </Tooltip>

      <div style={{ fontWeight: 'bold', fontSize: '16px', padding: '8px 0', color: isCorrect ? '#52c41a' : '#595959' }}>
        {optionLabel}.
      </div>

      <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
        <Controller
          name={`${namePrefix}.text`}
          control={control}
          rules={{ required: `Vui lòng nhập nội dung đáp án ${optionLabel}` }}
          render={({ field: inputField }) => (
            <AnnotatedContentEditor
              value={inputField.value || ''}
              annotations={annotations}
              dictionaryDefinitions={dictionaryDefinitions}
              dataOptionIndex={index}
              placeholder={`Nhập nội dung đáp án ${optionLabel}...`}
              isInvalid={Boolean(optionError)}
              onChange={inputField.onChange}
              onLiveTextChange={(nextValue: string) => {
                if (typeof onLiveTextChange === 'function') {
                  onLiveTextChange(index, nextValue);
                }
              }}
              onClick={(event: React.MouseEvent<HTMLElement>) => event.stopPropagation()}
              onSelect={(event: React.SyntheticEvent<HTMLElement>) => {
                event.stopPropagation();
                if (typeof onTextSelection === 'function') {
                  onTextSelection(event, index);
                }
              }}
              onAnnotationClick={(payload: AnnotationClickPayload) => {
                if (typeof onAnnotationClick === 'function') {
                  onAnnotationClick(payload, index);
                }
              }}
            />
          )}
        />
        {optionError?.message && <div style={{ color: '#ff4d4f', fontSize: '12px', marginTop: '4px' }}>{optionError.message}</div>}
        
        {/* Hiển thị audio của đáp án theo ngôn ngữ hiện tại */}
        <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Button 
            icon={<SyncOutlined spin={isGeneratingThisOption} />} 
            size="small" 
            onClick={(e) => {
              e.stopPropagation();
              handleTTSOptionGenerate(index);
            }}
            loading={isGeneratingThisOption}
            disabled={isGeneratingThisOption || isUploadingThisOption}
          >
            Tạo âm thanh
          </Button>
          <Button 
            icon={<UploadOutlined />} 
            size="small" 
            onClick={(e) => {
              e.stopPropagation();
              console.log('Upload audio for option', index);
            }}
            disabled={isGeneratingThisOption || isUploadingThisOption}
          >
            Tải lên audio
          </Button>
          <Controller
            name={`${namePrefix}.audioKey`}
            control={control}
            render={({ field: audioField }) => {
              // Tạo URL nghe thử: ưu tiên audioKey -> build từ CDN
              const rawKey = String(audioField.value || '').trim();
              const cdnBase = getCdnBaseUrl();
              const audioUrl = rawKey && cdnBase ? `${cdnBase}/${rawKey}` : '';
              return audioUrl ? (
                <audio controls src={audioUrl} style={{ height: '36px', flex: 1, minWidth: '240px' }} />
              ) : <span style={{ fontSize: '12px', color: '#8c8c8c' }}>Chưa có âm thanh</span>;
            }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', padding: '8px 0' }}>
        {canRemove && (
          <Tooltip title="Xóa đáp án này">
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={(event) => {
                event.stopPropagation();
                onRemove(index);
              }}
            />
          </Tooltip>
        )}
      </div>
    </div>
  );
};

export default DraggableOption;
