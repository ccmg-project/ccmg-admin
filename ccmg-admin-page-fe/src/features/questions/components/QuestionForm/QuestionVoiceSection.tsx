import React from 'react';
import { Card, Button, Typography, Space, Alert, Flex, Spin, Divider } from 'antd';
import { SoundOutlined, UploadOutlined, SyncOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useQuestionFormContext } from './QuestionFormContext';
import { useFormContext } from 'react-hook-form';

const { Text } = Typography;

const QuestionVoiceSection: React.FC = () => {
  const { watch } = useFormContext();
  const { 
    isGeneratingVoice,
    isUploadingQuestionVoice,
    audioPreviewState,
    handleTTSGenerate,
    handleTTSUpload
  } = useQuestionFormContext();

  const questionType = watch('type');
  const audioUrl = watch('audioUrl') || audioPreviewState.audioUrl;
  
  const handleUploadClick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.onchange = (e: any) => {
      // TODO: Wire actual file upload to context
      console.log('File selected:', e.target.files[0]);
    };
    input.click();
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
            disabled={isUploadingQuestionVoice}
          >
            Tạo âm thanh (Câu hỏi)
          </Button>

          {questionType === 'multiple-choice' && (
            <Button 
              type="default" 
              icon={<SyncOutlined />} 
              onClick={() => console.log('Generate all options TTS')}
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
