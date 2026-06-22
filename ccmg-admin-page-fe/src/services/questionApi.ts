// API quản lý câu hỏi - trắc nghiệm và tự luận (Đã được refactor)
export * from './question/questionUtils';
export * from './question/questionCoreApi';
export * from './question/questionVoiceApi';
export * from './question/questionBatchApi';
export * from './question/questionImportApi';
export * from './question/questionEssayApi';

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
} from './question/questionCoreApi';
import {
    listEssayQuestions,
} from './question/questionEssayApi';
import {
    uploadQuestionVoiceFile,
} from './question/questionVoiceApi';
import {
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    bulkDeleteMultipleChoiceQuestions,
    syncQuestionExamHistories,
} from './question/questionBatchApi';
import {
    checkBatchExistence,
    importQuestionsFromSpreadsheet,
    confirmQuestionsImport,
    downloadQuestionImportTemplate,
    downloadAllQuestionsExport,
} from './question/questionImportApi';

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

