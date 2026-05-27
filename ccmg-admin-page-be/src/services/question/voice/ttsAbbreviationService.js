import TtsAbbreviation from '../../../models/TtsAbbreviation.js';
import { normalizeQuestionContent } from '../../../utils/textSanitizer.js';

const CACHE_TTL_MS = 60 * 1000;
const WORD_CHAR_CLASS = '\\p{L}\\p{N}_';
const MIN_REPLACEABLE_ABBREVIATION_LENGTH = 2;
const ANSWER_LABEL_ABBREVIATION_REGEX = /^[A-D]$/i;

const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const toTrimmedString = (value) => String(value ?? '').trim();

const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();

  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return String(value.toHexString()).trim();
    if (typeof value.toString === 'function') {
      const normalized = String(value.toString()).trim();
      if (normalized && normalized !== '[object Object]') return normalized;
    }
  }
  return '';
};

// Chuẩn hóa từ viết tắt về dạng ổn định để so trùng.
const normalizeAbbreviation = (value = '') => normalizeQuestionContent(value);

// Khóa so trùng không phân biệt hoa/thường và khoảng trắng.
const buildAbbreviationKey = (value = '') => normalizeAbbreviation(value).toLowerCase();

// Chuẩn hóa cụm mở rộng trước khi thay vào nội dung gửi TTS.
const normalizeExpansion = (value = '') => normalizeQuestionContent(value);

// Chuẩn hóa mức ưu tiên để sắp xếp thứ tự thay thế ổn định.
const normalizePriority = (value = 0) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeTargetType = (value = '') => {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'option' ? 'option' : 'question';
};

// Chỉ xem là viết tắt hợp lệ cho đáp án khi là cụm ngắn, không có chữ thường.
const isStrictOptionAbbreviation = (abbreviation = '') => {
  const compactValue = String(abbreviation || '').trim();
  if (!compactValue) return false;
  if (/\s/.test(compactValue)) return false;
  if (!/\p{Lu}/u.test(compactValue)) return false;
  if (/\p{Ll}/u.test(compactValue)) return false;
  return true;
};

const isUnsafeShortAbbreviation = (abbreviation = '') => {
  const compactValue = normalizeQuestionContent(abbreviation).replace(/\s+/g, '');
  return compactValue.length < MIN_REPLACEABLE_ABBREVIATION_LENGTH;
};

// Nhận diện cụm chỉ gồm chữ số (có thể kèm dấu phân tách) để tránh thay thế nhầm năm, tiền, tỷ lệ.
const isNumericOnlyAbbreviation = (abbreviation = '') => (
  /^\d[\d.,]*$/.test(normalizeQuestionContent(abbreviation).replace(/\s+/g, ''))
);

// Nhận diện cụm số có dấu "/" (ví dụ: 01/08/2024, 95/2024) để không phá mẫu ngày/tháng hay nghị định.
const isNumericSlashAbbreviation = (abbreviation = '') => (
  /^(\d+\s*\/\s*)+\d+$/.test(normalizeQuestionContent(abbreviation))
);

const shouldSkipAbbreviationForTarget = (abbreviation = '', targetType = 'question') => {
  if (isUnsafeShortAbbreviation(abbreviation)) return true;
  // Không cho phép thay thế từ viết tắt dạng số vì sẽ làm lệch pipeline chuẩn hóa TTS theo ngữ cảnh.
  if (isNumericOnlyAbbreviation(abbreviation) || isNumericSlashAbbreviation(abbreviation)) return true;
  if (targetType === 'option' && ANSWER_LABEL_ABBREVIATION_REGEX.test(String(abbreviation || '').trim())) {
    return true;
  }
  if (targetType === 'option' && !isStrictOptionAbbreviation(abbreviation)) {
    return true;
  }
  return false;
};

const mapAbbreviationDoc = (doc) => ({
  id: sanitizeId(doc?._id || doc?.id),
  abbreviation: toTrimmedString(doc?.abbreviation),
  abbreviationKey: toTrimmedString(doc?.abbreviationKey),
  expansion: toTrimmedString(doc?.expansion),
  isActive: Boolean(doc?.isActive),
  priority: normalizePriority(doc?.priority),
  createdAt: doc?.createdAt || null,
  updatedAt: doc?.updatedAt || null,
});

const activeAbbreviationCache = {
  expiresAt: 0,
  items: [],
};

const invalidateActiveAbbreviationCache = () => {
  activeAbbreviationCache.expiresAt = 0;
  activeAbbreviationCache.items = [];
};

const validateAbbreviationPayload = (payload = {}) => {
  const abbreviation = normalizeAbbreviation(payload.abbreviation);
  const expansion = normalizeExpansion(payload.expansion);
  const isActive = payload.isActive === undefined ? true : Boolean(payload.isActive);
  const priority = normalizePriority(payload.priority);

  if (!abbreviation) throw buildError('Từ viết tắt không được để trống.', 400);
  if (!expansion) throw buildError('Nội dung mở rộng không được để trống.', 400);

  return {
    abbreviation,
    abbreviationKey: buildAbbreviationKey(abbreviation),
    expansion,
    isActive,
    priority,
  };
};

const findDuplicateAbbreviationOrThrow = async ({ abbreviationKey, excludeId = '' }) => {
  const query = { abbreviationKey };
  const normalizedExcludeId = sanitizeId(excludeId);
  if (normalizedExcludeId) {
    query._id = { $ne: normalizedExcludeId };
  }

  const exists = await TtsAbbreviation.exists(query);
  if (exists) {
    throw buildError('Từ viết tắt đã tồn tại trong danh sách TTS.', 409);
  }
};

const buildReplacementRegex = (abbreviation = '') => {
  const escaped = escapeRegex(abbreviation);
  return new RegExp(`(?<![${WORD_CHAR_CLASS}])${escaped}(?![${WORD_CHAR_CLASS}])`, 'giu');
};

const buildSortableItems = (items = []) => (
  [...items]
    .sort((a, b) => {
      // Ưu tiên cao thay trước, nếu bằng nhau thì cụm dài hơn thay trước để tránh đè cụm con.
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (b.abbreviation.length !== a.abbreviation.length) {
        return b.abbreviation.length - a.abbreviation.length;
      }
      return a.abbreviation.localeCompare(b.abbreviation, 'vi');
    })
);

const readActiveAbbreviations = async () => {
  if (Date.now() < activeAbbreviationCache.expiresAt && activeAbbreviationCache.items.length > 0) {
    return activeAbbreviationCache.items;
  }

  const docs = await TtsAbbreviation.find(
    { isActive: true },
    '_id abbreviation abbreviationKey expansion isActive priority'
  ).lean();

  const mappedItems = buildSortableItems(docs.map(mapAbbreviationDoc));
  activeAbbreviationCache.items = mappedItems;
  activeAbbreviationCache.expiresAt = Date.now() + CACHE_TTL_MS;
  return mappedItems;
};

const replaceAbbreviationsInText = async (text = '', options = {}) => {
  const sourceText = toTrimmedString(text);
  const targetType = normalizeTargetType(options?.targetType);
  if (!sourceText) {
    return {
      expandedText: '',
      appliedAbbreviations: [],
    };
  }

  const activeItems = await readActiveAbbreviations();
  if (activeItems.length === 0) {
    return {
      expandedText: sourceText,
      appliedAbbreviations: [],
    };
  }

  let expandedText = sourceText;
  const appliedAbbreviationMap = new Map();

  for (const item of activeItems) {
    // Bỏ qua từ viết tắt quá ngắn hoặc nhãn đáp án dễ gây thay thế nhầm.
    if (shouldSkipAbbreviationForTarget(item.abbreviation, targetType)) continue;

    const regex = buildReplacementRegex(item.abbreviation);
    const matched = expandedText.match(regex);
    if (!matched || matched.length === 0) continue;

    expandedText = expandedText.replace(regex, item.expansion);
    appliedAbbreviationMap.set(item.abbreviationKey, {
      id: item.id,
      abbreviation: item.abbreviation,
      expansion: item.expansion,
      priority: item.priority,
      matchCount: matched.length,
    });
  }

  return {
    expandedText,
    appliedAbbreviations: Array.from(appliedAbbreviationMap.values()),
  };
};

const listTtsAbbreviations = async ({ includeInactive = true } = {}) => {
  const query = includeInactive ? {} : { isActive: true };
  const docs = await TtsAbbreviation.find(query).sort({ priority: -1, abbreviation: 1, updatedAt: -1 }).lean();
  return docs.map(mapAbbreviationDoc);
};

const getTtsAbbreviationById = async (id = '') => {
  const normalizedId = sanitizeId(id);
  if (!normalizedId) throw buildError('Thiếu ID từ viết tắt.', 400);

  const doc = await TtsAbbreviation.findById(normalizedId).lean();
  if (!doc) throw buildError('Không tìm thấy từ viết tắt TTS.', 404);
  return mapAbbreviationDoc(doc);
};

const createTtsAbbreviation = async (payload = {}) => {
  const normalizedPayload = validateAbbreviationPayload(payload);
  await findDuplicateAbbreviationOrThrow({ abbreviationKey: normalizedPayload.abbreviationKey });

  const created = await TtsAbbreviation.create(normalizedPayload);
  invalidateActiveAbbreviationCache();
  return mapAbbreviationDoc(created);
};

const updateTtsAbbreviation = async (id = '', payload = {}) => {
  const normalizedId = sanitizeId(id);
  if (!normalizedId) throw buildError('Thiếu ID từ viết tắt.', 400);

  const existing = await TtsAbbreviation.findById(normalizedId);
  if (!existing) throw buildError('Không tìm thấy từ viết tắt TTS.', 404);

  const nextPayload = {
    abbreviation: payload.abbreviation ?? existing.abbreviation,
    expansion: payload.expansion ?? existing.expansion,
    isActive: payload.isActive ?? existing.isActive,
    priority: payload.priority ?? existing.priority,
  };
  const normalizedPayload = validateAbbreviationPayload(nextPayload);
  await findDuplicateAbbreviationOrThrow({
    abbreviationKey: normalizedPayload.abbreviationKey,
    excludeId: normalizedId,
  });

  existing.abbreviation = normalizedPayload.abbreviation;
  existing.abbreviationKey = normalizedPayload.abbreviationKey;
  existing.expansion = normalizedPayload.expansion;
  existing.isActive = normalizedPayload.isActive;
  existing.priority = normalizedPayload.priority;

  await existing.save();
  invalidateActiveAbbreviationCache();
  return mapAbbreviationDoc(existing);
};

const deleteTtsAbbreviation = async (id = '') => {
  const normalizedId = sanitizeId(id);
  if (!normalizedId) throw buildError('Thiếu ID từ viết tắt.', 400);

  const deleted = await TtsAbbreviation.findByIdAndDelete(normalizedId).lean();
  if (!deleted) throw buildError('Không tìm thấy từ viết tắt TTS.', 404);

  invalidateActiveAbbreviationCache();
  return {
    id: sanitizeId(deleted?._id),
  };
};

export default {
  listTtsAbbreviations,
  getTtsAbbreviationById,
  createTtsAbbreviation,
  updateTtsAbbreviation,
  deleteTtsAbbreviation,
  replaceAbbreviationsInText,
  invalidateActiveAbbreviationCache,
};
