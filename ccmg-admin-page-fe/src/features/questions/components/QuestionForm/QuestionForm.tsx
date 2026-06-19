import React from 'react';
import { FormProvider } from 'react-hook-form';
import { Form, Layout, Button, Flex, Affix } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import useQuestionForm from '../../hooks/useQuestionForm';
import { useDuplicateCheck } from '../../hooks/useDuplicateCheck';
import { QuestionFormContextType, QuestionFormContext } from './QuestionFormContext';

import QuestionFormHeader from './QuestionFormHeader';
import QuestionContentSection from './QuestionContentSection';
import QuestionOptionsSection from './QuestionOptionsSection';
import QuestionVoiceSection from './QuestionVoiceSection';
import QuestionMetadataSection from './QuestionMetadataSection';
import QuestionDictionaryPanel from './QuestionDictionaryPanel';
import QuestionPreviewModal from '../QuestionList/QuestionPreviewModal';

const { Content, Sider } = Layout;
export interface QuestionFormProps {
  draft: any;
  isEditing: boolean;
  onSave: (data: any, helpers: any) => void;
  onCancel: () => void;
  isSaving: boolean;
  examHistoryUsage: any;
  isExamHistoryUsageLoading: boolean;
  onSyncExamHistories: () => void;
  isSyncingExamHistories: boolean;
}

const QuestionForm: React.FC<QuestionFormProps> = ({
  draft,
  isEditing,
  onSave,
  onCancel,
  isSaving,
  examHistoryUsage,
  isExamHistoryUsageLoading,
  onSyncExamHistories,
  isSyncingExamHistories,
}) => {
  const { formMethods, fields, append, remove, createEmptyOption, questionType } = useQuestionForm(draft);
  const { handleSubmit, formState: { isDirty }, watch } = formMethods;

  // TTS State
  const [ttsSpeedRate, setTtsSpeedRate] = React.useState(1);
  const [isGeneratingVoice, setIsGeneratingVoice] = React.useState(false);
  const [isGeneratingOptionVoiceById, setIsGeneratingOptionVoiceById] = React.useState<Record<string, boolean>>({});
  const [isUploadingQuestionVoice, setIsUploadingQuestionVoice] = React.useState(false);
  const [isUploadingOptionVoiceById, setIsUploadingOptionVoiceById] = React.useState<Record<string, boolean>>({});
  const [audioPreviewState, setAudioPreviewState] = React.useState({ audioKey: '', audioUrl: '' });

  // Annotation State
  const [contentAnnotatedTerms, setContentAnnotatedTerms] = React.useState<any[]>([]);
  const [explanationAnnotatedTerms, setExplanationAnnotatedTerms] = React.useState<any[]>([]);
  const [optionAnnotatedTerms, setOptionAnnotatedTerms] = React.useState<Record<string, any[]>>({});

  // Dictionary State
  const [dictionaryPanelState, setDictionaryPanelState] = React.useState<any>({ visible: false });
  const [selectedDictionaryRange, setSelectedDictionaryRange] = React.useState<any>({});
  const [isDictionaryModalOpen, setIsDictionaryModalOpen] = React.useState(false);

  // Preview State
  const [showPreview, setShowPreview] = React.useState(false);

  // Computed State
  const hasExamHistoryUsage = Boolean(examHistoryUsage?.hasExamHistories);
  const outdatedExamHistoryAnswers = Number(examHistoryUsage?.outdatedAnswers || 0);
  const canSyncByUsage = hasExamHistoryUsage && (
    typeof examHistoryUsage?.canSyncExamHistories === 'boolean'
      ? examHistoryUsage.canSyncExamHistories
      : outdatedExamHistoryAnswers > 0
  );

  // Xử lý kiểm tra trùng lặp debounce
  const content = watch('content');
  const category = watch('category');
  const options = watch('options');
  const { duplicateError } = useDuplicateCheck({
    content,
    category,
    type: questionType,
    excludeId: draft?.id,
    options
  });
  
  const contentError = duplicateError || ''; 
  const canSyncExamHistories = isEditing && canSyncByUsage && !isSaving && !isSyncingExamHistories && !isDirty && !contentError && typeof onSyncExamHistories === 'function';

  let syncExamHistoryTooltip = 'Đồng bộ snapshot câu hỏi hiện tại vào examhistories.';
  if (!isEditing) syncExamHistoryTooltip = 'Chỉ hỗ trợ khi chỉnh sửa câu hỏi.';
  else if (isExamHistoryUsageLoading) syncExamHistoryTooltip = 'Đang kiểm tra dữ liệu lịch sử thi.';
  else if (!hasExamHistoryUsage) syncExamHistoryTooltip = 'Câu hỏi chưa có trong examhistories.';
  else if (!canSyncByUsage) syncExamHistoryTooltip = 'Lịch sử thi đã đồng bộ với phiên bản câu hỏi hiện tại.';
  else if (isDirty) syncExamHistoryTooltip = 'Vui lòng lưu câu hỏi trước khi đồng bộ lịch sử thi.';

  const handleFormSubmit = (data: any) => {
    // This will be expanded with the massive submission logic
    onSave(data, {
      resetForm: () => formMethods.reset()
    });
  };

  const contextValue: QuestionFormContextType = {
    ttsSpeedRate, setTtsSpeedRate,
    isGeneratingVoice, setIsGeneratingVoice,
    isGeneratingOptionVoiceById, setIsGeneratingOptionVoiceById,
    isUploadingQuestionVoice, setIsUploadingQuestionVoice,
    isUploadingOptionVoiceById, setIsUploadingOptionVoiceById,
    audioPreviewState, setAudioPreviewState,
    contentAnnotatedTerms, setContentAnnotatedTerms,
    explanationAnnotatedTerms, setExplanationAnnotatedTerms,
    optionAnnotatedTerms, setOptionAnnotatedTerms,
    dictionaryPanelState, setDictionaryPanelState,
    selectedDictionaryRange, setSelectedDictionaryRange,
    isDictionaryModalOpen, setIsDictionaryModalOpen,
    dictionaryDefinitionMap: {}, // To be implemented
    handleTTSGenerate: async () => {
      toast.info('Tính năng tạo giọng đọc tự động (TTS) đang được nâng cấp lên kiến trúc mới. Vui lòng thử lại sau.');
    },
    handleTTSOptionGenerate: async (optionIndex: number) => {
      toast.info(`Tính năng tạo giọng đọc tự động (TTS) cho đáp án đang được nâng cấp. Vui lòng thử lại sau.`);
    },
    handleTTSUpload: async () => {
      toast.info('Tính năng tải file âm thanh đang được nâng cấp. Vui lòng thử lại sau.');
    },
    handleTTSOptionUpload: async (optionIndex: number) => {
      toast.info(`Tính năng tải file âm thanh cho đáp án đang được nâng cấp. Vui lòng thử lại sau.`);
    },
    handleQuestionContentSelection: (e) => { console.log('select content', e); },
    handleExplanationSelection: (e) => { console.log('select explanation', e); },
    handleAnnotationTermClick: (payload, field, index) => { console.log('click annotation', payload, field, index); },
    contentError,
    isEditing,
    isSaving,
    hasBusinessChanges: isDirty,
    onSave: handleSubmit(handleFormSubmit),
    onCancel,
    examHistoryUsage,
    isExamHistoryUsageLoading,
    onSyncExamHistories,
    isSyncingExamHistories,
    canSyncExamHistories,
    syncExamHistoryTooltip,
    onPreview: () => setShowPreview(true)
  };

  return (
    <QuestionFormContext.Provider value={contextValue}>
      <FormProvider {...formMethods}>
        <Form layout="vertical" onFinish={handleSubmit(handleFormSubmit)}>
          <QuestionFormHeader />
          
          <Layout style={{ background: 'transparent', gap: 24 }} hasSider>
            <Content style={{ display: 'flex', flexDirection: 'column', gap: 24, overflow: 'visible' }}>
              <QuestionContentSection />
              
              {questionType === 'multiple-choice' && (
                <QuestionOptionsSection fields={fields} append={append} remove={remove} />
              )}
            </Content>

            <Sider width={320} style={{ background: 'transparent' }} breakpoint="xl" collapsedWidth={0}>
              <Affix offsetTop={24}>
                <div style={{ maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', paddingRight: 4, paddingBottom: 24 }}>
                  <Flex vertical gap={24}>
                    <QuestionVoiceSection />
                    <QuestionMetadataSection />
                  </Flex>
                </div>
              </Affix>
            </Sider>
          </Layout>
          
          <QuestionDictionaryPanel />
          <QuestionPreviewModal 
            question={showPreview ? formMethods.getValues() as any : null} 
            onClose={() => setShowPreview(false)} 
          />
        </Form>
      </FormProvider>
    </QuestionFormContext.Provider>
  );
};

export default QuestionForm;
