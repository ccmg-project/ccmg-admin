import React from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  InputNumber,
  Slider,
  Space,
  Typography,
} from 'antd';
import { SoundOutlined, SyncOutlined } from '@ant-design/icons';
import { useQuestionFormContext } from './QuestionFormContext';
import { useFormContext } from 'react-hook-form';
import { toast } from 'react-toastify';

const TTS_SPEED_MIN = 0.5;
const TTS_SPEED_MAX = 2;
const TTS_SPEED_STEP = 0.05;
const TTS_SPEED_MARKS: Record<number, string> = {
  [TTS_SPEED_MIN]: '0.5x',
  1: '1x',
  1.5: '1.5x',
  [TTS_SPEED_MAX]: '2x',
};

type QuestionAnswerOption = {
  text?: string | null;
};

const normalizeTtsSpeedRate = (value: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }

  return Number(Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, value)).toFixed(2));
};

const QuestionVoiceSection: React.FC = () => {
  const { watch } = useFormContext();
  const { 
    activeLang,
    ttsSpeedRate,
    setTtsSpeedRate,
    isGeneratingVoice,
    isGeneratingOptionVoiceById,
    isUploadingQuestionVoice,
    handleTTSGenerate,
    handleTTSOptionGenerate,
  } = useQuestionFormContext();

  const questionType = watch('type');
  const options = (watch(`translations.${activeLang}.answers`) as QuestionAnswerOption[] | undefined) || [];

  // Kiểm tra xem có đáp án nào đang tạo voice hay không
  const isAnyOptionGenerating = Object.values(isGeneratingOptionVoiceById).some(Boolean);

  const handleSpeedRateChange = (value: number | null) => {
    setTtsSpeedRate(normalizeTtsSpeedRate(value));
  };

  // Tạo voice tuần tự cho tất cả đáp án có nội dung
  const handleGenerateAllOptions = async () => {
    const validOptions = options
      .map((opt, idx) => ({ index: idx, text: opt.text?.trim() }))
      .filter((opt): opt is { index: number; text: string } => Boolean(opt.text));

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

        <Flex vertical gap={8}>
          <Flex align="center" justify="space-between" gap={12}>
            <Typography.Text strong>Tốc độ đọc</Typography.Text>
            <InputNumber
              min={TTS_SPEED_MIN}
              max={TTS_SPEED_MAX}
              step={TTS_SPEED_STEP}
              value={ttsSpeedRate}
              addonAfter="x"
              style={{ width: 96 }}
              onChange={handleSpeedRateChange}
            />
          </Flex>

          <Slider
            min={TTS_SPEED_MIN}
            max={TTS_SPEED_MAX}
            step={TTS_SPEED_STEP}
            marks={TTS_SPEED_MARKS}
            value={ttsSpeedRate}
            tooltip={{ formatter: value => `${value ?? 1}x` }}
            onChange={handleSpeedRateChange}
          />
        </Flex>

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
