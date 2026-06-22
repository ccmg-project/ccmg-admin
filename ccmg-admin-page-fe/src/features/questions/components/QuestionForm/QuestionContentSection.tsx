import React from 'react';
import { Card, Form, Input, Alert, Button, Flex, Typography } from 'antd';
import { UploadOutlined, SyncOutlined } from '@ant-design/icons';
import { useFormContext, Controller } from 'react-hook-form';
import { useQuestionFormContext } from './QuestionFormContext';
import AnnotatedContentEditor from './AnnotatedContentEditor';

const { Text } = Typography;

const QuestionContentSection: React.FC = () => {
  const { watch, control, formState: { errors } } = useFormContext();
  const { 
    contentAnnotatedTerms, 
    explanationAnnotatedTerms,
    dictionaryPanelState,
    handleQuestionContentSelection,
    handleAnnotationTermClick,
    contentError,
    isGeneratingVoice,
    isUploadingQuestionVoice,
    audioPreviewState,
    handleTTSGenerate,
    handleTTSUpload
  } = useQuestionFormContext();
  
  const audioUrl = watch('audioUrl') || audioPreviewState.audioUrl;
  const questionType = watch('type');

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
        validateStatus={errors.content || contentError ? 'error' : ''}
        help={(errors.content?.message as string) || contentError}
        style={{ marginBottom: 8 }}
      >
        <Controller
          name="content"
          control={control}
          rules={{ required: 'Vui lòng nhập nội dung câu hỏi' }}
          render={({ field }) => (
            <AnnotatedContentEditor
              value={field.value}
              onChange={field.onChange}
              annotations={contentAnnotatedTerms}
              placeholder="Nhập nội dung câu hỏi..."
              minHeight={100}
              isInvalid={Boolean(contentError)}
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
          name="explanation"
          control={control}
          render={({ field }) => (
            <AnnotatedContentEditor
              value={field.value}
              onChange={field.onChange}
              annotations={explanationAnnotatedTerms}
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
