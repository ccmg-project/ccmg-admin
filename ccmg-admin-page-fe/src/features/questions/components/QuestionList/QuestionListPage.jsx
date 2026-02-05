// Trang quản lý danh sách câu hỏi - wrapper cho QuestionList
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import QuestionList from './QuestionList';
import {
    listQuestionsByCategory,
    listEssayQuestions,
    deleteQuestion,
} from '../../../../services/questionApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';

const QuestionListPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [busyQuestionId, setBusyQuestionId] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, question: null });
    const [isDeleting, setIsDeleting] = useState(false);

    // Lấy câu hỏi trắc nghiệm Cơ sở
    const { data: coSoQuestions = [], isLoading: isLoadingCoSo } = useQuery({
        queryKey: ['questions', 'co-so'],
        queryFn: () => listQuestionsByCategory('co-so'),
    });

    // Lấy câu hỏi trắc nghiệm Chuyên môn
    const { data: chuyenMonQuestions = [], isLoading: isLoadingChuyenMon } = useQuery({
        queryKey: ['questions', 'chuyen-mon'],
        queryFn: () => listQuestionsByCategory('chuyen-mon'),
    });

    // Lấy câu hỏi tự luận
    const { data: essayQuestions = [], isLoading: isLoadingEssay } = useQuery({
        queryKey: ['essays'],
        queryFn: listEssayQuestions,
    });

    // Gộp tất cả câu hỏi
    const allQuestions = [...coSoQuestions, ...chuyenMonQuestions, ...essayQuestions];
    const isLoading = isLoadingCoSo || isLoadingChuyenMon || isLoadingEssay;

    const handleEdit = (questionId) => {
        navigate(`/questions/${questionId}/edit`);
    };

    // Mở modal xác nhận xóa
    const handleDelete = (questionId) => {
        const question = allQuestions.find((q) => q.id === questionId);
        if (!question) {
            toast.error('Không tìm thấy câu hỏi');
            return;
        }
        setDeleteModal({ isOpen: true, question });
    };

    // Xác nhận xóa
    const onConfirmDelete = async () => {
        const { question } = deleteModal;
        if (!question) return;

        setIsDeleting(true);
        try {
            const category = question.type === 'essay' ? question.category : (question.group || question.category);
            await deleteQuestion(category, question.id, question.type);

            // Refresh lại danh sách
            if (question.type === 'essay') {
                queryClient.invalidateQueries({ queryKey: ['essays'] });
            } else {
                queryClient.invalidateQueries({ queryKey: ['questions', category] });
            }

            toast.success('Đã xóa câu hỏi thành công');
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
        await queryClient.invalidateQueries({ queryKey: ['questions'] });
        await queryClient.invalidateQueries({ queryKey: ['essays'] });
        toast.info('Đã làm mới danh sách');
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
                busyQuestionId={busyQuestionId}
                isRefreshing={isLoading}
            />
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, question: null })}
                onConfirm={onConfirmDelete}
                title="Xóa câu hỏi"
                message={`Bạn có chắc chắn muốn xóa câu hỏi này? "${deleteModal.question?.content?.substring(0, 100)}${deleteModal.question?.content?.length > 100 ? '...' : ''}"`}
                confirmLabel="Xóa ngay"
                isDanger={true}
                isLoading={isDeleting}
            />
        </>
    );
};

export default QuestionListPage;
