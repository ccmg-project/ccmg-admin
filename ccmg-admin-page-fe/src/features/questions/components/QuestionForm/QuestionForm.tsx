import React, { useState, useEffect } from 'react';
import { FormProvider } from 'react-hook-form';
import { Form, Layout, Flex, Affix, Tabs } from 'antd';
import { toast } from 'react-toastify';
import useQuestionForm from '../../hooks/useQuestionForm';
import { useDuplicateCheck } from '../../hooks/useDuplicateCheck';
import { QuestionFormContextType, QuestionFormContext } from './QuestionFormContext';
import { SUPPORTED_LANGUAGES } from '../../constants';

import QuestionFormHeader from './QuestionFormHeader';
import QuestionContentSection from './QuestionContentSection';
import QuestionOptionsSection from './QuestionOptionsSection';
import QuestionVoiceSection from './QuestionVoiceSection';
import QuestionMetadataSection from './QuestionMetadataSection';
import QuestionDictionaryPanel from './QuestionDictionaryPanel';
import QuestionPreviewModal from '../QuestionList/QuestionPreviewModal';
import { generateQuestionVoiceFromText, commitQuestionVoiceTtsJob } from 'features/questions/api/questionVoiceApi';
import { getDictionaryDefinitionById } from 'features/dictionaries/api/dictionaryApi';
import type { QuestionDynamicValue, QuestionRecord } from '../../types';
import type { QuestionFormValues } from '../../hooks/useQuestionForm';

const { Content, Sider } = Layout;
export interface QuestionFormProps {
  draft: QuestionRecord | null;
  isEditing: boolean;
  onSave: (data: QuestionFormValues, helpers: { resetForm: () => void }) => void;
  onCancel: () => void;
  isSaving: boolean;
  examHistoryUsage: QuestionRecord | null;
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
  const { formMethods, questionType } = useQuestionForm(draft);
  const { handleSubmit, formState: { isDirty }, watch } = formMethods;

  // Language State
  const [activeLang, setActiveLang] = useState<string>(SUPPORTED_LANGUAGES[0].code);

  // TTS State
  const [ttsSpeedRate, setTtsSpeedRate] = React.useState(1);
  const [isGeneratingVoice, setIsGeneratingVoice] = React.useState(false);
  const [isGeneratingOptionVoiceById, setIsGeneratingOptionVoiceById] = React.useState<Record<string, boolean>>({});

  const [dictionaryDefinitionMap, setDictionaryDefinitionMap] = useState<Record<string, string>>({});

  // Fetch dictionary definitions
  useEffect(() => {
    const missingDefinitionIds = new Set<string>();
    
    // Extract dictionary IDs from annotations
    if (draft?.translations) {
      (Object.values(draft.translations) as QuestionRecord[]).forEach((trans) => {
        const annotations = trans?.annotations || [];
        (annotations as QuestionRecord[]).forEach((item) => {
          const dictId = String(item?.dictionaryId || '').trim();
          if (dictId) missingDefinitionIds.add(dictId);
        });
      });
    }

    if (missingDefinitionIds.size === 0) return;

    let isMounted = true;
    const fillDefinitions = async () => {
      const definitionEntries = await Promise.all(
        Array.from(missingDefinitionIds).map(async (dictId) => {
          const definition = await getDictionaryDefinitionById(dictId);
          return [dictId, definition];
        })
      );

      if (!isMounted) return;
      const definitionMap = Object.fromEntries(definitionEntries);
      setDictionaryDefinitionMap((prev) => ({ ...prev, ...definitionMap }));
    };

    fillDefinitions();
    return () => { isMounted = false; };
  }, [draft]);
  const [isUploadingQuestionVoice, setIsUploadingQuestionVoice] = React.useState(false);
  const [isUploadingOptionVoiceById, setIsUploadingOptionVoiceById] = React.useState<Record<string, boolean>>({});
  const [audioPreviewState, setAudioPreviewState] = React.useState<Record<string, { audioKey: string; audioUrl: string }>>({});

  // Annotation State
  const [contentAnnotatedTerms, setContentAnnotatedTerms] = React.useState<QuestionRecord[]>([]);
  const [explanationAnnotatedTerms, setExplanationAnnotatedTerms] = React.useState<QuestionRecord[]>([]);
  const [optionAnnotatedTerms, setOptionAnnotatedTerms] = React.useState<Record<string, QuestionRecord[]>>({});

  // Dictionary State
  const [dictionaryPanelState, setDictionaryPanelState] = React.useState<QuestionRecord>({ visible: false });
  const [selectedDictionaryRange, setSelectedDictionaryRange] = React.useState<QuestionRecord>({});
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

  // Xử lý kiểm tra trùng lặp debounce (hiện tại dựa vào bản dịch Tiếng Việt)
  const content = watch('translations.vi.content');
  const category = watch('category');
  const options = watch('translations.vi.answers');
  const correctAnswerId = React.useMemo(() => {
    const activeOption = options?.find((opt) => opt?.isCorrect);
    if (!activeOption) return undefined;
    
    // In some components the ID is assigned dynamically by index if missing
    const index = options?.indexOf(activeOption);
    return activeOption.id || activeOption.key || String.fromCharCode(65 + (index >= 0 ? index : 0));
  }, [options]);
  const { duplicateError } = useDuplicateCheck({
    content,
    category,
    type: questionType,
    excludeId: draft?.id,
    options,
    correctAnswerId
  });
  
  const contentError = duplicateError || ''; 
  const canSyncExamHistories = isEditing && canSyncByUsage && !isSaving && !isSyncingExamHistories && !isDirty && !contentError && typeof onSyncExamHistories === 'function';

  let syncExamHistoryTooltip = 'Đồng bộ snapshot câu hỏi hiện tại vào examhistories.';
  if (!isEditing) syncExamHistoryTooltip = 'Chỉ hỗ trợ khi chỉnh sửa câu hỏi.';
  else if (isExamHistoryUsageLoading) syncExamHistoryTooltip = 'Đang kiểm tra dữ liệu lịch sử thi.';
  else if (!hasExamHistoryUsage) syncExamHistoryTooltip = 'Câu hỏi chưa có trong examhistories.';
  else if (!canSyncByUsage) syncExamHistoryTooltip = 'Lịch sử thi đã đồng bộ với phiên bản câu hỏi hiện tại.';
  else if (isDirty) syncExamHistoryTooltip = 'Vui lòng lưu câu hỏi trước khi đồng bộ lịch sử thi.';

  const handleFormSubmit = (data: QuestionFormValues) => {
    // This will be expanded with the massive submission logic
    onSave(data, {
      resetForm: () => formMethods.reset()
    });
  };

  const contextValue: QuestionFormContextType = {
    activeLang, setActiveLang,
    draft,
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
    dictionaryDefinitionMap,
    handleTTSGenerate: async () => {
      // Lấy ID câu hỏi hiện tại để làm khoá tạo giọng đọc
      const questionId = draft?.id;
      // Trích xuất nội dung câu hỏi dựa theo ngôn ngữ đang được chọn (activeLang)
      const currentText = watch(`translations.${activeLang}.content`);
      
      // Nếu câu hỏi chưa được lưu lần nào (chưa có ID), yêu cầu người dùng lưu trước
      if (!questionId) {
        toast.error('Vui lòng lưu câu hỏi trước khi tạo giọng đọc.');
        return;
      }
      
      // Nếu nội dung trống, không thể tạo TTS
      if (!currentText) {
        toast.error('Nội dung câu hỏi rỗng, không thể tạo giọng đọc.');
        return;
      }

      // Bật trạng thái loading để vô hiệu hóa nút bấm
      setIsGeneratingVoice(true);
      try {
        // Gửi yêu cầu khởi tạo Job TTS chạy ngầm, truyền kèm mã ngôn ngữ (language)
        const { jobId } = await generateQuestionVoiceFromText({
          text: currentText,
          speedRate: ttsSpeedRate,
          questionId,
          targetType: 'question',
          language: activeLang,
        });
        
        // Gửi yêu cầu commit (lưu trữ âm thanh lên S3) khi Job hoàn tất
        const result = await commitQuestionVoiceTtsJob({
          jobId,
          questionId,
          targetType: 'question',
          language: activeLang,
        });

        // Cập nhật lại khoá âm thanh (audioKey) vào tab ngôn ngữ tương ứng trong React Hook Form
        formMethods.setValue(`translations.${activeLang}.audioKey`, result.audioKey, { shouldDirty: true });
        
        // Cập nhật URL nghe thử theo ngôn ngữ tương ứng (không dùng chung cho mọi tab)
        setAudioPreviewState((prev) => ({
          ...prev,
          [activeLang]: { audioKey: result.audioKey, audioUrl: result.audioUrl },
        }));
        
        toast.success('Đã tạo và gắn giọng đọc thành công vào câu hỏi.');
      } catch (error: unknown) {
        // Thông báo lỗi nếu có trục trặc trong quá trình tạo hoặc commit
        toast.error(error instanceof Error ? error.message : 'Có lỗi xảy ra khi tạo giọng đọc.');
      } finally {
        // Tắt trạng thái loading
        setIsGeneratingVoice(false);
      }
    },
    handleTTSOptionGenerate: async (optionIndex: number) => {
      // Lấy thông tin cần thiết từ form
      const questionId = draft?.id;
      if (!questionId) {
        toast.error('Vui lòng lưu câu hỏi trước khi tạo giọng đọc cho đáp án.');
        return;
      }

      const options = watch(`translations.${activeLang}.answers`) || [];
      const option = options[optionIndex];
      if (!option?.text?.trim()) {
        toast.error(`Đáp án ${String.fromCharCode(65 + optionIndex)} chưa có nội dung.`);
        return;
      }

      // Lấy optionId (A, B, C, D...) từ đáp án
      const optionId = option.id || option.key || String.fromCharCode(65 + optionIndex);

      // Đánh dấu đang tạo voice cho đáp án này
      setIsGeneratingOptionVoiceById((prev) => ({ ...prev, [optionIndex]: true }));
      try {
        // Gọi API tạo TTS cho đáp án, truyền targetType = 'option'
        const { jobId } = await generateQuestionVoiceFromText({
          text: option.text,
          speedRate: ttsSpeedRate,
          questionId,
          targetType: 'option',
          optionId,
          language: activeLang,
        });

        // Commit audio lên S3 và lưu vào DB
        const result = await commitQuestionVoiceTtsJob({
          jobId,
          questionId,
          targetType: 'option',
          optionId,
          language: activeLang,
        });

        // Cập nhật audioKey vào form theo ngôn ngữ hiện tại
        formMethods.setValue(
          `translations.${activeLang}.answers.${optionIndex}.audioKey`,
          result.audioKey,
          { shouldDirty: true },
        );

        // Lưu URL nghe thử vào preview state theo key riêng: lang_option_index
        setAudioPreviewState((prev) => ({
          ...prev,
          [`${activeLang}_option_${optionIndex}`]: { audioKey: result.audioKey, audioUrl: result.audioUrl },
        }));

        toast.success(`Đã tạo giọng đọc cho đáp án ${String.fromCharCode(65 + optionIndex)}.`);
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : `Lỗi khi tạo giọng đọc cho đáp án ${String.fromCharCode(65 + optionIndex)}.`);
      } finally {
        setIsGeneratingOptionVoiceById((prev) => ({ ...prev, [optionIndex]: false }));
      }
    },
    handleTTSUpload: async () => {
      toast.info('Tính năng tải file âm thanh đang được nâng cấp. Vui lòng thử lại sau.');
    },
    handleTTSOptionUpload: async (_optionIndex: number) => {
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
              <Tabs 
                type="card" 
                activeKey={activeLang} 
                onChange={setActiveLang}
                items={SUPPORTED_LANGUAGES.map(lang => ({
                  key: lang.code,
                  label: lang.label,
                  children: (
                    <Flex vertical gap={24} style={{ marginTop: 16 }}>
                      <QuestionContentSection langCode={lang.code} />
                      {questionType === 'multiple-choice' && (
                        <QuestionOptionsSection langCode={lang.code} />
                      )}
                    </Flex>
                  )
                }))}
              />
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
            question={showPreview ? formMethods.getValues() as QuestionDynamicValue : null}
            onClose={() => setShowPreview(false)} 
          />
        </Form>
      </FormProvider>
    </QuestionFormContext.Provider>
  );
};

export default QuestionForm;
