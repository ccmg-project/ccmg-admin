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

// Tạo bảng tra cứu audio hiện có theo optionId để payload update không làm rơi voice cũ.
const buildExistingOptionAudioKeyMap = (options = [], extractS3KeyFromUrl = null) => {
  const audioKeyMap = new Map();
  (Array.isArray(options) ? options : []).forEach((option) => {
    const optionId = getOptionDocumentId(option);
    if (!optionId) return;

    const audioKey = normalizeAudioKey(option?.audioKey, extractS3KeyFromUrl)
      || normalizeAudioKey(option?.voiceUrl, extractS3KeyFromUrl);
    if (audioKey) {
      audioKeyMap.set(optionId, audioKey);
    }
  });

  return audioKeyMap;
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
  const existingOptionAudioKeyMap = buildExistingOptionAudioKeyMap(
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
        const existingOptionAudioKey = optionId ? existingOptionAudioKeyMap.get(optionId) : '';

        return {
          ...option,
          audioKey: incomingOptionAudioKey || existingOptionAudioKey || '',
        };
      })
      : safePayload.options,
  };
};
