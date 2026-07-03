import { apiFetch, handleResponse } from 'shared/api/apiClient';
import {
    FALLBACK_EXPORT_FILE_NAME,
    FALLBACK_TEMPLATE_FILE_NAME,
    IMPORT_CONFIRM_POLL_INTERVAL_MS,
    IMPORT_CONFIRM_POLL_TIMEOUT_MS,
    normalizeQuestionContent,
    wait,
} from './questionUtils';

export const checkBatchExistence = async (contents: string[], category: string) => {
    const normalizedContents = Array.isArray(contents)
        ? contents.map((item) => normalizeQuestionContent(item)).filter(Boolean)
        : [];

    const response = await apiFetch(`/v1/categories/${category}/questions/check-existence`, {
        method: 'POST',
        body: JSON.stringify({ contents: normalizedContents }),
    });
    return handleResponse(response);
};

export const importQuestionsFromSpreadsheet = async (file: File | Blob, category: string, sheetName = '') => {
    if (!file) {
        throw new Error('Vui lòng chọn file để import.');
    }
    if (!category) {
        throw new Error('Vui lòng chọn danh mục câu hỏi.');
    }

    const formData = new FormData();
    formData.append('file', file);
    if (sheetName) {
        formData.append('sheetName', sheetName);
    }

    const response = await apiFetch(`/v1/categories/${category}/questions/import`, {
        method: 'POST',
        body: formData,
    });

    return handleResponse(response);
};

export const confirmQuestionsImport = async (previewId: string, category: string) => {
    if (!previewId) {
        throw new Error('Thiếu mã phiên quét import.');
    }
    if (!category) {
        throw new Error('Thiếu danh mục câu hỏi để xác nhận import.');
    }

    const response = await apiFetch(`/v1/categories/${category}/questions/import/confirm`, {
        method: 'POST',
        body: JSON.stringify({ previewId, async: true }),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/categories/${category}/questions/import/confirm/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: jobPayload?.message || payload?.message || 'Lưu câu hỏi import thành công.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xác nhận import thất bại.');
        }

        await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý import nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

const getFileNameFromContentDisposition = (value: string | null) => {
    if (!value) return '';

    const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
        return decodeURIComponent(utf8Match[1]);
    }

    const plainMatch = value.match(/filename=\"?([^\";]+)\"?/i);
    return plainMatch?.[1] || '';
};

const downloadExcelFromApi = async (url: string, fallbackFileName: string) => {
    const response = await apiFetch(url);
    if (!response.ok) {
        await handleResponse(response);
    }

    const fileName = getFileNameFromContentDisposition(response.headers.get('content-disposition'))
        || fallbackFileName;
    const blob = await response.blob();

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
};

export const downloadQuestionImportTemplate = async () => {
    await downloadExcelFromApi('/v1/questions/import/template', FALLBACK_TEMPLATE_FILE_NAME);
};

export const downloadAllQuestionsExport = async () => {
    await downloadExcelFromApi('/v1/questions/export', FALLBACK_EXPORT_FILE_NAME);
};
