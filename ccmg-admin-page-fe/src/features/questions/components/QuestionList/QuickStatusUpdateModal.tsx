import React, { useEffect, useMemo, useState } from 'react';
import QuickBulkUpdateModal from './QuickBulkUpdateModal';
import { QUESTION_STATUS_OPTIONS } from '../../constants';
import type { BulkStatusPayload } from '../../types';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';

type QuickStatusUpdateModalProps = {
    isOpen?: boolean;
    questions?: QuestionListItemModel[];
    isSubmitting?: boolean;
    onClose: () => void;
    onSubmit: (payload: BulkStatusPayload) => void | Promise<void>;
};

const DEFAULT_STATUS = 'active';

const normalizeStatusValue = (value: unknown, validStatusSet: Set<string>) => {
    const normalized = String(value || '').trim();
    return validStatusSet.has(normalized) ? normalized : null;
};

// Modal cập nhật nhanh trạng thái dùng chung luồng chọn nhiều với cập nhật chuyên đề.
const QuickStatusUpdateModal = ({
    isOpen = false,
    questions = [],
    isSubmitting = false,
    onClose,
    onSubmit,
}: QuickStatusUpdateModalProps) => {
    const [status, setStatus] = useState<string | ''>(DEFAULT_STATUS);
    const validStatusSet = useMemo(
        () => new Set(QUESTION_STATUS_OPTIONS.map((item) => item.value)),
        []
    );

    useEffect(() => {
        if (!isOpen) {
            // Reset về trạng thái mặc định để thao tác kế tiếp có giá trị hợp lệ ngay từ đầu.
            setStatus(DEFAULT_STATUS);
        }
    }, [isOpen]);

    const formatStatusLabel = (value: unknown) => {
        const normalizedStatus = normalizeStatusValue(value, validStatusSet);
        const matched = QUESTION_STATUS_OPTIONS.find((item) => item.value === normalizedStatus);
        return matched?.label || 'Active';
    };

    const handleSubmit = async (questionIds: string[], value: string | '') => {
        const normalizedStatus = normalizeStatusValue(value, validStatusSet);
        if (!normalizedStatus) return;

        await onSubmit({
            questionIds,
            status: normalizedStatus,
        });
    };

    return (
        <QuickBulkUpdateModal<string>
            isOpen={isOpen}
            title="Cập nhật nhanh trạng thái"
            description="Chọn các câu hỏi trắc nghiệm cần cập nhật và gán lại trạng thái đồng loạt."
            questions={questions}
            isSubmitting={isSubmitting}
            selectPlaceholder="Chọn trạng thái mới"
            submitLabel="Cập nhật trạng thái"
            value={status}
            options={QUESTION_STATUS_OPTIONS.map((item) => ({
                label: item.label,
                value: item.value,
            }))}
            isValueValid={(value) => normalizeStatusValue(value, validStatusSet) !== null}
            getCurrentMeta={(question) => formatStatusLabel(question?.status)}
            onValueChange={setStatus}
            onClose={onClose}
            onSubmit={handleSubmit}
        />
    );
};

export default QuickStatusUpdateModal;
