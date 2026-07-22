// Trang quản lý danh sách câu hỏi - wrapper cho QuestionList
import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'react-toastify';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import QuestionList from './QuestionList';
import {
    bulkDeleteMultipleChoiceQuestions,
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    checkQuestionUsage,
    deleteQuestion,
    listEssayQuestions,
    listQuestionFirstPageByCategory,
    listQuestionRemainingPagesByCategory,
} from 'features/questions/api/questionApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import RouteLoading from '../../../../components/common/RouteLoading';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';
import type {
    BulkDeleteByTopicPayload,
    BulkStatusPayload,
    BulkTopicPayload,
} from '../../types';

type QuestionItem = QuestionListItemModel & {
    id: string;
};

type DeleteModalState = {
    isOpen: boolean;
    question: QuestionItem | null;
};

type WarningModalState = {
    isOpen: boolean;
    exams: string[];
    questionName?: string;
};

type BulkDeleteByTopicState = {
    isOpen: boolean;
    topicNumber: number | null;
    questionIds: string[];
};

type QuestionPageData = {
    items: QuestionItem[];
    total: number;
    totalPages: number;
};

const QUESTION_CATEGORY_VALUES = ['CO_SO', 'CHUYEN_MON'] as const;
type QuestionCategory = typeof QUESTION_CATEGORY_VALUES[number];
const AUDIO_FIELD_NAMES = ['audioKey', 'audioUrl', 'voiceUrl', 'audioPresignedUrl'] as const;

const normalizeQuestionId = (value: unknown): string => String(value || '').trim();

const hasAudioValue = (value: unknown): boolean => String(value || '').trim().length > 0;

const countAudioFields = (source: Record<string, unknown> | null | undefined): number => (
    AUDIO_FIELD_NAMES.reduce((total, fieldName) => (
        total + (hasAudioValue(source?.[fieldName]) ? 1 : 0)
    ), 0)
);

const countQuestionAudioFields = (question: QuestionListItemModel): number => {
    let count = countAudioFields(question);
    const translations = question?.translations || {};

    Object.values(translations).forEach((translation) => {
        count += countAudioFields(translation as Record<string, unknown>);

        const answers = Array.isArray(translation?.answers) ? translation.answers : [];
        answers.forEach((answer) => {
            count += countAudioFields(answer as Record<string, unknown>);
        });
    });

    return count;
};

const getQuestionTime = (question: QuestionListItemModel): number => {
    const timestamp = new Date(String(question?.updatedAt || question?.createdAt || '')).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
};

const pickPreferredQuestion = <T extends QuestionListItemModel>(
    currentQuestion: T,
    nextQuestion: T
): T => {
    const currentTime = getQuestionTime(currentQuestion);
    const nextTime = getQuestionTime(nextQuestion);

    if (nextTime > currentTime) return nextQuestion;
    if (nextTime < currentTime) return currentQuestion;

    return countQuestionAudioFields(nextQuestion) >= countQuestionAudioFields(currentQuestion)
        ? nextQuestion
        : currentQuestion;
};

const dedupeQuestionsById = (questions: QuestionListItemModel[]): QuestionItem[] => {
    const questionMap = new Map<string, QuestionItem>();

    questions.forEach((question) => {
        const questionId = normalizeQuestionId(question?.id);
        if (!questionId) return;
        const normalizedQuestion: QuestionItem = {
            ...question,
            id: questionId,
        };

        const currentQuestion = questionMap.get(questionId);
        questionMap.set(
            questionId,
            currentQuestion ? pickPreferredQuestion(currentQuestion, normalizedQuestion) : normalizedQuestion
        );
    });

    return Array.from(questionMap.values());
};

// Đọc category theo contract hiện tại để các thao tác chi tiết luôn gọi đúng route backend.
const resolveQuestionCategory = (question: QuestionListItemModel): QuestionCategory | null => {
    const category = String(question?.category || '').trim();
    return (QUESTION_CATEGORY_VALUES as readonly string[]).includes(category)
        ? category as QuestionCategory
        : null;
};

type BulkApprovalSummaryInput = {
    mode?: unknown;
    requestId?: unknown;
    summary?: Record<string, unknown> | null;
};

const getErrorMessage = (error: unknown, fallbackMessage: string) => (
    error instanceof Error && error.message ? error.message : fallbackMessage
);

const normalizeBulkApprovalSummary = (data: BulkApprovalSummaryInput | null | undefined, fallbackTargetCount = 0) => {
    const mode = String(data?.mode || '').trim().toLowerCase();
    const hasApprovalRequest = mode === 'approval' || Boolean(data?.requestId);
    const rawSummary = data?.summary && typeof data.summary === 'object' ? data.summary : {};

    if (!hasApprovalRequest) return rawSummary;

    return {
        ...rawSummary,
        queued: Number(rawSummary.queued ?? fallbackTargetCount),
        requestCount: Number(rawSummary.requestCount ?? 1),
        failed: Number(rawSummary.failed ?? 0),
        skipped: Number(rawSummary.skipped ?? 0),
    };
};

const QuestionListPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const queryClient = useQueryClient();
    const { refresh, invalidate } = useAppRefresh();
    const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
    const [deleteModal, setDeleteModal] = useState<DeleteModalState>({ isOpen: false, question: null });
    const [warningModal, setWarningModal] = useState<WarningModalState>({ isOpen: false, exams: [] });
    const [isDeleting, setIsDeleting] = useState(false);
    const [bulkDeleteByTopicModal, setBulkDeleteByTopicModal] = useState<BulkDeleteByTopicState>({
        isOpen: false,
        topicNumber: null,
        questionIds: [],
    });
    const [isBulkDeletingByTopic, setIsBulkDeletingByTopic] = useState(false);

    // Lấy page đầu Cơ sở để giao diện có dữ liệu hiển thị sớm.
    const {
        data: coSoFirstPage,
        isLoading: isLoadingCoSoFirstPage,
        isFetching: isFetchingCoSoFirstPage,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CO_SO', 'first-page'],
        queryFn: () => listQuestionFirstPageByCategory('CO_SO'),
        refetchOnMount: 'always',
        staleTime: 0,
    });

    // Tải các page Cơ sở còn lại ở nền sau khi page đầu đã có meta tổng trang.
    const {
        data: coSoRemainingQuestions = [],
        isFetching: isFetchingCoSoRemaining,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CO_SO', 'remaining-pages', coSoFirstPage?.totalPages || 1],
        queryFn: () => listQuestionRemainingPagesByCategory('CO_SO', coSoFirstPage?.totalPages || 1),
        enabled: Number(coSoFirstPage?.totalPages || 1) > 1,
        refetchOnMount: 'always',
        staleTime: 0,
    });

    // Lấy page đầu Chuyên môn để tránh chờ toàn bộ ngân hàng câu hỏi.
    const {
        data: chuyenMonFirstPage,
        isLoading: isLoadingChuyenMonFirstPage,
        isFetching: isFetchingChuyenMonFirstPage,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CHUYEN_MON', 'first-page'],
        queryFn: () => listQuestionFirstPageByCategory('CHUYEN_MON'),
        refetchOnMount: 'always',
        staleTime: 0,
    });

    // Tải các page Chuyên môn còn lại ở nền để bộ lọc đầy đủ dần mà không chặn render ban đầu.
    const {
        data: chuyenMonRemainingQuestions = [],
        isFetching: isFetchingChuyenMonRemaining,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CHUYEN_MON', 'remaining-pages', chuyenMonFirstPage?.totalPages || 1],
        queryFn: () => listQuestionRemainingPagesByCategory('CHUYEN_MON', chuyenMonFirstPage?.totalPages || 1),
        enabled: Number(chuyenMonFirstPage?.totalPages || 1) > 1,
        refetchOnMount: 'always',
        staleTime: 0,
    });

    // Lấy câu hỏi tự luận
    const {
        data: essayQuestions = [],
        isLoading: isLoadingEssay,
        isFetching: isFetchingEssay,
    } = useQuery({
        queryKey: [QUERY_KEYS.ESSAYS],
        queryFn: () => listEssayQuestions(),
        refetchOnMount: 'always',
        staleTime: 0,
    });

    const coSoQuestions = useMemo(() => (
        [...((coSoFirstPage as QuestionPageData | undefined)?.items || []), ...coSoRemainingQuestions]
    ), [coSoFirstPage, coSoRemainingQuestions]);
    const chuyenMonQuestions = useMemo(() => ([
        ...((chuyenMonFirstPage as QuestionPageData | undefined)?.items || []),
        ...chuyenMonRemainingQuestions,
    ]), [chuyenMonFirstPage, chuyenMonRemainingQuestions]);

    // Gộp tất cả câu hỏi theo dữ liệu đã có; page nền hoàn tất tới đâu UI cập nhật tới đó.
    const allQuestions = useMemo(() => (
        dedupeQuestionsById([...coSoQuestions, ...chuyenMonQuestions, ...essayQuestions])
    ), [coSoQuestions, chuyenMonQuestions, essayQuestions]);
    const isLoading = allQuestions.length === 0 && (
        isLoadingCoSoFirstPage
        || isLoadingChuyenMonFirstPage
        || isLoadingEssay
    );
    const isRefreshing = (
        isFetchingCoSoFirstPage
        || isFetchingCoSoRemaining
        || isFetchingChuyenMonFirstPage
        || isFetchingChuyenMonRemaining
        || isFetchingEssay
    );

    // Chuẩn hóa danh sách bộ đề đang dùng câu hỏi để UI chỉ render chuỗi an toàn.
    const normalizeUsageExamNames = (exams: unknown[]) => (
        (Array.isArray(exams) ? exams : [])
            .map((exam) => {
                if (typeof exam === 'string') return exam;
                if (exam && typeof exam === 'object') {
                    const source = exam as { name?: unknown; title?: unknown; examName?: unknown; id?: unknown };
                    return String(source.name || source.title || source.examName || source.id || '').trim();
                }
                return String(exam || '').trim();
            })
            .filter(Boolean)
    );

    const handleEdit = (question: QuestionListItemModel) => {
        if (!question?.id) return;
        const category = resolveQuestionCategory(question);
        if (!category) {
            toast.error('Danh mục câu hỏi không hợp lệ.');
            return;
        }

        const questionListPath = `/questions${location.search || ''}`;

        navigate(`/questions/${question.id}/edit${location.search || ''}`, {
            state: {
                category,
                type: question.type,
                returnTo: questionListPath,
            },
        });
    };

    // Mở modal xác nhận xóa (có kiểm tra usage)
    const handleDelete = async (questionId: string) => {
        const question = allQuestions.find((q) => q.id === questionId);
        if (!question) return;
        const category = resolveQuestionCategory(question);
        if (!category) {
            toast.error('Danh mục câu hỏi không hợp lệ.');
            return;
        }

        // Kiểm tra việc sử dụng trước khi mở modal xóa
        setBusyQuestionId(questionId);
        try {
            const response = await checkQuestionUsage(category, question.id, question.type);

            if (response.data?.isUsed) {
                // Hiển thị cảnh báo
                setWarningModal({
                    isOpen: true,
                    exams: normalizeUsageExamNames(response.data.exams || []),
                    questionName: question.translations?.vi?.content || '',
                });
            } else {
                // An toàn để xóa
                setDeleteModal({ isOpen: true, question });
            }
        } catch (error) {
            console.error('Check usage error:', error);
            setDeleteModal({ isOpen: true, question });
        } finally {
            setBusyQuestionId(null);
        }
    };

    // Xác nhận xóa
    const onConfirmDelete = async () => {
        const { question } = deleteModal;
        if (!question) return;
        const category = resolveQuestionCategory(question);
        if (!category) {
            toast.error('Danh mục câu hỏi không hợp lệ.');
            setDeleteModal({ isOpen: false, question: null });
            return;
        }

        setIsDeleting(true);
        try {
            const result = await deleteQuestion(category, question.id, question.type);

            if (result?.queued) {
                toast.success(result.message || 'Đã gửi yêu cầu xóa cho admin duyệt.');
                // Request DELETE đang chờ duyệt cũng làm thay đổi trạng thái staging, cần refetch danh sách ngay.
                await Promise.all([
                    invalidate([QUERY_KEYS.QUESTIONS]),
                    invalidate([QUERY_KEYS.ESSAYS]),
                    invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
                ]);
            } else {
                await Promise.all([
                    queryClient.removeQueries({ queryKey: [QUERY_KEYS.QUESTION_DETAIL, question.id] }),
                    invalidate([QUERY_KEYS.QUESTIONS]),
                    invalidate([QUERY_KEYS.ESSAYS]),
                ]);

                toast.success('Đã xóa câu hỏi thành công');
            }
            setDeleteModal({ isOpen: false, question: null });
        } catch (error) {
            console.error('Delete error:', error);
            toast.error(getErrorMessage(error, 'Không thể xóa câu hỏi'));
            setDeleteModal({ isOpen: false, question: null });
        } finally {
            setIsDeleting(false);
        }
    };

    // Refresh question list
    const handleRefresh = async () => {
        await Promise.all([
            refresh([QUERY_KEYS.QUESTIONS], false),
            invalidate([QUERY_KEYS.ESSAYS]),
            invalidate([QUERY_KEYS.QUESTION_DETAIL]),
        ]);
        await Promise.all([
            queryClient.refetchQueries({ queryKey: [QUERY_KEYS.QUESTIONS], type: 'active' }),
            queryClient.refetchQueries({ queryKey: [QUERY_KEYS.ESSAYS], type: 'active' }),
            queryClient.refetchQueries({ queryKey: [QUERY_KEYS.QUESTION_DETAIL], type: 'active' }),
        ]);
    };

    const handleBulkUpdateTopic = async ({ questionIds, topicNumber }: BulkTopicPayload) => {
        const payload = await bulkUpdateQuestionTopicNumber(questionIds, topicNumber);
        const data = payload?.data || payload;
        // Response approval trả request trực tiếp nên cần quy đổi về summary để toast hiển thị đúng số câu.
        const summary = normalizeBulkApprovalSummary(data, Array.isArray(questionIds) ? questionIds.length : 0);
        const queuedCount = Number(summary.queued || 0);
        const requestCount = Number(summary.requestCount || 0);
        const updatedCount = Number(summary.updated || 0);
        const skippedCount = Number(summary.skipped || 0);
        const failedCount = Number(summary.failed || 0);

        if (queuedCount > 0) {
            toast.success(
                `Đã gửi ${requestCount || 1} request duyệt nhóm cho ${queuedCount} câu. Bỏ qua ${skippedCount}, lỗi ${failedCount}.`
            );
            invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
        } else {
            toast.success(
                `Đã cập nhật ${updatedCount} câu. Bỏ qua ${skippedCount}, lỗi ${failedCount}.`
            );
        }

        invalidate([QUERY_KEYS.QUESTIONS]);
        return data;
    };

    const handleBulkUpdateStatus = async ({ questionIds, status }: BulkStatusPayload) => {
        const payload = await bulkUpdateQuestionStatus(questionIds, status);
        const data = payload?.data || payload;
        // Response approval không có summary job, số câu gửi duyệt được lấy từ danh sách đã chọn.
        const summary = normalizeBulkApprovalSummary(data, Array.isArray(questionIds) ? questionIds.length : 0);
        const queuedCount = Number(summary.queued || 0);
        const requestCount = Number(summary.requestCount || 0);
        const updatedCount = Number(summary.updated || 0);
        const skippedCount = Number(summary.skipped || 0);
        const failedCount = Number(summary.failed || 0);

        if (queuedCount > 0) {
            toast.success(
                `Đã gửi ${requestCount || 1} request duyệt nhóm cho ${queuedCount} câu. Bỏ qua ${skippedCount}, lỗi ${failedCount}.`
            );
            invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
        } else {
            toast.success(
                `Đã cập nhật ${updatedCount} câu. Bỏ qua ${skippedCount}, lỗi ${failedCount}.`
            );
        }

        invalidate([QUERY_KEYS.QUESTIONS]);
        return data;
    };

    const handleOpenBulkDeleteByTopic = ({ topicNumber, questionIds = [] }: BulkDeleteByTopicPayload) => {
        const normalizedQuestionIds = Array.isArray(questionIds)
            ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
            : [];
        if (!Number.isInteger(Number(topicNumber)) || normalizedQuestionIds.length === 0) {
            return;
        }

        setBulkDeleteByTopicModal({
            isOpen: true,
            topicNumber: Number(topicNumber),
            questionIds: normalizedQuestionIds,
        });
    };

    const handleConfirmBulkDeleteByTopic = async () => {
        const topicNumber = Number(bulkDeleteByTopicModal.topicNumber);
        const questionIds = Array.isArray(bulkDeleteByTopicModal.questionIds)
            ? bulkDeleteByTopicModal.questionIds
            : [];
        if (!Number.isInteger(topicNumber) || questionIds.length === 0) {
            setBulkDeleteByTopicModal({ isOpen: false, topicNumber: null, questionIds: [] });
            return;
        }

        setIsBulkDeletingByTopic(true);
        try {
            // API backend tự gom thành 1 request duyệt nhóm khi module question bật approval.
            const payload = await bulkDeleteMultipleChoiceQuestions(questionIds, topicNumber);
            const data = payload?.data || payload;
            // Xóa bulk qua approval cũng trả request trực tiếp thay vì summary job.
            const summary = normalizeBulkApprovalSummary(data, questionIds.length);
            const queuedCount = Number(summary.queued || 0);
            const deletedCount = Number(summary.deleted || 0);
            const failedCount = Number(summary.failed || 0);
            const requestCount = Number(summary.requestCount || 0);

            if (queuedCount > 0) {
                toast.success(
                    `Đã gửi ${requestCount || 1} request duyệt nhóm xóa chuyên đề ${topicNumber} (${queuedCount} câu). Lỗi ${failedCount}.`
                );
                invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
            } else {
                toast.success(
                    `Đã xóa ${deletedCount} câu thuộc chuyên đề ${topicNumber}. Lỗi ${failedCount}.`
                );
            }

            invalidate([QUERY_KEYS.QUESTIONS]);
        } catch (error) {
            toast.error(getErrorMessage(error, 'Không thể xóa nhanh câu hỏi theo chuyên đề.'));
        } finally {
            setIsBulkDeletingByTopic(false);
            setBulkDeleteByTopicModal({ isOpen: false, topicNumber: null, questionIds: [] });
        }
    };

    if (isLoading) {
        return <RouteLoading label="Đang tải..." fullPage={false} style={{ minHeight: '400px' }} />;
    }

    return (
        <>
            <QuestionList
                questions={allQuestions}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onRefresh={handleRefresh}
                onBulkUpdateTopic={handleBulkUpdateTopic}
                onBulkUpdateStatus={handleBulkUpdateStatus}
                onBulkDeleteByTopic={handleOpenBulkDeleteByTopic}
                busyQuestionId={busyQuestionId}
                isRefreshing={isRefreshing}
            />

            {/* Modal cảnh báo (không thể xóa) */}
            <ConfirmationModal
                isOpen={warningModal.isOpen}
                onClose={() => setWarningModal({ isOpen: false, exams: [] })}
                onConfirm={() => setWarningModal({ isOpen: false, exams: [] })}
                title="Không thể xóa câu hỏi"
                message={
                    <div className="text-start">
                        <p className="mb-2 text-secondary">Câu hỏi này đang được sử dụng trong các bộ đề sau:</p>
                        <ul className="list-unstyled ms-2 mb-3" style={{ maxHeight: '150px', overflowY: 'auto' }}>
                            {warningModal.exams?.map((name, idx) => (
                                <li key={idx} className="mb-1 text-dark">
                                    <span className="me-2 text-muted">{idx + 1}.</span>
                                    <span className="fw-bold">{name}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-danger small fst-italic mt-3 border-top pt-2">
                            * Vui lòng gỡ bỏ câu hỏi khỏi các bộ đề trên trước khi xóa.
                        </p>
                    </div>
                }
                confirmLabel="Đã hiểu"
                isDanger={false}
                showCancel={false}
            />

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, question: null })}
                onConfirm={onConfirmDelete}
                title="Xóa câu hỏi"
                message={`Bạn có chắc chắn muốn xóa câu hỏi này? "${(deleteModal.question?.translations?.vi?.content || '').substring(0, 100)}${(deleteModal.question?.translations?.vi?.content || '').length > 100 ? '...' : ''}"`}
                confirmLabel="Xác nhận"
                isDanger
                isLoading={isDeleting}
            />

            <ConfirmationModal
                isOpen={bulkDeleteByTopicModal.isOpen}
                onClose={() => setBulkDeleteByTopicModal({ isOpen: false, topicNumber: null, questionIds: [] })}
                onConfirm={handleConfirmBulkDeleteByTopic}
                title="Xóa nhanh theo chuyên đề"
                message={`Xác nhận xóa ${bulkDeleteByTopicModal.questionIds.length} câu hỏi thuộc chuyên đề ${bulkDeleteByTopicModal.topicNumber}?`}
                confirmLabel="Xác nhận xóa"
                isDanger
                isLoading={isBulkDeletingByTopic}
            />
        </>
    );
};

export default QuestionListPage;
