import React, { useEffect, useState } from 'react';
import QuickBulkUpdateModal from './QuickBulkUpdateModal';
import { QUESTION_TOPICS } from '../../constants';
import type { BulkTopicPayload } from '../../types';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';

type QuickTopicUpdateModalProps = {
    isOpen?: boolean;
    questions?: QuestionListItemModel[];
    isSubmitting?: boolean;
    onClose: () => void;
    onSubmit: (payload: BulkTopicPayload) => void | Promise<void>;
};

const normalizeTopicNumber = (value: unknown) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) return null;
    return parsed;
};

const formatTopicNumber = (value: unknown) => {
    const parsed = normalizeTopicNumber(value);
    if (parsed === null) return 'Chưa gán chuyên đề';
    return `Chuyên đề ${parsed}`;
};

// Modal cập nhật nhanh chuyên đề chỉ khai báo logic nghiệp vụ riêng, phần chọn nhiều dùng chung.
const QuickTopicUpdateModal = ({
    isOpen = false,
    questions = [],
    isSubmitting = false,
    onClose,
    onSubmit,
}: QuickTopicUpdateModalProps) => {
    const [topicNumber, setTopicNumber] = useState<number | ''>('');

    useEffect(() => {
        if (!isOpen) {
            // Reset chuyên đề khi đóng modal để lần mở tiếp theo không gửi nhầm giá trị cũ.
            setTopicNumber('');
        }
    }, [isOpen]);

    const handleSubmit = async (questionIds: string[], value: number | '') => {
        const normalizedTopic = normalizeTopicNumber(value);
        if (normalizedTopic === null) return;

        await onSubmit({
            questionIds,
            topicNumber: normalizedTopic,
        });
    };

    return (
        <QuickBulkUpdateModal<number>
            isOpen={isOpen}
            title="Cập nhật nhanh chuyên đề"
            description="Chọn các câu hỏi trắc nghiệm cần cập nhật và gán lại chuyên đề đồng loạt."
            questions={questions}
            isSubmitting={isSubmitting}
            selectPlaceholder="Chọn chuyên đề mới"
            submitLabel="Cập nhật chuyên đề"
            value={topicNumber}
            options={QUESTION_TOPICS.map((item) => ({
                label: item.label,
                value: item.value,
            }))}
            isValueValid={(value) => normalizeTopicNumber(value) !== null}
            getCurrentMeta={(question) => formatTopicNumber(question?.topicNumber)}
            onValueChange={setTopicNumber}
            onClose={onClose}
            onSubmit={handleSubmit}
        />
    );
};

export default QuickTopicUpdateModal;
