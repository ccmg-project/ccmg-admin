import type { PreviewRecord } from './types';

export const BULK_UPDATE_TOPIC_ACTION = 'bulk_update_topic_number';

export const FIELD_LABELS: Record<string, string> = {
    id: 'ID',
    _id: 'ID',
    action: 'Thao tác hệ thống',
    category: 'Lĩnh vực',
    topicNumber: 'Chuyên đề',
    previousTopicNumbers: 'Chuyên đề trước',
    targetTopicNumber: 'Chuyên đề sau',
    previousStatuses: 'Trạng thái trước',
    targetStatus: 'Trạng thái sau',
    totalTargets: 'Tổng mục tiêu',
    resolvedTargets: 'Mục tiêu hợp lệ',
    changedCount: 'Số câu thay đổi',
    skippedCount: 'Số câu bỏ qua',
    sourceQuestionIds: 'ID câu hỏi nguồn',
    changedQuestionIds: 'ID câu hỏi thay đổi',
    unresolvedQuestionIds: 'ID câu hỏi không tìm thấy',
    items: 'Danh sách câu hỏi',
    content: 'Nội dung',
    options: 'Đáp án',
    explanation: 'Giải thích',
    isLawUpdating: 'Đánh dấu luật thay đổi',
    isPriority: 'Đánh dấu ưu tiên',
    youtubeUrl: 'Youtube URL',
    audioKey: 'Audio Key',
    term: 'Thuật ngữ',
    definition: 'Định nghĩa',
    linkedAnnotationCleanup: 'Kết quả gỡ chú thích liên quan',
    keywords: 'Từ khóa',
    isVerified: 'Đã xác thực',
    updatedAt: 'Cập nhật lúc',
    autoAnnotateEnabled: 'Tự động chú thích',
    annotations: 'Danh sách chú thích',
    topicName: 'Tên chủ đề',
    lessonName: 'Tên bài học',
    description: 'Mô tả',
    order: 'Thứ tự',
    topicId: 'ID chủ đề',
    imageUrl: 'Ảnh minh họa',
    videoUrl: 'Video quảng cáo',
    linkUrl: 'Đường dẫn đích',
    title: 'Tiêu đề',
    targetUrl: 'Đường dẫn',
    type: 'Loại tin',
    startDate: 'Bắt đầu',
    endDate: 'Kết thúc',
    autoStartExecutedAt: 'Đã auto bật lúc',
    autoEndExecutedAt: 'Đã auto tắt lúc',
    name: 'Tên bộ đề',
    time: 'Thời gian làm bài',
    questions: 'Danh sách câu hỏi',
    questionCount: 'Số lượng câu hỏi',
};

export const STATUS_LABELS: Record<string, string> = {
    PENDING: 'Chờ duyệt',
    APPROVED: 'Đã duyệt',
    APPLIED: 'Đã áp dụng',
    FAILED: 'Thất bại',
    REJECTED: 'Đã từ chối',
};

export const OPERATION_LABELS: Record<string, string> = {
    CREATE: 'Tạo mới',
    UPDATE: 'Cập nhật',
    DELETE: 'Xóa',
};

export const MODULE_LABELS: Record<string, string> = {
    question: 'Câu hỏi',
    essay: 'Tự luận',
    exam: 'Bộ đề',
    dictionary: 'Từ điển',
    topic: 'Chủ đề',
    lesson: 'Bài học',
    announcement: 'Thông báo',
    banner: 'Banner quảng cáo',
    video_ad: 'Video quảng cáo',
};

export const ACTION_LABELS: Record<string, string> = {
    [BULK_UPDATE_TOPIC_ACTION]: 'Cập nhật chuyên đề hàng loạt',
    bulk_update_status: 'Cập nhật trạng thái hàng loạt',
    bulk_delete_question: 'Xóa câu hỏi hàng loạt',
    sync_exam_history_snapshot: 'Đồng bộ lịch sử thi',
};

export const QUESTION_STATUS_LABELS: Record<string, string> = {
    active: 'Active',
    inactive: 'Inactive',
    outDate: 'OutDate',
};

const FIELD_PRIORITY = [
    'action',
    'previousTopicNumbers',
    'targetTopicNumber',
    'previousStatuses',
    'targetStatus',
    'totalTargets',
    'resolvedTargets',
    'changedCount',
    'skippedCount',
    'items',
];

const BULK_TOPIC_NOISY_FIELDS = new Set([
    'topicNumber',
    'sourceQuestionIds',
    'changedQuestionIds',
    'unresolvedQuestionIds',
]);

export const formatFieldLabel = (field: unknown): string => {
    const key = String(field || '');
    return FIELD_LABELS[key] || key;
};

const normalizeText = (value: unknown): string => String(value || '').replace(/\s+/g, ' ').trim();

const formatQuestionStatus = (value: unknown): string => {
    const status = String(value || '').trim();
    return QUESTION_STATUS_LABELS[status] || status || '--';
};

const getPreviewItemId = (item: PreviewRecord): string => String(item.id || item._id || '');

const isBulkTopicPreview = (record?: PreviewRecord | null): boolean =>
    String(record?.action || '') === BULK_UPDATE_TOPIC_ACTION && Array.isArray(record?.items);

const getFieldOrder = (field: string): number => {
    const index = FIELD_PRIORITY.indexOf(field);
    return index === -1 ? FIELD_PRIORITY.length : index;
};

/**
 * Sắp xếp item theo ID để hai cột trước/sau luôn đặt cùng một câu hỏi ở cùng vị trí.
 */
const sortPreviewItems = (items: PreviewRecord[]): PreviewRecord[] =>
    [...items].sort((left, right) => {
        const leftId = getPreviewItemId(left);
        const rightId = getPreviewItemId(right);
        return leftId.localeCompare(rightId, 'vi');
    });

/**
 * Rút gọn snapshot câu hỏi, chỉ giữ thông tin cần thiết cho việc duyệt thay đổi chuyên đề.
 */
const formatQuestionItem = (item: PreviewRecord, index: number): string => {
    const id = getPreviewItemId(item) || `#${index + 1}`;
    const category = normalizeText(item.category) || '--';
    const topicNumber = item.topicNumber === null || item.topicNumber === undefined ? '--' : String(item.topicNumber);
    const status = formatQuestionStatus(item.status);
    const content = normalizeText(item.content) || '--';
    const updatedAt = item.updatedAt ? new Date(item.updatedAt as string).toLocaleString('vi-VN') : '--';

    return [
        `${index + 1}. ID: ${id}`,
        `   Lĩnh vực: ${category}`,
        `   Chuyên đề: ${topicNumber}`,
        `   Trạng thái: ${status}`,
        `   Nội dung: ${content}`,
        `   Cập nhật lúc: ${updatedAt}`,
    ].join('\n');
};

const formatItemList = (value: unknown): string => {
    if (!Array.isArray(value) || value.length === 0) return '--';

    return sortPreviewItems(value as PreviewRecord[])
        .map((item, index) => formatQuestionItem(item, index))
        .join('\n\n');
};

/**
 * Hiển thị giá trị của từng field một cách dễ đọc nhất.
 */
export const formatValueByField = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return '--';

    if (field === 'action') {
        const action = String(value);
        return ACTION_LABELS[action] || action;
    }

    if (field === 'items') {
        return formatItemList(value);
    }

    if (field === 'previousStatuses' || field === 'targetStatus' || field === 'status') {
        const statuses = Array.isArray(value) ? value : [value];
        return statuses.map(formatQuestionStatus).join('\n') || '--';
    }

    if (field === 'options' && Array.isArray(value)) {
        return value
            .map((item, index) => {
                const option = item as Record<string, unknown>;
                const key = option?.key || String.fromCharCode(65 + index);
                const text = option?.text || '';
                const isCorrect = option?.isCorrect ? ' (Đúng)' : '';
                return `${key}. ${text}${isCorrect}`;
            })
            .join('\n');
    }

    if (Array.isArray(value)) {
        if (value.length === 0) return '--';
        return value
            .map((item) => {
                if (item === null || item === undefined) return '--';
                if (typeof item === 'object') {
                    try {
                        return JSON.stringify(item, null, 2);
                    } catch {
                        return String(item);
                    }
                }
                return String(item);
            })
            .join('\n');
    }

    if (typeof value === 'boolean') return value ? 'Có' : 'Không';
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value, null, 2);
        } catch {
            return String(value);
        }
    }

    return String(value);
};

/**
 * Lọc và sắp xếp các field cần hiển thị trên giao diện theo thứ tự ưu tiên.
 */
export const getRecordEntries = (record?: PreviewRecord | null): [string, unknown][] => {
    if (!record || typeof record !== 'object') return [];

    const shouldHideBulkTopicNoise = isBulkTopicPreview(record);

    return Object.entries(record)
        .filter(([, value]) => value !== undefined)
        .filter(([field]) => !shouldHideBulkTopicNoise || !BULK_TOPIC_NOISY_FIELDS.has(field))
        .sort(([leftField], [rightField]) => {
            const priorityDiff = getFieldOrder(leftField) - getFieldOrder(rightField);
            return priorityDiff || leftField.localeCompare(rightField, 'vi');
        });
};
