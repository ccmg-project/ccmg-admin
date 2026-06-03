import { decodeTextWithAnnotationMarkup } from './annotationMarkup.js';
import { normalizeQuestionContent } from './textSanitizer.js';

// Chuẩn hóa khóa audio từ dữ liệu cũ và dữ liệu mới về cùng một dạng để so sánh ổn định.
const normalizeAudioKey = (value, extractS3KeyFromUrl = null) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';

  if (/^https?:\/\//i.test(rawValue) && typeof extractS3KeyFromUrl === 'function') {
    return String(extractS3KeyFromUrl(rawValue) || '').trim();
  }

  return rawValue.replace(/^\/+/, '');
};

// Lấy định danh bền vững của đáp án để giữ đúng audio khi reorder hoặc xóa đáp án.
const getOptionDocumentId = (option = {}) => {
  const rawId = option?._id || option?.id || option?.optionId;
  if (rawId === null || rawId === undefined) return '';
  if (typeof rawId?.toHexString === 'function') return rawId.toHexString().trim();
  return String(rawId || '').trim();
};

// Tạo chữ ký ổn định cho đáp án khi payload import không có _id nhưng text không đổi.
const buildOptionContentSignature = (option = {}) => {
  const key = String(option?.key || option?.label || '').trim().toUpperCase();
  const decodedText = decodeTextWithAnnotationMarkup(option?.text || '').text;
  const text = normalizeQuestionContent(decodedText).toLowerCase();
  if (!key || !text) return '';
  return `${key}::${text}`;
};

// Tạo bảng tra cứu audio hiện có theo optionId để payload update không làm rơi voice cũ.
const buildExistingOptionAudioMaps = (options = [], extractS3KeyFromUrl = null) => {
  const byId = new Map();
  const bySignature = new Map();
  (Array.isArray(options) ? options : []).forEach((option) => {
    const optionId = getOptionDocumentId(option);
    const audioKey = normalizeAudioKey(option?.audioKey, extractS3KeyFromUrl)
      || normalizeAudioKey(option?.voiceUrl, extractS3KeyFromUrl);
    const entry = {
      optionId,
      audioKey,
    };

    if (optionId) {
      byId.set(optionId, entry);
    }

    // Dùng cho import: chỉ giữ audio khi nhãn và nội dung đáp án còn khớp chính xác sau chuẩn hóa.
    const optionSignature = buildOptionContentSignature(option);
    if (optionSignature && !bySignature.has(optionSignature)) {
      bySignature.set(optionSignature, entry);
    }
  });

  return { byId, bySignature };
};

// Giữ lại audioKey hiện có khi payload update không gửi trường audio tương ứng.
export const mergeMissingQuestionAudioKeys = (payload = {}, existingQuestion = {}, options = {}) => {
  const extractS3KeyFromUrl = options?.extractS3KeyFromUrl;
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  const safeExistingQuestion = existingQuestion && typeof existingQuestion === 'object'
    ? existingQuestion
    : {};

  const existingQuestionAudioKey = normalizeAudioKey(safeExistingQuestion?.audioKey, extractS3KeyFromUrl)
    || normalizeAudioKey(safeExistingQuestion?.voiceUrl, extractS3KeyFromUrl);
  const incomingQuestionAudioKey = normalizeAudioKey(safePayload?.audioKey, extractS3KeyFromUrl);
  const existingOptionAudioMaps = buildExistingOptionAudioMaps(
    safeExistingQuestion?.options,
    extractS3KeyFromUrl
  );

  return {
    ...safePayload,
    audioKey: incomingQuestionAudioKey || existingQuestionAudioKey || '',
    options: Array.isArray(safePayload.options)
      ? safePayload.options.map((option) => {
        const optionId = getOptionDocumentId(option);
        const incomingOptionAudioKey = normalizeAudioKey(option?.audioKey, extractS3KeyFromUrl);
        const matchedExistingOption = optionId
          ? existingOptionAudioMaps.byId.get(optionId)
          : existingOptionAudioMaps.bySignature.get(buildOptionContentSignature(option));
        const existingOptionId = matchedExistingOption?.optionId || '';
        const existingOptionAudioKey = matchedExistingOption?.audioKey || '';

        return {
          ...option,
          ...(optionId || !existingOptionId ? {} : { _id: existingOptionId }),
          audioKey: incomingOptionAudioKey || existingOptionAudioKey || '',
        };
      })
      : safePayload.options,
  };
};
