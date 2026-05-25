// Trang quản lý danh sách câu hỏi - wrapper cho QuestionList
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import QuestionList from './QuestionList';
import {
    listQuestionsByCategory,
    listEssayQuestions,
    deleteQuestion,
    checkQuestionUsage,
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    bulkDeleteMultipleChoiceQuestions,
} from '../../../../services/questionApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';

const QuestionListPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { refresh, invalidate } = useAppRefresh();
    const [busyQuestionId, setBusyQuestionId] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, question: null });
    const [warningModal, setWarningModal] = useState({ isOpen: false, exams: [] });
    const [isDeleting, setIsDeleting] = useState(false);
    const [isCheckingUsage, setIsCheckingUsage] = useState(false);
    const [bulkDeleteByTopicModal, setBulkDeleteByTopicModal] = useState({
        isOpen: false,
        topicNumber: null,
        questionIds: [],
    });
    const [isBulkDeletingByTopic, setIsBulkDeletingByTopic] = useState(false);

    // Lấy câu hỏi trắc nghiệm Cơ sở
    const {
        data: coSoQuestions = [],
        isLoading: isLoadingCoSo,
        isFetching: isFetchingCoSo,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CO_SO'],
        queryFn: () => listQuestionsByCategory('CO_SO'),
    });

    // Lấy câu hỏi trắc nghiệm Chuyên môn
    const {
        data: chuyenMonQuestions = [],
        isLoading: isLoadingChuyenMon,
        isFetching: isFetchingChuyenMon,
    } = useQuery({
        queryKey: [QUERY_KEYS.QUESTIONS, 'CHUYEN_MON'],
        queryFn: () => listQuestionsByCategory('CHUYEN_MON'),
    });

    // Lấy câu hỏi tự luận
    const {
        data: essayQuestions = [],
        isLoading: isLoadingEssay,
        isFetching: isFetchingEssay,
    } = useQuery({
        queryKey: [QUERY_KEYS.ESSAYS],
        queryFn: () => listEssayQuestions(),
    });

    // Gộp tất cả câu hỏi
    const allQuestions = [...coSoQuestions, ...chuyenMonQuestions, ...essayQuestions];
    const isLoading = isLoadingCoSo || isLoadingChuyenMon || isLoadingEssay;
    const isRefreshing = isFetchingCoSo || isFetchingChuyenMon || isFetchingEssay;

    const handleEdit = (question) => {
        if (!question?.id) return;
        navigate(`/questions/${question.id}/edit`, {
            state: {
                category: question.category,
                type: question.type,
            },
        });
    };

    // Mở modal xác nhận xóa (có kiểm tra usage)
    const handleDelete = async (questionId) => {
        const question = allQuestions.find((q) => q.id === questionId);
        if (!question) return;

        // Kiểm tra việc sử dụng trước khi mở modal xóa
        setIsCheckingUsage(true);
        setBusyQuestionId(questionId);
        try {
            const category = question.type === 'essay' ? question.category : (question.group || question.category);
            const response = await checkQuestionUsage(category, question.id, question.type);

            if (response.data?.isUsed) {
                // Hiển thị cảnh báo
                setWarningModal({
                    isOpen: true,
                    exams: response.data.exams || [],
                    questionName: question.content,
                });
            } else {
                // An toàn để xóa
                setDeleteModal({ isOpen: true, question });
            }
        } catch (error) {
            console.error('Check usage error:', error);
            setDeleteModal({ isOpen: true, question });
        } finally {
            setIsCheckingUsage(false);
            setBusyQuestionId(null);
        }
    };

    // Xác nhận xóa
    const onConfirmDelete = async () => {
        const { question } = deleteModal;
        if (!question) return;

        setIsDeleting(true);
        try {
            const category = question.type === 'essay' ? question.category : (question.group || question.category);
            const result = await deleteQuestion(category, question.id, question.type);

            if (result?.queued) {
                toast.success(result.message || 'Đã gửi yêu cầu xóa cho admin duyệt.');
            } else {
                // Refresh lại danh sách
                if (question.type === 'essay') {
                    invalidate([QUERY_KEYS.ESSAYS]);
                } else {
                    invalidate([QUERY_KEYS.QUESTIONS, category]);
                }

                toast.success('Đã xóa câu hỏi thành công');
            }
            setDeleteModal({ isOpen: false, question: null });
        } catch (error) {
            console.error('Delete error:', error);
            toast.error(error.message || 'Không thể xóa câu hỏi');
            setDeleteModal({ isOpen: false, question: null });
        } finally {
            setIsDeleting(false);
        }
    };

    // Làm mới danh sách
    const handleRefresh = async () => {
        await Promise.all([
            refresh([QUERY_KEYS.QUESTIONS], false),
            invalidate([QUERY_KEYS.ESSAYS]),
        ]);
        await Promise.all([
            queryClient.refetchQueries({ queryKey: [QUERY_KEYS.QUESTIONS], type: 'active' }),
            queryClient.refetchQueries({ queryKey: [QUERY_KEYS.ESSAYS], type: 'active' }),
        ]);
    };

    const handleBulkUpdateTopic = async ({ questionIds, topicNumber }) => {
        const payload = await bulkUpdateQuestionTopicNumber(questionIds, topicNumber);
        const data = payload?.data || payload;
        const summary = data?.summary || {};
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

    const handleBulkUpdateStatus = async ({ questionIds, status }) => {
        const payload = await bulkUpdateQuestionStatus(questionIds, status);
        const data = payload?.data || payload;
        const summary = data?.summary || {};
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

    const handleOpenBulkDeleteByTopic = ({ topicNumber, questionIds = [] }) => {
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
            const summary = data?.summary || {};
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
            toast.error(error.message || 'Không thể xóa nhanh câu hỏi theo chuyên đề.');
        } finally {
            setIsBulkDeletingByTopic(false);
            setBulkDeleteByTopicModal({ isOpen: false, topicNumber: null, questionIds: [] });
        }
    };

    if (isLoading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Đang tải...</span>
                </div>
            </div>
        );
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
                message={`Bạn có chắc chắn muốn xóa câu hỏi này? "${deleteModal.question?.content?.substring(0, 100)}${deleteModal.question?.content?.length > 100 ? '...' : ''}"`}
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
