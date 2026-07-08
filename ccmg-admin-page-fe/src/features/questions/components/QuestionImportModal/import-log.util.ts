import { QUESTION_CATEGORY_OPTIONS } from '../../constants';
import type { QuestionImportResult, QuestionImportResultItem, QuestionImportSummary } from '../../types';

export const EMPTY_LOG_VALUE = '-';

export const STATUS_LABELS: Record<string, string> = {
    valid: 'Hợp lệ',
    error: 'Lỗi',
    skipped: 'Bỏ qua',
    warning: 'Cảnh báo',
};

/**
 * Tiện ích chuyển đổi giá trị thành chuỗi để ghi log.
 */
export const toLogValue = (value: unknown): string => {
    if (value === undefined || value === null) return EMPTY_LOG_VALUE;
    const normalized = String(value).trim();
    return normalized ? normalized : EMPTY_LOG_VALUE;
};

/**
 * Sinh tên file log dựa trên thời gian hiện tại.
 */
export const getLogFileName = (): string => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = pad(now.getDate());
    const month = pad(now.getMonth() + 1);
    const year = String(now.getFullYear()).slice(-2);
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    return `import_qbroker_${day}_${month}_${year}_${time}.log`;
};

/**
 * Tiện ích tải file log xuống trình duyệt.
 */
export const downloadLogFile = (content: string, fileName: string): void => {
    const blob = new Blob(['\uFEFF', content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
};

export const getSummaryNumber = (summary: QuestionImportSummary | undefined, key: keyof QuestionImportSummary): number => (
    Number(summary?.[key] || 0)
);

export const getSavableCount = (summary: QuestionImportSummary | undefined): number => (
    Number(summary?.savable ?? summary?.valid ?? 0)
);

export const getResultStatusLabel = (item: QuestionImportResultItem): string => (
    STATUS_LABELS[String(item?.status || 'valid')] || 'OK'
);

export const getResultStatusValue = (item: QuestionImportResultItem): string => {
    const status = String(item?.status || 'valid');
    if (status === 'warning') return 'outdated';
    if (status === 'error') return 'failed';
    if (status === 'skipped') return 'warning';
    return 'completed';
};

/**
 * Xử lý logic xuất file log cho màn hình import.
 */
export const exportImportLog = (
    activeResult: QuestionImportResult,
    hasCommit: boolean,
    category: string,
    sheetName: string
): void => {
    const summary = activeResult.summary;
    if (!summary) return;

    const rows = Array.isArray(activeResult.results) ? activeResult.results : [];
    const categoryLabel = QUESTION_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || category;
    const queued = getSummaryNumber(summary, 'queued');
    const created = getSummaryNumber(summary, 'created');
    const updated = getSummaryNumber(summary, 'updated');
    
    const logLines = [
        '=== NHẬT KÝ IMPORT CÂU HỎI ===',
        `Thời gian: ${new Date().toLocaleString('vi-VN')}`,
        `Trạng thái: ${hasCommit ? (queued > 0 ? 'Đã gửi duyệt' : 'Đã lưu vào hệ thống') : 'Đã quét và kiểm tra'}`,
        `Danh mục: ${toLogValue(categoryLabel)}`,
        `Sheet: ${toLogValue(sheetName)}`,
        '',
        '--- TỔNG HỢP ---',
        `Tổng số: ${getSummaryNumber(summary, 'total')}`,
        hasCommit
            ? (queued > 0 ? `Đã gửi duyệt: ${queued}` : `Đã lưu: ${getSummaryNumber(summary, 'imported')}`)
            : `Có thể lưu: ${getSavableCount(summary)}`,
        hasCommit ? `Tạo mới: ${created}` : null,
        hasCommit ? `Cập nhật: ${updated}` : null,
        `Cảnh báo: ${getSummaryNumber(summary, 'warnings')}`,
        `Bỏ qua: ${getSummaryNumber(summary, 'skipped')}`,
        `Lỗi: ${getSummaryNumber(summary, 'errors')}`,
        '',
        '--- CHI TIẾT ---',
    ].filter(Boolean) as string[];

    if (!rows.length) {
        logLines.push('Không có dòng kết quả.');
    } else {
        rows.forEach((item, index) => {
            logLines.push(
                `${index + 1}. STT=${toLogValue(item?.stt)} | Trạng thái=${getResultStatusLabel(item)} | Nội dung=${toLogValue(item?.message)}`
            );
        });
    }

    downloadLogFile(logLines.join('\n'), getLogFileName());
};
