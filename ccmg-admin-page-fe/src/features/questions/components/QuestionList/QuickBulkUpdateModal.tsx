import React, { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Empty, List, Select, Space, Typography, Flex } from 'antd';
import { CheckSquareOutlined, BorderOutlined } from '@ant-design/icons';
import FormModal from '../../../../components/common/FormModal';
import SearchInput from '../../../../components/common/SearchInput';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';

const { Text } = Typography;
const ITEMS_PER_PAGE = 20;

type QuickBulkOption = {
    label: React.ReactNode;
    value: string | number;
};

type QuickBulkUpdateModalProps<Value extends string | number = string | number> = {
    isOpen?: boolean;
    title: string;
    description: string;
    questions?: QuestionListItemModel[];
    isSubmitting?: boolean;
    selectPlaceholder: string;
    submitLabel: string;
    value: Value | '';
    options: QuickBulkOption[];
    isValueValid: (value: Value | '') => boolean;
    getCurrentMeta: (question: QuestionListItemModel) => React.ReactNode;
    onValueChange: (value: Value | '') => void;
    onClose: () => void;
    onSubmit: (questionIds: string[], value: Value) => void | Promise<void>;
};

// Modal nền cho các thao tác bulk cần chọn nhiều câu hỏi và một giá trị cập nhật.
const QuickBulkUpdateModal = <Value extends string | number = string | number>({
    isOpen = false,
    title,
    description,
    questions = [],
    isSubmitting = false,
    selectPlaceholder,
    submitLabel,
    value,
    options,
    isValueValid,
    getCurrentMeta,
    onValueChange,
    onClose,
    onSubmit,
}: QuickBulkUpdateModalProps<Value>) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        if (!isOpen) {
            // Reset state khi modal đóng để lần thao tác kế tiếp không giữ lựa chọn cũ.
            setSearchTerm('');
            setSelectedIds(new Set());
            setCurrentPage(1);
        }
    }, [isOpen]);

    const normalizedSearch = normalizeSpaces(searchTerm).toLowerCase();
    const filteredQuestions = useMemo(() => {
        const sourceList = Array.isArray(questions) ? questions : [];
        if (!normalizedSearch) return sourceList;

        return sourceList.filter((question) => {
            const viContent = question?.translations?.vi?.content || '';
            const content = normalizeSpaces(viContent).toLowerCase();
            return content.includes(normalizedSearch);
        });
    }, [normalizedSearch, questions]);

    useEffect(() => {
        // Khi đổi từ khóa hoặc mở lại modal thì quay về trang đầu để tránh trang trống.
        setCurrentPage(1);
    }, [normalizedSearch, isOpen]);

    const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / ITEMS_PER_PAGE));
    const page = Math.min(currentPage, totalPages);
    const paginatedQuestions = filteredQuestions.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
    const selectedCount = selectedIds.size;
    const isAllFilteredSelected = filteredQuestions.length > 0
        && filteredQuestions.every((question) => selectedIds.has(String(question?.id || '').trim()));

    const handleToggleQuestion = (questionId: string) => {
        const normalizedId = String(questionId || '').trim();
        if (!normalizedId) return;

        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(normalizedId)) {
                next.delete(normalizedId);
            } else {
                next.add(normalizedId);
            }
            return next;
        });
    };

    const handleToggleSelectAllFiltered = () => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (isAllFilteredSelected) {
                filteredQuestions.forEach((question) => {
                    next.delete(String(question?.id || '').trim());
                });
                return next;
            }

            filteredQuestions.forEach((question) => {
                const id = String(question?.id || '').trim();
                if (id) next.add(id);
            });
            return next;
        });
    };

    const handleSubmit = async () => {
        if (selectedCount === 0 || !isValueValid(value)) return;
        await onSubmit(Array.from(selectedIds), value as Value);
    };

    const footer = (
        <Space wrap>
            <Button onClick={onClose} disabled={isSubmitting}>
                Đóng
            </Button>
            <Button
                type="primary"
                onClick={handleSubmit}
                loading={isSubmitting}
                disabled={selectedCount === 0 || !isValueValid(value)}
            >
                {submitLabel}
            </Button>
        </Space>
    );

    return (
        <FormModal
            title={title}
            isOpen={isOpen}
            onClose={onClose}
            footer={footer}
            width={980}
            maskClosable={!isSubmitting}
        >
            <Flex vertical gap={16}>
                <Text type="secondary">{description}</Text>

                <Flex justify="space-between" align="center" gap={16} wrap="wrap" style={{ backgroundColor: 'var(--bg-surface-soft)', padding: 16, borderRadius: 8 }}>
                    <SearchInput
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Tìm kiếm nội dung câu hỏi..."
                        style={{ flex: 1, minWidth: 250 }}
                    />
                    <Select
                        style={{ width: 250 }}
                        value={value === '' ? undefined : value}
                        options={options}
                        placeholder={selectPlaceholder}
                        onChange={(nextValue) => onValueChange(nextValue as Value)}
                        disabled={isSubmitting}
                    />
                </Flex>

                <Flex justify="space-between" align="center">
                    <Button
                        type="link"
                        icon={isAllFilteredSelected ? <CheckSquareOutlined /> : <BorderOutlined />}
                        onClick={handleToggleSelectAllFiltered}
                        disabled={filteredQuestions.length === 0 || isSubmitting}
                        style={{ paddingLeft: 0 }}
                    >
                        {isAllFilteredSelected
                            ? `Bỏ chọn tất cả kết quả (${filteredQuestions.length})`
                            : `Chọn tất cả kết quả (${filteredQuestions.length})`}
                    </Button>
                    <Text>
                        Đã chọn: <Text strong>{selectedCount}</Text>
                    </Text>
                </Flex>

                <List
                    bordered
                    dataSource={paginatedQuestions}
                    locale={{ emptyText: <Empty description="Không có câu hỏi trắc nghiệm phù hợp với điều kiện tìm kiếm." /> }}
                    style={{ maxHeight: 400, overflowY: 'auto', backgroundColor: 'var(--bg-surface)' }}
                    renderItem={(question) => {
                        const normalizedId = String(question?.id || '').trim();
                        const isSelected = selectedIds.has(normalizedId);

                        return (
                            <List.Item
                                style={{
                                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                                    backgroundColor: isSelected ? 'rgba(var(--color-primary-rgb), 0.15)' : 'transparent',
                                    transition: 'background-color 0.2s',
                                }}
                                onClick={() => !isSubmitting && handleToggleQuestion(normalizedId)}
                            >
                                <Space align="start" size="middle" style={{ width: '100%' }}>
                                    <Checkbox checked={isSelected} disabled={isSubmitting} style={{ marginTop: 2 }} />
                                    <Flex vertical>
                                        <Text strong style={{ color: isSelected ? '#1890ff' : 'inherit' }}>
                                            {String(question?.translations?.vi?.content || '')}
                                        </Text>
                                        <Text type="secondary" style={{ fontSize: 12 }}>
                                            ID: {normalizedId} · {getCurrentMeta(question)}
                                        </Text>
                                    </Flex>
                                </Space>
                            </List.Item>
                        );
                    }}
                />

                {totalPages > 1 && (
                    <Flex justify="center" align="center" gap={16} style={{ marginTop: 8 }}>
                        <Button
                            disabled={page <= 1 || isSubmitting}
                            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                        >
                            Trước
                        </Button>
                        <Text>Trang {page}/{totalPages}</Text>
                        <Button
                            disabled={page >= totalPages || isSubmitting}
                            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                        >
                            Sau
                        </Button>
                    </Flex>
                )}
            </Flex>
        </FormModal>
    );
};

export default QuickBulkUpdateModal;
