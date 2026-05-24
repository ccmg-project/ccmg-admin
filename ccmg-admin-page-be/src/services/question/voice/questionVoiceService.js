import {
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  updateBulkActionJobProgress,
  buildBulkActionJobResponse,
} from '../../common/bulkActionJobStoreService.js';
import { uploadBufferToS3 } from '../../storage/s3StorageService.js';
import { capitalizeFirstCharacter, normalizeQuestionContent } from '../../../utils/textSanitizer.js';
import { generateEverAiSpeech } from './everAiTtsProviderService.js';
import ttsAbbreviationService from './ttsAbbreviationService.js';

const QUESTION_VOICE_JOB_MODULE = 'question_voice';
const QUESTION_VOICE_JOB_ACTION = 'generate_tts_voice';
const DEFAULT_AUDIO_CONTENT_TYPE = 'audio/mpeg';
const DEFAULT_MAX_TEXT_LENGTH = 2000;
const DEFAULT_SPEED_RATE = 1;
const MIN_SPEED_RATE = 0.5;
const MAX_SPEED_RATE = 2;
const VOICE_TARGET_TYPE = Object.freeze({
  QUESTION: 'question',
  OPTION: 'option',
});

const readMaxTextLength = () => {
  const rawValue = String(process.env.EVERAI_TTS_MAX_TEXT_LENGTH || '').trim();
  if (!rawValue) return DEFAULT_MAX_TEXT_LENGTH;
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_TEXT_LENGTH;
};

// Chuẩn hóa tốc độ đọc để backend luôn điều phối cùng một khoảng giá trị.
const normalizeSpeedRateInput = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').trim());
  if (!Number.isFinite(parsed)) return DEFAULT_SPEED_RATE;
  if (parsed < MIN_SPEED_RATE || parsed > MAX_SPEED_RATE) {
    throw buildError(`Tốc độ đọc phải nằm trong khoảng ${MIN_SPEED_RATE} - ${MAX_SPEED_RATE}.`, 400);
  }
  return Number(parsed.toFixed(2));
};

const buildError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const normalizeQuestionIdForFileName = (questionId = '') => {
  const normalized = String(questionId || '').trim();
  if (!normalized) return '';
  return normalized.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
};

const normalizeOptionIdForFileName = (optionId = '') => {
  const normalized = String(optionId || '').trim();
  if (!normalized) return '';
  return normalized.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
};

const normalizeVoiceTargetType = (targetType = '') => {
  const normalized = String(targetType || '').trim().toLowerCase();
  return normalized === VOICE_TARGET_TYPE.OPTION
    ? VOICE_TARGET_TYPE.OPTION
    : VOICE_TARGET_TYPE.QUESTION;
};

const normalizeVoiceJobId = (jobId = '') => String(jobId || '').trim();

// Làm sạch ký hiệu để giảm trường hợp TTS đọc vấp ở đáp án ngắn.
const normalizeTextForSpeechDelivery = (text = '', targetType = VOICE_TARGET_TYPE.QUESTION) => {
  const source = String(text || '').trim();
  if (!source) return '';

  let normalized = source
    .replace(/\s+/g, ' ')
    .replace(/&/g, ' và ')
    .trim();

  if (targetType !== VOICE_TARGET_TYPE.OPTION) {
    return normalized;
  }

  // Quy đổi "A, B và C" thành cụm đọc rõ nghĩa để tránh đọc vấp từng chữ cái.
  normalized = normalized
    .replace(/\b([A-D])\s*,\s*([A-D])\s*,\s*và\s*([A-D])\b/giu, 'phương án $1, phương án $2 và phương án $3')
    .replace(/\b([A-D])\s*,\s*([A-D])\s*và\s*([A-D])\b/giu, 'phương án $1, phương án $2 và phương án $3')
    .replace(/\b([A-D])\s*và\s*([A-D])\b/giu, 'phương án $1 và phương án $2');

  // Quy đổi ký hiệu phần trăm sang dạng từ để engine đọc ổn định hơn.
  normalized = normalized.replace(/(\d+(?:[.,]\d+)?)\s*%/g, '$1 phần trăm');

  return normalized.replace(/\s+/g, ' ').trim();
};

// Chuẩn hóa nội dung theo cùng quy tắc với lúc lưu câu hỏi để giọng đọc luôn khớp dữ liệu.
const normalizeTextForTts = async (text, options = {}) => {
  const normalizedTargetType = normalizeVoiceTargetType(options?.targetType);
  const normalizedText = capitalizeFirstCharacter(normalizeQuestionContent(text));
  if (!normalizedText) {
    return {
      normalizedText: '',
      expandedText: '',
      appliedAbbreviations: [],
    };
  }

  // Mở rộng từ viết tắt để provider đọc đúng cụm chuyên ngành.
  const replacementResult = await ttsAbbreviationService.replaceAbbreviationsInText(normalizedText, {
    targetType: normalizedTargetType,
  });
  const ttsReadyText = normalizeTextForSpeechDelivery(
    replacementResult.expandedText || normalizedText,
    normalizedTargetType
  );
  return {
    normalizedText,
    expandedText: ttsReadyText || normalizedText,
    appliedAbbreviations: Array.isArray(replacementResult.appliedAbbreviations)
      ? replacementResult.appliedAbbreviations
      : [],
  };
};

const downloadAudioAsBuffer = async (audioUrl) => {
  const response = await fetch(audioUrl, { method: 'GET' });
  if (!response.ok) {
    const error = buildError('Không thể tải file audio từ dịch vụ TTS.', response.status || 502);
    throw error;
  }

  const contentType = String(response.headers.get('content-type') || '').trim();
  const arrayBuffer = await response.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw buildError('Dữ liệu audio trả về rỗng, không thể lưu vào hệ thống.', 502);
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: contentType || DEFAULT_AUDIO_CONTENT_TYPE,
  };
};

const validateGenerateVoiceInput = async ({
  text,
  voiceCode,
  speedRate,
  questionId,
  targetType,
  optionId,
}) => {
  const textResult = await normalizeTextForTts(text, { targetType });
  const normalizedText = textResult.normalizedText;
  const expandedText = textResult.expandedText;
  const appliedAbbreviations = textResult.appliedAbbreviations;
  if (!normalizedText) {
    throw buildError('Nội dung câu hỏi đang trống, không thể tạo giọng đọc.', 400);
  }

  const maxTextLength = readMaxTextLength();
  if (expandedText.length > maxTextLength) {
    throw buildError(`Nội dung câu hỏi vượt giới hạn ${maxTextLength} ký tự cho tính năng chuyển giọng nói.`, 400);
  }

  const normalizedVoiceCode = String(voiceCode || '').trim();
  const normalizedSpeedRate = normalizeSpeedRateInput(speedRate);
  const normalizedTargetType = normalizeVoiceTargetType(targetType);
  const normalizedQuestionId = normalizeQuestionIdForFileName(questionId);
  if (!normalizedQuestionId) {
    throw buildError('Vui lòng lưu câu hỏi trước khi tạo giọng đọc để hệ thống dùng đúng ID làm tên file audio.', 400);
  }

  const normalizedOptionId = normalizeOptionIdForFileName(optionId);
  if (normalizedTargetType === VOICE_TARGET_TYPE.OPTION && !normalizedOptionId) {
    throw buildError('Thiếu ID đáp án để tạo giọng đọc cho đáp án.', 400);
  }

  return {
    normalizedText,
    expandedText,
    appliedAbbreviations,
    normalizedVoiceCode,
    normalizedSpeedRate,
    normalizedTargetType,
    normalizedQuestionId,
    normalizedOptionId,
  };
};

const updateJobProgress = (jobId, progressPayload = {}) => {
  updateBulkActionJobProgress(jobId, {
    total: 4,
    processed: Number.isInteger(progressPayload.processed) ? progressPayload.processed : 0,
    percent: Number.isFinite(progressPayload.percent) ? progressPayload.percent : 0,
    stage: progressPayload.stage || '',
    detail: progressPayload.detail || null,
  });
};

const getCompletedVoiceJobOrThrow = (jobId) => {
  const normalizedJobId = normalizeVoiceJobId(jobId);
  if (!normalizedJobId) {
    throw buildError('Thiếu mã job tạo giọng đọc.', 400);
  }

  const job = findBulkActionJob(normalizedJobId);
  if (!job || String(job.module || '').trim() !== QUESTION_VOICE_JOB_MODULE) {
    throw buildError('Không tìm thấy job tạo giọng đọc hoặc job đã hết hạn.', 404);
  }

  if (String(job.status || '').trim() !== 'completed') {
    throw buildError('Job tạo giọng đọc chưa hoàn tất, chưa thể xác nhận lưu audio.', 409);
  }

  return job;
};

const questionVoiceService = {
  // Tạo job nền để tránh request chờ quá lâu khi dịch vụ TTS xử lý chậm.
  async startGenerateQuestionVoiceJob({
    text,
    voiceCode = '',
    speedRate = DEFAULT_SPEED_RATE,
    questionId = '',
    targetType = VOICE_TARGET_TYPE.QUESTION,
    optionId = '',
    requestedBy = null,
  } = {}) {
    const {
      normalizedText,
      expandedText,
      appliedAbbreviations,
      normalizedVoiceCode,
      normalizedSpeedRate,
      normalizedTargetType,
      normalizedQuestionId,
      normalizedOptionId,
    } = await validateGenerateVoiceInput({
      text,
      voiceCode,
      speedRate,
      questionId,
      targetType,
      optionId,
    });

    const jobRecord = createBulkActionJob({
      module: QUESTION_VOICE_JOB_MODULE,
      action: QUESTION_VOICE_JOB_ACTION,
      metadata: {
        textLength: expandedText.length,
        voiceCode: normalizedVoiceCode || '',
        speedRate: normalizedSpeedRate,
        questionId: normalizedQuestionId || '',
        targetType: normalizedTargetType,
        optionId: normalizedOptionId || '',
        requestedBy: requestedBy || null,
        abbreviationCount: appliedAbbreviations.length,
      },
    });

    setImmediate(async () => {
      const runningJob = markBulkActionJobRunning(jobRecord.jobId);
      if (!runningJob) return;

      try {
        updateJobProgress(jobRecord.jobId, {
          processed: 1,
          percent: 20,
          stage: 'requesting_provider',
          detail: {
            message: 'Đang gửi yêu cầu chuyển giọng nói.',
          },
        });

        const ttsResult = await generateEverAiSpeech({
          text: expandedText,
          voiceCode: normalizedVoiceCode,
          speedRate: normalizedSpeedRate,
          onProgress: (progress) => {
            if (progress?.stage === 'provider_processing') {
              updateJobProgress(jobRecord.jobId, {
                processed: 2,
                percent: 45,
                stage: 'provider_processing',
                detail: progress.detail || null,
              });
            }
          },
        });

        updateJobProgress(jobRecord.jobId, {
          processed: 3,
          percent: 85,
          stage: 'provider_completed',
          detail: {
            providerRequestId: ttsResult.requestId,
          },
        });

        markBulkActionJobCompleted(jobRecord.jobId, {
          // Chỉ lưu dữ liệu preview tạm thời; chưa upload S3 ở bước tạo giọng đọc.
          providerAudioUrl: ttsResult.audioUrl,
          previewAudioUrl: ttsResult.audioUrl,
          providerRequestId: ttsResult.requestId,
          // Lưu cả bản gốc và bản đã mở rộng để thuận tiện đối chiếu khi cần debug.
          normalizedText,
          expandedText,
          appliedAbbreviations,
          voiceCode: normalizedVoiceCode || '',
          speedRate: normalizedSpeedRate,
          questionId: normalizedQuestionId,
          targetType: normalizedTargetType,
          optionId: normalizedOptionId || '',
        });
      } catch (error) {
        markBulkActionJobFailed(jobRecord.jobId, {
          message: error?.message || 'Tạo giọng đọc thất bại.',
          status: Number.isInteger(error?.status) ? error.status : 500,
        });
      }
    });

    return buildBulkActionJobResponse(jobRecord);
  },

  // Xác nhận lưu audio lên S3 khi người dùng bấm lưu form câu hỏi.
  async commitQuestionVoiceFromJob({
    jobId = '',
    questionId = '',
    targetType = VOICE_TARGET_TYPE.QUESTION,
    optionId = '',
    requestedBy = '',
  } = {}) {
    const normalizedQuestionId = normalizeQuestionIdForFileName(questionId);
    if (!normalizedQuestionId) {
      throw buildError('Thiếu ID câu hỏi để lưu audio lên S3.', 400);
    }
    const normalizedTargetType = normalizeVoiceTargetType(targetType);
    const normalizedOptionId = normalizeOptionIdForFileName(optionId);
    if (normalizedTargetType === VOICE_TARGET_TYPE.OPTION && !normalizedOptionId) {
      throw buildError('Thiếu ID đáp án để lưu audio lên S3.', 400);
    }

    const job = getCompletedVoiceJobOrThrow(jobId);
    const result = job?.result && typeof job.result === 'object' ? job.result : {};
    const jobQuestionId = normalizeQuestionIdForFileName(result?.questionId || job?.metadata?.questionId || '');
    const jobTargetType = normalizeVoiceTargetType(result?.targetType || job?.metadata?.targetType || '');
    const jobOptionId = normalizeOptionIdForFileName(result?.optionId || job?.metadata?.optionId || '');
    if (jobQuestionId && jobQuestionId !== normalizedQuestionId) {
      throw buildError('Job giọng đọc không khớp với câu hỏi hiện tại.', 409);
    }
    if (jobTargetType !== normalizedTargetType) {
      throw buildError('Job giọng đọc không khớp loại mục tiêu hiện tại.', 409);
    }
    if (jobTargetType === VOICE_TARGET_TYPE.OPTION && jobOptionId !== normalizedOptionId) {
      throw buildError('Job giọng đọc không khớp đáp án hiện tại.', 409);
    }

    const committedAudioKey = String(result?.audioKey || '').trim();
    const committedQuestionId = normalizeQuestionIdForFileName(result?.committedQuestionId || '');
    const committedTargetType = normalizeVoiceTargetType(result?.committedTargetType || '');
    const committedOptionId = normalizeOptionIdForFileName(result?.committedOptionId || '');
    const isSameCommittedTarget = committedTargetType === normalizedTargetType
      && (
        normalizedTargetType !== VOICE_TARGET_TYPE.OPTION
        || committedOptionId === normalizedOptionId
      );
    if (committedAudioKey && committedQuestionId === normalizedQuestionId && isSameCommittedTarget) {
      return {
        audioKey: committedAudioKey,
        audioUrl: String(result?.audioUrl || '').trim(),
        questionId: normalizedQuestionId,
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
        providerRequestId: String(result?.providerRequestId || '').trim(),
        committedAt: Number(result?.committedAt || 0) || Date.now(),
      };
    }

    const providerAudioUrl = String(result?.providerAudioUrl || result?.previewAudioUrl || '').trim();
    if (!providerAudioUrl) {
      throw buildError('Job giọng đọc đã hoàn tất nhưng thiếu dữ liệu audio để lưu lên S3.', 409);
    }

    const downloadedAudio = await downloadAudioAsBuffer(providerAudioUrl);
    // Chuẩn hóa đường dẫn key theo từng loại mục tiêu để dễ quản lý vòng đời audio trên S3.
    const uploadFolder = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? `voices/questions/${normalizedQuestionId}/options`
      : `voices/questions/${normalizedQuestionId}`;
    const uploadBaseName = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? normalizedOptionId
      : normalizedQuestionId;
    const uploadedAudio = await uploadBufferToS3({
      buffer: downloadedAudio.buffer,
      contentType: downloadedAudio.contentType,
      folder: uploadFolder,
      baseName: uploadBaseName,
      originalName: `${uploadBaseName}.mp3`,
      appendUuid: false,
      metadata: {
        provider: 'everai',
        committedBy: String(requestedBy || '').trim(),
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      },
    });

    const committedAt = Date.now();
    job.result = {
      ...result,
      audioKey: uploadedAudio.key,
      audioUrl: uploadedAudio.url,
      committedAt,
      committedQuestionId: normalizedQuestionId,
      committedTargetType: normalizedTargetType,
      committedOptionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      committedBy: String(requestedBy || '').trim(),
    };

    return {
      audioKey: uploadedAudio.key,
      audioUrl: uploadedAudio.url,
      questionId: normalizedQuestionId,
      targetType: normalizedTargetType,
      optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      providerRequestId: String(result?.providerRequestId || '').trim(),
      committedAt,
    };
  },

  // Trả trạng thái job để frontend polling và cập nhật UI theo thời gian thực.
  getGenerateQuestionVoiceJobStatus(jobId) {
    const job = findBulkActionJob(jobId);
    if (!job || String(job.module || '').trim() !== QUESTION_VOICE_JOB_MODULE) {
      throw buildError('Không tìm thấy job tạo giọng đọc hoặc job đã hết hạn.', 404);
    }

    return buildBulkActionJobResponse(job);
  },
};

export default questionVoiceService;
