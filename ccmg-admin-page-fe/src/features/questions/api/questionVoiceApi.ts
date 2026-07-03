import { apiFetch, handleResponse } from 'shared/api/apiClient';
import {
    buildAudioUrlFromKey,
    normalizeAsyncJobStatus,
    normalizeAudioKey,
    QUESTION_VOICE_TTS_POLL_INTERVAL_MS,
    QUESTION_VOICE_TTS_POLL_TIMEOUT_MS,
    wait,
} from './questionUtils';
import type { GenerateQuestionVoiceParams, UploadQuestionVoiceFileParams } from './questionUtils';

export const resolveQuestionVoiceTtsJobResult = async (jobId: string) => {
    const normalizedJobId = String(jobId || '').trim();
    if (!normalizedJobId) {
        throw new Error('Thiếu jobId để theo dõi tiến trình tạo giọng đọc.');
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= QUESTION_VOICE_TTS_POLL_TIMEOUT_MS) {
        const response = await apiFetch(`/v1/questions/voice/tts/jobs/${normalizedJobId}`);
        const payload = await handleResponse(response);
        const data = payload?.data || payload;
        const status = normalizeAsyncJobStatus(data?.status);

        if (status === 'completed') {
            const result = data?.result || {};
            const previewAudioUrl = String(
                result?.previewAudioUrl
                || result?.providerAudioUrl
                || result?.audioUrl
                || ''
            ).trim();

            return {
                jobId: normalizedJobId,
                previewAudioUrl,
                providerRequestId: String(result?.providerRequestId || '').trim(),
                result,
            };
        }

        if (status === 'failed') {
            throw new Error(data?.error?.message || 'Tạo giọng đọc thất bại.');
        }

        await wait(QUESTION_VOICE_TTS_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý tạo giọng đọc nhưng vượt thời gian chờ. Vui lòng thử lại sau.');
};

export const commitQuestionVoiceTtsJob = async ({
    jobId,
    questionId,
    targetType = 'question',
    optionId = '',
    language = 'vi',
}: {
    jobId: string;
    questionId: string;
    targetType?: string;
    optionId?: string;
    language?: string;
}) => {
    const normalizedJobId = String(jobId || '').trim();
    const normalizedQuestionId = String(questionId || '').trim();

    if (!normalizedJobId) {
        throw new Error('Thiếu jobId để xác nhận lưu audio.');
    }
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi để xác nhận lưu audio.');
    }

    const response = await apiFetch(`/v1/questions/voice/tts/jobs/${normalizedJobId}/commit`, {
        method: 'POST',
        body: JSON.stringify({
            questionId: normalizedQuestionId,
            targetType: String(targetType || 'question').trim().toLowerCase() === 'option' ? 'option' : 'question',
            optionId: String(optionId || '').trim(),
            language: String(language || 'vi').trim(),
        }),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const audioKey = normalizeAudioKey(data?.audioKey);
    if (!audioKey) {
        throw new Error('Xác nhận lưu audio thất bại: không nhận được khóa audio.');
    }

    return {
        ...data,
        audioKey,
        audioUrl: String(data?.audioUrl || '').trim() || buildAudioUrlFromKey(audioKey),
    };
};

export const uploadQuestionVoiceFile = async ({
    file,
    questionId,
    targetType = 'question',
    optionId = '',
    language = 'vi',
}: UploadQuestionVoiceFileParams = {}) => {
    if (!file) {
        throw new Error('Vui lòng chọn file audio để tải lên.');
    }

    const normalizedQuestionId = String(questionId || '').trim();
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi để upload audio.');
    }

    const normalizedTargetType = String(targetType || 'question').trim().toLowerCase() === 'option'
        ? 'option'
        : 'question';
    const normalizedOptionId = String(optionId || '').trim();
    if (normalizedTargetType === 'option' && !normalizedOptionId) {
        throw new Error('Thiếu ID đáp án để upload audio.');
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('questionId', normalizedQuestionId);
    formData.append('targetType', normalizedTargetType);
    formData.append('language', String(language || 'vi').trim());
    if (normalizedTargetType === 'option') {
        formData.append('optionId', normalizedOptionId);
    }

    const response = await apiFetch('/v1/questions/voice/upload', {
        method: 'POST',
        body: formData,
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const audioKey = normalizeAudioKey(data?.audioKey);
    if (!audioKey) {
        throw new Error('Upload audio thất bại: không nhận được audio key.');
    }

    return {
        ...data,
        audioKey,
        audioUrl: String(data?.audioUrl || '').trim() || buildAudioUrlFromKey(audioKey),
        questionId: normalizedQuestionId,
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === 'option' ? normalizedOptionId : '',
    };
};

export const generateQuestionVoiceFromText = async ({
    text,
    voiceCode = '',
    speedRate = 1,
    questionId = '',
    targetType = 'question',
    optionId = '',
    language = 'vi',
}: GenerateQuestionVoiceParams = {}) => {
    const normalizedQuestionId = String(questionId || '').trim();
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi. Vui lòng lưu câu hỏi trước khi tạo giọng đọc.');
    }

    const normalizedSpeedRate = Number.parseFloat(String(speedRate ?? '').trim());
    const resolvedSpeedRate = Number.isFinite(normalizedSpeedRate)
        ? Math.min(2, Math.max(0.5, Number(normalizedSpeedRate.toFixed(2))))
        : 1;

    const response = await apiFetch('/v1/questions/voice/tts/jobs', {
        method: 'POST',
        body: JSON.stringify({
            text,
            voiceCode,
            speedRate: resolvedSpeedRate,
            questionId: normalizedQuestionId,
            targetType: String(targetType || 'question').trim().toLowerCase() === 'option' ? 'option' : 'question',
            optionId: String(optionId || '').trim(),
            language: String(language || 'vi').trim(),
        }),
    });

    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const jobId = String(data?.jobId || '').trim();
    if (!jobId) {
        throw new Error('Không nhận được jobId từ hệ thống tạo giọng đọc.');
    }

    const resolved = await resolveQuestionVoiceTtsJobResult(jobId);
    return {
        ...resolved,
        jobId,
    };
};
