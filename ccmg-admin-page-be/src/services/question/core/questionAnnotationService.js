import { normalizeQuestionContent } from '../../../utils/textSanitizer.js';
import { decodeTextWithAnnotationMarkup, encodeTextWithAnnotationMarkup } from '../../../utils/annotationMarkup.js';
import { buildS3ObjectUrl, extractS3KeyFromUrl } from '../../storage/s3StorageService.js';

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const QUESTION_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);

const FIELD_ORDER = {
  [ANNOTATION_FIELD.CONTENT]: 0,
  [ANNOTATION_FIELD.OPTION]: 1,
  [ANNOTATION_FIELD.EXPLANATION]: 2,
};

const sanitizeScalarId = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return value.toString().trim();
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString().trim();
    if (typeof value.toString === 'function') {
      const normalized = value.toString().trim();
      return normalized === '[object Object]' ? '' : normalized;
    }
  }
  return '';
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isWordCharacter = (char) => Boolean(char) && /[\p{L}\p{N}_]/u.test(char);

const normalizeAnnotationField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

const getAnnotationsByField = (annotations = [], field, optionIndex = null) =>
  (Array.isArray(annotations) ? annotations : []).filter((item) => {
    if (item?.field !== field) return false;
    if (field !== ANNOTATION_FIELD.OPTION) return true;
    return normalizeOptionIndex(item?.optionIndex) === normalizeOptionIndex(optionIndex);
  });

const getAnnotationSourceByField = (sources, field, optionIndex = null) => {
  if (field === ANNOTATION_FIELD.EXPLANATION) {
    return typeof sources.explanation === 'string' ? sources.explanation : '';
  }
  if (field === ANNOTATION_FIELD.OPTION) {
    const index = normalizeOptionIndex(optionIndex);
    if (index === null) return '';
    return typeof sources.options?.[index] === 'string' ? sources.options[index] : '';
  }
  return typeof sources.content === 'string' ? sources.content : '';
};

const compareAnnotationPosition = (a, b) => {
  if (FIELD_ORDER[a.field] !== FIELD_ORDER[b.field]) {
    return FIELD_ORDER[a.field] - FIELD_ORDER[b.field];
  }
  if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) {
    return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
  }
  if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
  return a.endIndex - b.endIndex;
};

const isOverlappingRange = (annotations, field, optionIndex, startIndex, endIndex) => (
  (Array.isArray(annotations) ? annotations : []).some((item) => {
    if (item?.field !== field) return false;
    if ((item?.optionIndex ?? null) !== (optionIndex ?? null)) return false;
    return startIndex < item.endIndex && endIndex > item.startIndex;
  })
);

const findTermRanges = (sourceText, term) => {
  if (!sourceText || !term) return [];

  const normalizedTerm = String(term || '').trim();
  const escapedTerm = escapeRegex(normalizedTerm).replace(/\s+/g, '\\s+');
  if (!escapedTerm) return [];

  const pattern = new RegExp(escapedTerm, 'giu');
  const ranges = [];
  let match = pattern.exec(sourceText);

  const firstTermChar = normalizedTerm.charAt(0);
  const lastTermChar = normalizedTerm.charAt(normalizedTerm.length - 1);
  const mustCheckStartBoundary = isWordCharacter(firstTermChar);
  const mustCheckEndBoundary = isWordCharacter(lastTermChar);

  while (match) {
    const startIndex = match.index;
    const endIndex = startIndex + match[0].length;
    const beforeChar = startIndex > 0 ? sourceText.charAt(startIndex - 1) : '';
    const afterChar = endIndex < sourceText.length ? sourceText.charAt(endIndex) : '';

    const invalidStart = mustCheckStartBoundary && isWordCharacter(beforeChar);
    const invalidEnd = mustCheckEndBoundary && isWordCharacter(afterChar);

    if (!invalidStart && !invalidEnd) {
      ranges.push({ startIndex, endIndex });
    }

    match = pattern.exec(sourceText);
  }

  return ranges;
};

const compareAutoAnnotationCandidate = (a, b) => {
  if (FIELD_ORDER[a.field] !== FIELD_ORDER[b.field]) {
    return FIELD_ORDER[a.field] - FIELD_ORDER[b.field];
  }
  if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) {
    return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
  }

  // Trong cùng vị trí, ưu tiên cụm dài hơn để không bị "ăn" mất cụm pháp lý đầy đủ.
  const lengthDiff = (b.endIndex - b.startIndex) - (a.endIndex - a.startIndex);
  if (lengthDiff !== 0) return lengthDiff;

  if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
  if (a.endIndex !== b.endIndex) return a.endIndex - b.endIndex;

  const idDiff = (a.dictionaryId || '').localeCompare((b.dictionaryId || ''), 'vi');
  if (idDiff !== 0) return idDiff;
  return (a.term || '').localeCompare((b.term || ''), 'vi');
};

const normalizeDictionarySnapshotItem = (item) => {
  const dictionaryId = sanitizeScalarId(item?.dictionaryId || item?.id || item?._id);
  const term = normalizeQuestionContent(item?.term);
  if (!dictionaryId || !term) return null;

  return {
    dictionaryId,
    term,
  };
};

// Chuẩn hóa snapshot thuật ngữ để mọi luồng (create/update/import) dùng chung cùng định dạng.
export const normalizeDictionaryAutoAnnotationSnapshot = (snapshot = []) => {
  const dictionaryMap = new Map();
  (Array.isArray(snapshot) ? snapshot : []).forEach((item) => {
    const normalized = normalizeDictionarySnapshotItem(item);
    if (!normalized) return;
    dictionaryMap.set(normalized.dictionaryId, normalized);
  });

  return Array.from(dictionaryMap.values()).sort((a, b) => {
    const lengthDiff = b.term.length - a.term.length;
    if (lengthDiff !== 0) return lengthDiff;

    const idDiff = a.dictionaryId.localeCompare(b.dictionaryId, 'vi');
    if (idDiff !== 0) return idDiff;

    return a.term.localeCompare(b.term, 'vi');
  });
};

// Sinh danh sách annotation tự động dựa trên snapshot từ điển và dữ liệu câu hỏi hiện tại.
export const buildAutoAnnotationsFromDictionarySnapshot = ({
  sources = {},
  annotations = [],
  dictionarySnapshot = [],
}) => {
  const normalizedSnapshot = normalizeDictionaryAutoAnnotationSnapshot(dictionarySnapshot);
  if (!normalizedSnapshot.length) return [];

  const normalizedSources = {
    content: typeof sources.content === 'string' ? sources.content : '',
    explanation: typeof sources.explanation === 'string' ? sources.explanation : '',
    options: Array.isArray(sources.options)
      ? sources.options.map((item) => (typeof item === 'string' ? item : ''))
      : [],
  };
  const baseAnnotations = Array.isArray(annotations) ? annotations : [];
  const candidates = [];
  const usedCandidateKeys = new Set();

  const pushCandidatesByField = (dictionaryItem, field, optionIndex = null) => {
    const source = getAnnotationSourceByField(normalizedSources, field, optionIndex);
    if (!source) return;

    const ranges = findTermRanges(source, dictionaryItem.term);
    ranges.forEach(({ startIndex, endIndex }) => {
      if (isOverlappingRange(baseAnnotations, field, optionIndex, startIndex, endIndex)) return;

      const candidateKey = `${field}:${optionIndex ?? -1}:${startIndex}:${endIndex}:${dictionaryItem.dictionaryId}`;
      if (usedCandidateKeys.has(candidateKey)) return;
      usedCandidateKeys.add(candidateKey);

      candidates.push({
        term: source.slice(startIndex, endIndex),
        dictionaryId: dictionaryItem.dictionaryId,
        startIndex,
        endIndex,
        field,
        ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
      });
    });
  };

  normalizedSnapshot.forEach((dictionaryItem) => {
    pushCandidatesByField(dictionaryItem, ANNOTATION_FIELD.CONTENT);
    pushCandidatesByField(dictionaryItem, ANNOTATION_FIELD.EXPLANATION);
    normalizedSources.options.forEach((_, optionIndex) => {
      pushCandidatesByField(dictionaryItem, ANNOTATION_FIELD.OPTION, optionIndex);
    });
  });

  const acceptedAnnotations = [];
  const annotationScope = [...baseAnnotations];
  candidates
    .sort(compareAutoAnnotationCandidate)
    .forEach((candidate) => {
      if (
        isOverlappingRange(
          annotationScope,
          candidate.field,
          candidate.optionIndex ?? null,
          candidate.startIndex,
          candidate.endIndex
        )
      ) {
        return;
      }

      acceptedAnnotations.push(candidate);
      annotationScope.push(candidate);
    });

  return acceptedAnnotations.sort(compareAnnotationPosition);
};

// Chuẩn hóa annotations để dữ liệu lưu trữ có cấu trúc thống nhất và không trùng khoảng đánh dấu.
export const sanitizeAnnotations = (annotations = [], sources = {}) => {
  if (!Array.isArray(annotations)) return [];

  const usedRangesByField = new Map();
  const getUsedRanges = (fieldKey) => {
    if (!usedRangesByField.has(fieldKey)) {
      usedRangesByField.set(fieldKey, new Set());
    }
    return usedRangesByField.get(fieldKey);
  };

  return annotations
    .map((item) => {
      const field = normalizeAnnotationField(item?.field);
      const optionIndex = field === ANNOTATION_FIELD.OPTION
        ? normalizeOptionIndex(item?.optionIndex)
        : null;
      if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

      const source = getAnnotationSourceByField(sources, field, optionIndex);
      const sourceLength = source.length;
      const sourceLower = source.toLowerCase();
      const fieldKey = field === ANNOTATION_FIELD.OPTION
        ? `${ANNOTATION_FIELD.OPTION}:${optionIndex}`
        : field;
      const usedRanges = getUsedRanges(fieldKey);

      const term = normalizeQuestionContent(item?.term);
      const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
      if (!term) return null;

      let startIndex = Number(item?.startIndex);
      let endIndex = Number(item?.endIndex);
      const hasValidRange =
        Number.isInteger(startIndex) &&
        Number.isInteger(endIndex) &&
        startIndex >= 0 &&
        endIndex > startIndex &&
        (!source || endIndex <= sourceLength);

      // Tương thích dữ liệu cũ chưa có range: tìm vị trí đầu tiên của term.
      if (!hasValidRange && source) {
        const termLower = term.toLowerCase();
        let searchFrom = 0;
        let foundRange = null;

        while (searchFrom < sourceLength) {
          const foundAt = sourceLower.indexOf(termLower, searchFrom);
          if (foundAt < 0) break;

          const candidateStart = foundAt;
          const candidateEnd = foundAt + term.length;
          const rangeKey = `${candidateStart}:${candidateEnd}`;

          if (!usedRanges.has(rangeKey)) {
            foundRange = { startIndex: candidateStart, endIndex: candidateEnd };
            break;
          }

          searchFrom = foundAt + 1;
        }

        if (foundRange) {
          startIndex = foundRange.startIndex;
          endIndex = foundRange.endIndex;
        }
      }

      if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
      if (startIndex < 0 || endIndex <= startIndex) return null;
      if (source && endIndex > sourceLength) return null;

      const rangeKey = `${startIndex}:${endIndex}`;
      if (usedRanges.has(rangeKey)) return null;
      usedRanges.add(rangeKey);

      const termFromRange = source
        ? normalizeQuestionContent(source.slice(startIndex, endIndex))
        : '';
      const normalizedTerm = termFromRange || term;
      if (!normalizedTerm) return null;

      const normalizedAnnotation = {
        term: normalizedTerm,
        dictionaryId,
        startIndex,
        endIndex,
        field,
      };
      if (field === ANNOTATION_FIELD.OPTION) {
        normalizedAnnotation.optionIndex = optionIndex;
      }
      return normalizedAnnotation;
    })
    .filter(Boolean)
    .sort(compareAnnotationPosition);
};

// Chuyển dữ liệu câu hỏi từ DB sang dạng trả API, đồng thời hợp nhất chú thích từ nhiều nguồn.
export const mapFirestoreDoc = (doc) => {
  if (!doc) return null;

  const decodedContent = decodeTextWithAnnotationMarkup(doc.content || '');
  const decodedExplanation = decodeTextWithAnnotationMarkup(doc.explanation || '');
  const decodedOptionEntries = Array.isArray(doc.options)
    ? doc.options.map((option, index) => {
      const decodedOption = decodeTextWithAnnotationMarkup(option?.text || '');
      // Ưu tiên audioKey mới, đồng thời giữ fallback từ voiceUrl cũ để tương thích dữ liệu đã lưu trước đây.
      const optionAudioKey = sanitizeScalarId(option?.audioKey) || extractS3KeyFromUrl(option?.voiceUrl);
      return {
        option: {
          ...(typeof option?.toObject === 'function' ? option.toObject() : option),
          key: option?.key || String.fromCharCode(65 + index),
          text: decodedOption.text,
          isCorrect: Boolean(option?.isCorrect),
          audioKey: optionAudioKey,
          audioUrl: optionAudioKey ? buildS3ObjectUrl(optionAudioKey) : '',
        },
        annotations: decodedOption.annotations,
      };
    })
    : [];
  const decodedOptions = decodedOptionEntries.map((entry) => entry.option);

  const markerAnnotations = [
    ...decodedContent.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.CONTENT,
    })),
    ...decodedExplanation.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.EXPLANATION,
    })),
    ...decodedOptionEntries.flatMap((entry, optionIndex) =>
      entry.annotations.map((item) => ({
        ...item,
        field: ANNOTATION_FIELD.OPTION,
        optionIndex,
      }))
    ),
  ];

  const mergedAnnotationsMap = new Map();
  const pushAnnotation = (item) => {
    const field = normalizeAnnotationField(item?.field);
    const optionIndex = field === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(item?.optionIndex) : null;
    const startIndex = Number(item?.startIndex);
    const endIndex = Number(item?.endIndex);
    const term = normalizeQuestionContent(item?.term);
    const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
    if (!term) return;
    if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex <= startIndex) {
      return;
    }

    const key = `${field}:${optionIndex ?? -1}:${startIndex}:${endIndex}`;
    const current = mergedAnnotationsMap.get(key);
    if (!current) {
      mergedAnnotationsMap.set(key, {
        term,
        dictionaryId,
        startIndex,
        endIndex,
        field,
        ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
      });
      return;
    }

    // Giữ dictionaryId đã có; chỉ bổ sung khi bản ghi hiện tại chưa mang định danh.
    if (!current.dictionaryId && dictionaryId) {
      current.dictionaryId = dictionaryId;
    }
  };

  (Array.isArray(doc.annotations) ? doc.annotations : []).forEach(pushAnnotation);
  markerAnnotations.forEach(pushAnnotation);

  const mergedAnnotations = Array.from(mergedAnnotationsMap.values()).sort(compareAnnotationPosition);

  const normalizedStatus = sanitizeScalarId(doc?.status);
  // Tương thích dữ liệu cũ còn lưu voiceUrl: chỉ dùng để suy ra key, không ghi ngược lại field cũ.
  const audioKey = sanitizeScalarId(doc?.audioKey) || extractS3KeyFromUrl(doc?.voiceUrl);
  const status = QUESTION_STATUS_VALUES.has(normalizedStatus) ? normalizedStatus : 'active';

  return {
    id: doc.id || doc._id,
    content: decodedContent.text,
    options: decodedOptions,
    annotations: mergedAnnotations,
    explanation: decodedExplanation.text,
    isLawUpdating: Boolean(doc.isLawUpdating),
    isPriority: Boolean(doc.isPriority),
    status,
    youtubeUrl: doc.youtubeUrl || '',
    audioKey,
    // Trả thêm URL phát audio để frontend hiển thị player mà không phải tự nối CDN URL.
    audioUrl: audioKey ? buildS3ObjectUrl(audioKey) : '',
    category: doc.category,
    topicNumber: doc.topicNumber ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastEditedBy: doc.lastEditedBy || null,
  };
};

// Chuyển text thuần thành text có marker chú thích trước khi lưu DB.
export const buildStoredMultipleChoicePayload = ({
  content = '',
  explanation = '',
  options = [],
  annotations = [],
}) => {
  const contentAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.CONTENT);
  const explanationAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.EXPLANATION);

  const storedOptions = (Array.isArray(options) ? options : []).map((option, optionIndex) => ({
    ...option,
    text: encodeTextWithAnnotationMarkup(
      option?.text || '',
      getAnnotationsByField(annotations, ANNOTATION_FIELD.OPTION, optionIndex)
    ),
  }));

  return {
    content: encodeTextWithAnnotationMarkup(content, contentAnnotations),
    explanation: encodeTextWithAnnotationMarkup(explanation, explanationAnnotations),
    options: storedOptions,
  };
};
