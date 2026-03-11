// Trang wrapper cho form tạo/chỉnh sửa câu hỏi
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import QuestionForm from './QuestionForm';
import useQuestionState from '../../../../hooks/useQuestionState';
import {
    createOrUpdateQuestion,
    listQuestionsByCategory,
    listEssayQuestions,
} from '../../../../services/questionApi';

const QuestionFormPage = () => {
    const navigate = useNavigate();
    const { id: questionId } = useParams();
    const isEditing = Boolean(questionId);

    // State quản lý draft
    const {
        state: { draft },
        dispatch,
        helpers,
    } = useQuestionState();

    const { invalidate } = useAppRefresh();
    const [isSaving, setSaving] = useState(false);

    // Load câu hỏi khi chỉnh sửa
    const { data: questionData, isLoading, isError } = useQuery({
        queryKey: ['question', questionId],
        queryFn: async () => {
            if (!questionId) return null;

            if (!questionId) return null;
            const [coSo, chuyenMon, essays] = await Promise.all([
                listQuestionsByCategory('CO_SO'),
                listQuestionsByCategory('CHUYEN_MON'),
                listEssayQuestions()
            ]);
            const allQuestions = [...coSo, ...chuyenMon, ...essays];
            const target = allQuestions.find((q) => q.id === questionId);

            if (!target) {
                throw new Error('Question not found');
            }
            return target;
        },
        enabled: isEditing,
        refetchOnWindowFocus: false,
        staleTime: 5 * 60 * 1000
    });

    // Đổ dữ liệu vào draft khi load xong
    useEffect(() => {
        if (questionData) {
            dispatch({ type: 'START_EDIT', payload: questionData });
        }
    }, [questionData, dispatch]);

    // Xử lý lỗi không tìm thấy câu hỏi
    useEffect(() => {
        if (isError) {
            toast.error('Không tìm thấy câu hỏi.');
            navigate('/questions');
        }
    }, [isError, navigate]);

    // Reset draft khi tạo mới
    useEffect(() => {
        if (!isEditing) {
            dispatch({ type: 'RESET_DRAFT' });
        }
    }, [isEditing, dispatch]);

    // Lưu câu hỏi
    const handleSave = async (question, { setError, resetForm }) => {
        setSaving(true);
        try {
            await createOrUpdateQuestion(question);
            toast.success(isEditing ? 'Đã cập nhật câu hỏi.' : 'Đã tạo câu hỏi mới.');
            invalidate([QUERY_KEYS.QUESTIONS]);
            invalidate([QUERY_KEYS.ESSAYS]);

            if (isEditing) {
                navigate('/questions');
            } else {
                if (resetForm) resetForm();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } catch (error) {
            console.error("Save error:", error);

            // Xử lý lỗi validation từ server
            if (error.details && Array.isArray(error.details) && setError) {
                let hasMappedErrors = false;
                error.details.forEach(detail => {
                    if (detail.path && detail.message) {
                        setError(detail.path, { type: 'manual', message: detail.message });
                        hasMappedErrors = true;
                    }
                });

                if (hasMappedErrors) {
                    toast.error('Vui lòng kiểm tra lại dữ liệu nhập.');
                    return;
                }
            }

            const errorMessage = error.message || 'Có lỗi xảy ra khi lưu câu hỏi.';
            toast.error(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    // Cập nhật draft
    const handleDraftChange = (nextDraft) => {
        dispatch({ type: 'SET_DRAFT', payload: nextDraft });
    };

    // Hủy và quay lại
    const handleCancel = () => {
        dispatch({ type: 'RESET_DRAFT' });
        navigate('/questions');
    };

    if (isLoading) {
        return (
            <div className="d-flex justify-content-center align-items-center py-5">
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Đang tải...</span>
                </div>
            </div>
        );
    }

    return (
        <QuestionForm
            draft={draft}
            isEditing={isEditing}
            onSave={handleSave}
            onDraftChange={handleDraftChange}
            onCancel={handleCancel}
            createEmptyOption={helpers.createEmptyOption}
            isSaving={isSaving}
        />
    );
};

export default QuestionFormPage;
