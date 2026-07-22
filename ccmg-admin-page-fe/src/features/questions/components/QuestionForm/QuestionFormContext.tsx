import React, { createContext, useContext } from 'react';
import type { QuestionDynamicValue, QuestionRecord } from '../../types';

export interface QuestionFormContextType {
  // Language State
  activeLang: string;
  setActiveLang: React.Dispatch<React.SetStateAction<string>>;
  draft: QuestionRecord | null;

  // TTS State
  ttsSpeedRate: number;
  setTtsSpeedRate: React.Dispatch<React.SetStateAction<number>>;
  isGeneratingVoice: boolean;
  setIsGeneratingVoice: React.Dispatch<React.SetStateAction<boolean>>;
  isGeneratingOptionVoiceById: Record<string, boolean>;
  setIsGeneratingOptionVoiceById: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  isUploadingQuestionVoice: boolean;
  setIsUploadingQuestionVoice: React.Dispatch<React.SetStateAction<boolean>>;
  isUploadingOptionVoiceById: Record<string, boolean>;
  setIsUploadingOptionVoiceById: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  audioPreviewState: Record<string, { audioKey: string; audioUrl: string }>;
  setAudioPreviewState: React.Dispatch<React.SetStateAction<Record<string, { audioKey: string; audioUrl: string }>>>;

  // Annotation State
  contentAnnotatedTerms: QuestionRecord[];
  setContentAnnotatedTerms: React.Dispatch<React.SetStateAction<QuestionRecord[]>>;
  explanationAnnotatedTerms: QuestionRecord[];
  setExplanationAnnotatedTerms: React.Dispatch<React.SetStateAction<QuestionRecord[]>>;
  optionAnnotatedTerms: Record<string, QuestionRecord[]>;
  setOptionAnnotatedTerms: React.Dispatch<React.SetStateAction<Record<string, QuestionRecord[]>>>;
  
  // Dictionary Panel State
  dictionaryPanelState: QuestionRecord;
  setDictionaryPanelState: React.Dispatch<React.SetStateAction<QuestionRecord>>;
  selectedDictionaryRange: QuestionRecord;
  setSelectedDictionaryRange: React.Dispatch<React.SetStateAction<QuestionRecord>>;
  isDictionaryModalOpen: boolean;
  setIsDictionaryModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  dictionaryDefinitionMap: Record<string, string>;
  
  // Handlers
  handleTTSGenerate: () => Promise<void>;
  handleTTSOptionGenerate: (optionIndex: number) => Promise<void>;
  handleTTSUpload: () => Promise<void>;
  handleTTSOptionUpload: (optionIndex: number) => Promise<void>;
  handleQuestionContentSelection: (event: React.SyntheticEvent<HTMLElement>) => void;
  handleExplanationSelection: (event: React.SyntheticEvent<HTMLElement>) => void;
  handleAnnotationTermClick: (payload: QuestionDynamicValue, field: string, optionIndex?: number | null) => void;
  contentError: string;
  
  // Meta
  isEditing: boolean;
  isSaving: boolean;
  hasBusinessChanges: boolean;
  onSave: () => void;
  onCancel: () => void;
  examHistoryUsage: QuestionRecord | null;
  isExamHistoryUsageLoading: boolean;
  onSyncExamHistories: () => void;
  isSyncingExamHistories: boolean;
  canSyncExamHistories: boolean;
  syncExamHistoryTooltip: string;
  onPreview: () => void;
}

export const QuestionFormContext = createContext<QuestionFormContextType | null>(null);

export const useQuestionFormContext = () => {
  const context = useContext(QuestionFormContext);
  if (!context) {
    throw new Error('useQuestionFormContext must be used within QuestionFormProvider');
  }
  return context;
};
