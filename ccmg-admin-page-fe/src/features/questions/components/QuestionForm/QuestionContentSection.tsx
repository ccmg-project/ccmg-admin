import React from 'react';
import { Card, Form, Alert, Button, Flex, Typography } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { useFormContext, Controller } from 'react-hook-form';
import { useQuestionFormContext } from './QuestionFormContext';
import AnnotatedContentEditor from './AnnotatedContentEditor';
import { getCdnBaseUrl } from 'config/runtimeConfig';
import type { QuestionRecord } from '../../types';
import type { QuestionFormValues } from '../../hooks/useQuestionForm';

const { Text } = Typography;

const QuestionContentSection: React.FC<{ langCode: string }> = ({ langCode }) => {
  const { watch, control, formState: { errors } } = useFormContext<QuestionFormValues>();
  const { 
    contentError,
    isUploadingQuestionVoice,
    audioPreviewState,
    draft,
    dictionaryDefinitionMap,
  } = useQuestionFormContext();
  
  const langAnnotations = (draft?.translations?.[langCode]?.annotations || []) as QuestionRecord[];
  const contentAnnotatedTerms = langAnnotations.filter((annotation) => String(annotation.field).toLowerCase() === 'content');
  const explanationAnnotatedTerms = langAnnotations.filter((annotation) => String(annotation.field).toLowerCase() === 'explanation');

  // Lấy audioKey theo ngôn ngữ hiện tại
  const audioKey = watch(`translations.${langCode}.audioKey`);

  // Ưu tiên: (1) URL vừa tạo/upload từ preview state → (2) URL presigned từ server → (3) Tạo từ audioKey qua CDN
  const previewUrl = audioPreviewState[langCode]?.audioUrl || '';
  const serverPresignedUrl = draft?.translations?.[langCode]?.audioPresignedUrl || '';
  const cdnBase = getCdnBaseUrl();
  const cdnUrl = audioKey && cdnBase ? `${cdnBase}/${audioKey}` : '';
  const audioUrl = previewUrl || serverPresignedUrl || cdnUrl;

  // Helper cho field name
  const contentFieldName = `translations.${langCode}.content`;
  const explanationFieldName = `translations.${langCode}.explanation`;

  // Kiểm tra lỗi của content hiện tại
  const fieldErrors = errors.translations as Record<string, { content?: { message?: string } } | undefined> | undefined;
  const currentLangErrors = fieldErrors?.[langCode] || {};
  const currentContentErrorText = currentLangErrors.content?.message || (langCode === 'vi' ? contentError : '');

  return (
    <Card title="Nội dung và Giải thích">
      {contentError && (
        <Alert 
          message={contentError} 
          type="error" 
          showIcon 
          style={{ marginBottom: 16 }} 
        />
      )}
      
      <Form.Item 
        label="Nội dung câu hỏi" 
        required
        validateStatus={currentContentErrorText ? 'error' : ''}
        help={currentContentErrorText as string}
        style={{ marginBottom: 8 }}
      >
        <Controller
          name={contentFieldName}
          control={control}
          rules={{ required: 'Vui lòng nhập nội dung câu hỏi' }}
          render={({ field }) => (
            <AnnotatedContentEditor
              value={field.value}
              onChange={field.onChange}
              annotations={contentAnnotatedTerms}
              dictionaryDefinitions={dictionaryDefinitionMap}
              placeholder="Nhập nội dung câu hỏi..."
              minHeight={100}
              isInvalid={Boolean(currentContentErrorText)}
            />
          )}
        />
      </Form.Item>

      {/* Question Audio Player & Upload */}
      {/* Sử dụng biến Ant Design thay vì màu tĩnh để hỗ trợ Dark Mode */}
      <Flex align="center" gap={12} style={{ marginBottom: 24, padding: '8px 12px', backgroundColor: 'var(--bg-surface-soft)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
        <Button 
          icon={<UploadOutlined />} 
          size="small" 
          onClick={() => console.log('Upload question audio')}
          loading={isUploadingQuestionVoice}
        >
          Tải lên audio
        </Button>
        {audioUrl ? (
          <audio controls src={audioUrl} style={{ height: '36px', flex: 1, minWidth: '240px' }} />
        ) : (
          <Text type="secondary" italic style={{ fontSize: '12px' }}>Chưa có file âm thanh</Text>
        )}
      </Flex>

      <Form.Item label="Giải thích đáp án">
        <Controller
          name={explanationFieldName}
          control={control}
          render={({ field }) => (
            <AnnotatedContentEditor
              value={field.value}
              onChange={field.onChange}
              annotations={explanationAnnotatedTerms}
              dictionaryDefinitions={dictionaryDefinitionMap}
              // onSelect={handleExplanationSelection}
              // onAnnotationClick={(payload) => handleAnnotationTermClick(payload, 'EXPLANATION')}
              placeholder="Nhập giải thích chi tiết cho câu hỏi (tùy chọn)"
              minHeight={100}
            />
          )}
        />
      </Form.Item>
    </Card>
  );
};

export default QuestionContentSection;
