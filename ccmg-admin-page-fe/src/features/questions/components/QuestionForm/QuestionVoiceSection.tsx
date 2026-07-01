import React from 'react';
import { Card, Button, Typography, Space, Alert, Flex } from 'antd';
import { SoundOutlined, SyncOutlined } from '@ant-design/icons';
import { useQuestionFormContext } from './QuestionFormContext';
import { useFormContext } from 'react-hook-form';
import { toast } from 'react-toastify';

const QuestionVoiceSection: React.FC = () => {
  const { watch } = useFormContext();
  const { 
    activeLang,
    isGeneratingVoice,
    isGeneratingOptionVoiceById,
    isUploadingQuestionVoice,
    handleTTSGenerate,
    handleTTSOptionGenerate,
  } = useQuestionFormContext();

  const questionType = watch('type');
  const options = watch(`translations.${activeLang}.answers`) || [];

  // Kiểm tra xem có đáp án nào đang tạo voice hay không
  const isAnyOptionGenerating = Object.values(isGeneratingOptionVoiceById).some(Boolean);

  // Tạo voice tuần tự cho tất cả đáp án có nội dung
  const handleGenerateAllOptions = async () => {
    const validOptions = options
      .map((opt: any, idx: number) => ({ index: idx, text: opt?.text?.trim() }))
      .filter((opt: any) => Boolean(opt.text));

    if (validOptions.length === 0) {
      toast.error('Không có đáp án nào có nội dung để tạo giọng đọc.');
      return;
    }

    // Tạo từng đáp án tuần tự để tránh quá tải API
    for (const opt of validOptions) {
      await handleTTSOptionGenerate(opt.index);
    }
  };

  return (
    <Card 
      title={<Space><SoundOutlined /> Cấu hình Giọng đọc (TTS)</Space>} 
      size="small"
      styles={{ body: { padding: '16px' } }}
    >
      <Flex vertical gap={16}>
        <Alert 
          message="Chỉ tạo TTS khi nội dung đã chuẩn xác để tránh tốn tài nguyên hệ thống." 
          type="info" 
          showIcon 
        />

        <Flex gap={8} wrap="wrap">
          <Button 
            type="primary" 
            icon={<SyncOutlined spin={isGeneratingVoice} />} 
            onClick={handleTTSGenerate}
            loading={isGeneratingVoice}
            disabled={isUploadingQuestionVoice || isAnyOptionGenerating}
          >
            Tạo âm thanh (Câu hỏi)
          </Button>

          {questionType === 'multiple-choice' && (
            <Button 
              type="default" 
              icon={<SyncOutlined spin={isAnyOptionGenerating} />} 
              onClick={handleGenerateAllOptions}
              loading={isAnyOptionGenerating}
              disabled={isGeneratingVoice || isUploadingQuestionVoice}
            >
              Tạo âm thanh (Tất cả đáp án)
            </Button>
          )}
        </Flex>
      </Flex>
    </Card>
  );
};

export default QuestionVoiceSection;
