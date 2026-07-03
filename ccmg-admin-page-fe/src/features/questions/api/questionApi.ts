// API quản lý câu hỏi - trắc nghiệm và tự luận (Đã được refactor)
export * from './questionUtils';
export * from './questionCoreApi';
export * from './questionVoiceApi';
export * from './questionBatchApi';
export * from './questionImportApi';
export * from './questionEssayApi';

import {
    listQuestionsByCategory,
    listQuestionFirstPageByCategory,
    listQuestionRemainingPagesByCategory,
    getQuestionById,
    createOrUpdateQuestion,
    deleteQuestion,
    checkDuplicate,
    checkQuestionUsage,
    getQuestionExamHistoryUsage,
} from './questionCoreApi';
import {
    listEssayQuestions,
} from './questionEssayApi';
import {
    uploadQuestionVoiceFile,
} from './questionVoiceApi';
import {
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    bulkDeleteMultipleChoiceQuestions,
    syncQuestionExamHistories,
} from './questionBatchApi';
import {
    checkBatchExistence,
    importQuestionsFromSpreadsheet,
    confirmQuestionsImport,
    downloadQuestionImportTemplate,
    downloadAllQuestionsExport,
} from './questionImportApi';

export default {
    listQuestionsByCategory,
    listQuestionFirstPageByCategory,
    listQuestionRemainingPagesByCategory,
    listEssayQuestions,
    getQuestionById,
    createOrUpdateQuestion,
    deleteQuestion,
    checkDuplicate,
    checkBatchExistence,
    uploadQuestionVoiceFile,
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    bulkDeleteMultipleChoiceQuestions,
    importQuestionsFromSpreadsheet,
    confirmQuestionsImport,
    checkQuestionUsage,
    getQuestionExamHistoryUsage,
    syncQuestionExamHistories,
    downloadQuestionImportTemplate,
    downloadAllQuestionsExport,
};

