// Trang wrapper cho form tạo/chỉnh sửa câu hỏi
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import QuestionForm from './QuestionForm';
import useQuestionState from '../../../../hooks/useQuestionState';
import {
    createOrUpdateQuestion,
    getQuestionById,
} from '../../../../services/questionApi';

const QuestionFormPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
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
        queryKey: [QUERY_KEYS.QUESTION_DETAIL, questionId],
        queryFn: async () => {
            if (!questionId) return null;

            const hintCategory = location.state?.category;
            const hintType = location.state?.type;

            if (hintType === 'essay') {
                const essayQuestion = await getQuestionById(questionId, hintCategory, 'essay').catch(() => null);
                if (essayQuestion) return essayQuestion;
            } else if (hintCategory) {
                const hintedQuestion = await getQuestionById(questionId, hintCategory, 'multiple-choice').catch(() => null);
                if (hintedQuestion) return hintedQuestion;
            }

            const [coSoQuestion, chuyenMonQuestion] = await Promise.all([
                getQuestionById(questionId, 'CO_SO', 'multiple-choice').catch(() => null),
                getQuestionById(questionId, 'CHUYEN_MON', 'multiple-choice').catch(() => null),
            ]);

            if (coSoQuestion) return coSoQuestion;
            if (chuyenMonQuestion) return chuyenMonQuestion;

            const essayQuestion = await getQuestionById(questionId, undefined, 'essay').catch(() => null);
            if (essayQuestion) return essayQuestion;

            throw new Error('Question not found');
        },
        enabled: isEditing,
        refetchOnWindowFocus: false,
        refetchOnMount: 'always',
        staleTime: 0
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
            const result = await createOrUpdateQuestion(question);

            if (result?.queued) {
                toast.success(result.message || 'Đã gửi yêu cầu chờ duyệt.');
            } else {
                toast.success(isEditing ? 'Đã cập nhật câu hỏi.' : 'Đã tạo câu hỏi mới.');
                invalidate([QUERY_KEYS.QUESTIONS]);
                invalidate([QUERY_KEYS.ESSAYS]);
                if (isEditing && questionId) {
                    invalidate([QUERY_KEYS.QUESTION_DETAIL, questionId]);
                }
            }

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
