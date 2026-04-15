import { decodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import { buildStoredQuestionPayloadWithMarkup } from '../utils/questionAnnotationStorage.js';

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const FIELD_ORDER = {
  [ANNOTATION_FIELD.CONTENT]: 0,
  [ANNOTATION_FIELD.OPTION]: 1,
  [ANNOTATION_FIELD.EXPLANATION]: 2,
};

const sanitizeId = (value) => (
  typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : ''
);

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isWordCharacter = (char) => Boolean(char) && /[\p{L}\p{N}_]/u.test(char);

const normalizeField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

const getSourceByField = (sources, field, optionIndex = null) => {
  if (field === ANNOTATION_FIELD.EXPLANATION) return sources.explanation;
  if (field === ANNOTATION_FIELD.OPTION) return sources.options[optionIndex] || '';
  return sources.content;
};

const isRangeValid = (source, startIndex, endIndex) => (
  Number.isInteger(startIndex)
  && Number.isInteger(endIndex)
  && startIndex >= 0
  && endIndex > startIndex
  && endIndex <= source.length
);

const pushMergedAnnotation = (container, item, sources) => {
  const field = normalizeField(item?.field);
  const optionIndex = field === ANNOTATION_FIELD.OPTION
    ? normalizeOptionIndex(item?.optionIndex)
    : null;
  if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return;

  const dictionaryId = sanitizeId(item?.dictionaryId);
  const source = getSourceByField(sources, field, optionIndex);
  if (!source) return;

  const startIndex = Number(item?.startIndex);
  const endIndex = Number(item?.endIndex);
  if (!isRangeValid(source, startIndex, endIndex)) return;

  const termFromRange = source.slice(startIndex, endIndex);
  const term = String(termFromRange || item?.term || '').trim();
  if (!term) return;

  const key = `${field}:${optionIndex ?? -1}:${startIndex}:${endIndex}:${dictionaryId}`;
  if (container.has(key)) return;

  container.set(key, {
    term,
    dictionaryId,
    startIndex,
    endIndex,
    field,
    ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
  });
};

const extractMarkerAnnotations = (doc) => {
  const decodedContent = decodeTextWithAnnotationMarkup(doc?.content || '');
  const decodedExplanation = decodeTextWithAnnotationMarkup(doc?.explanation || '');
  const decodedOptions = Array.isArray(doc?.options)
    ? doc.options.map((option, index) => {
      const decodedOption = decodeTextWithAnnotationMarkup(option?.text || '');
      return {
        option: {
          ...option,
          key: option?.key || String.fromCharCode(65 + index),
          text: decodedOption.text,
          isCorrect: Boolean(option?.isCorrect),
        },
        annotations: decodedOption.annotations,
      };
    })
    : [];

  return {
    content: decodedContent.text,
    explanation: decodedExplanation.text,
    options: decodedOptions.map((item) => item.option),
    markerAnnotations: [
      ...decodedContent.annotations.map((item) => ({ ...item, field: ANNOTATION_FIELD.CONTENT })),
      ...decodedExplanation.annotations.map((item) => ({ ...item, field: ANNOTATION_FIELD.EXPLANATION })),
      ...decodedOptions.flatMap((item, optionIndex) => (
        item.annotations.map((annotation) => ({
          ...annotation,
          field: ANNOTATION_FIELD.OPTION,
          optionIndex,
        }))
      )),
    ],
  };
};

const mergeAllAnnotations = (doc, sources) => {
  const merged = new Map();

  (Array.isArray(doc?.annotations) ? doc.annotations : []).forEach((item) => {
    pushMergedAnnotation(merged, item, sources);
  });

  (Array.isArray(sources.markerAnnotations) ? sources.markerAnnotations : []).forEach((item) => {
    pushMergedAnnotation(merged, item, sources);
  });

  return Array.from(merged.values()).sort((a, b) => {
    if (FIELD_ORDER[a.field] !== FIELD_ORDER[b.field]) {
      return FIELD_ORDER[a.field] - FIELD_ORDER[b.field];
    }
    if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) {
      return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
    }
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return a.endIndex - b.endIndex;
  });
};

const isOverlappingRange = (annotations, field, optionIndex, startIndex, endIndex) => (
  annotations.some((item) => {
    if (item.field !== field) return false;
    if ((item.optionIndex ?? null) !== (optionIndex ?? null)) return false;
    return startIndex < item.endIndex && endIndex > item.startIndex;
  })
);

const findTermRanges = (sourceText, term) => {
  if (!sourceText || !term) return [];

  const escapedTerm = escapeRegex(term.trim()).replace(/\s+/g, '\\s+');
  if (!escapedTerm) return [];

  const pattern = new RegExp(escapedTerm, 'giu');
  const ranges = [];
  let match = pattern.exec(sourceText);

  const firstTermChar = term.trim().charAt(0);
  const lastTermChar = term.trim().charAt(term.trim().length - 1);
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

const addAutoAnnotations = ({ annotations, sources, dictionaryId, term }) => {
  const nextAnnotations = [...annotations];
  let addedCount = 0;

  const pushByField = (field, optionIndex = null) => {
    const source = getSourceByField(sources, field, optionIndex);
    if (!source) return;

    const ranges = findTermRanges(source, term);
    ranges.forEach(({ startIndex, endIndex }) => {
      if (isOverlappingRange(nextAnnotations, field, optionIndex, startIndex, endIndex)) return;

      nextAnnotations.push({
        term: source.slice(startIndex, endIndex),
        dictionaryId,
        startIndex,
        endIndex,
        field,
        ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
      });
      addedCount += 1;
    });
  };

  pushByField(ANNOTATION_FIELD.CONTENT);
  pushByField(ANNOTATION_FIELD.EXPLANATION);
  sources.options.forEach((_, index) => pushByField(ANNOTATION_FIELD.OPTION, index));

  nextAnnotations.sort((a, b) => {
    if (FIELD_ORDER[a.field] !== FIELD_ORDER[b.field]) {
      return FIELD_ORDER[a.field] - FIELD_ORDER[b.field];
    }
    if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) {
      return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
    }
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return a.endIndex - b.endIndex;
  });

  return { nextAnnotations, addedCount };
};

const normalizeBulkDictionaryItems = (dictionaries = []) => {
  const mapByDictionaryId = new Map();

  (Array.isArray(dictionaries) ? dictionaries : []).forEach((item) => {
    const dictionaryId = sanitizeId(item?.dictionaryId || item?.id);
    if (!dictionaryId) return;

    mapByDictionaryId.set(dictionaryId, {
      dictionaryId,
      term: String(item?.term || '').trim(),
      enabled: Boolean(item?.enabled),
    });
  });

  return Array.from(mapByDictionaryId.values());
};

// Đồng bộ auto-annotate cho nhiều thuật ngữ trong một lần quét question để tối ưu hiệu năng.
export const syncBulkDictionaryAutoAnnotationForQuestions = async ({
  questionModel,
  dictionaries = [],
}) => {
  const normalizedDictionaries = normalizeBulkDictionaryItems(dictionaries);
  const summary = {
    dictionaryCount: normalizedDictionaries.length,
    scannedQuestions: 0,
    updatedQuestions: 0,
    addedAnnotations: 0,
    removedAnnotations: 0,
  };

  if (!questionModel || normalizedDictionaries.length === 0) {
    return summary;
  }

  const affectedDictionaryIds = new Set(normalizedDictionaries.map((item) => item.dictionaryId));
  const docs = await questionModel.find({}, '_id content explanation options annotations').lean();
  summary.scannedQuestions = docs.length;

  const bulkOps = [];
  docs.forEach((doc) => {
    const decoded = extractMarkerAnnotations(doc);
    const sources = {
      content: decoded.content || '',
      explanation: decoded.explanation || '',
      options: Array.isArray(decoded.options) ? decoded.options.map((item) => item?.text || '') : [],
      markerAnnotations: decoded.markerAnnotations || [],
    };

    const mergedAnnotations = mergeAllAnnotations(doc, sources);
    const withoutAffectedDictionaries = mergedAnnotations.filter(
      (item) => !affectedDictionaryIds.has(sanitizeId(item.dictionaryId))
    );
    const removedCount = mergedAnnotations.length - withoutAffectedDictionaries.length;

    let nextAnnotations = withoutAffectedDictionaries;
    let addedCount = 0;

    normalizedDictionaries.forEach((dictionaryItem) => {
      if (!dictionaryItem.enabled || !dictionaryItem.term) return;

      const addResult = addAutoAnnotations({
        annotations: nextAnnotations,
        sources,
        dictionaryId: dictionaryItem.dictionaryId,
        term: dictionaryItem.term,
      });
      nextAnnotations = addResult.nextAnnotations;
      addedCount += addResult.addedCount;
    });

    const storedPayload = buildStoredQuestionPayloadWithMarkup({
      content: sources.content,
      explanation: sources.explanation,
      options: decoded.options,
      annotations: nextAnnotations,
    });

    const currentContent = typeof doc.content === 'string' ? doc.content : '';
    const currentExplanation = typeof doc.explanation === 'string' ? doc.explanation : '';
    const currentOptionsJson = JSON.stringify(Array.isArray(doc.options) ? doc.options : []);
    const nextOptionsJson = JSON.stringify(Array.isArray(storedPayload.options) ? storedPayload.options : []);
    const currentAnnotationsJson = JSON.stringify(Array.isArray(doc.annotations) ? doc.annotations : []);
    const nextAnnotationsJson = JSON.stringify(nextAnnotations);

    const hasChanged = (
      storedPayload.content !== currentContent
      || storedPayload.explanation !== currentExplanation
      || nextOptionsJson !== currentOptionsJson
      || nextAnnotationsJson !== currentAnnotationsJson
    );

    if (!hasChanged) return;

    summary.updatedQuestions += 1;
    summary.addedAnnotations += addedCount;
    summary.removedAnnotations += removedCount;

    bulkOps.push({
      updateOne: {
        filter: { _id: doc._id },
        update: {
          $set: {
            content: storedPayload.content,
            explanation: storedPayload.explanation,
            options: storedPayload.options,
            annotations: nextAnnotations,
            updatedAt: new Date(),
          },
        },
      },
    });
  });

  if (bulkOps.length > 0) {
    await questionModel.bulkWrite(bulkOps, { ordered: false });
  }

  return summary;
};

// Đồng bộ auto-annotate cho 1 thuật ngữ, bọc lại từ hàm bulk để tái sử dụng logic.
export const syncDictionaryAutoAnnotationForQuestions = async ({
  questionModel,
  dictionaryId,
  term,
  enabled,
}) => {
  const normalizedDictionaryId = sanitizeId(dictionaryId);
  const normalizedTerm = String(term || '').trim();

  const summary = {
    dictionaryId: normalizedDictionaryId,
    term: normalizedTerm,
    enabled: Boolean(enabled),
    scannedQuestions: 0,
    updatedQuestions: 0,
    addedAnnotations: 0,
    removedAnnotations: 0,
  };

  if (!questionModel || !normalizedDictionaryId) {
    return summary;
  }

  const bulkSummary = await syncBulkDictionaryAutoAnnotationForQuestions({
    questionModel,
    dictionaries: [{
      dictionaryId: normalizedDictionaryId,
      term: normalizedTerm,
      enabled: Boolean(enabled),
    }],
  });

  return {
    ...summary,
    scannedQuestions: bulkSummary.scannedQuestions,
    updatedQuestions: bulkSummary.updatedQuestions,
    addedAnnotations: bulkSummary.addedAnnotations,
    removedAnnotations: bulkSummary.removedAnnotations,
  };
};

export default {
  syncBulkDictionaryAutoAnnotationForQuestions,
  syncDictionaryAutoAnnotationForQuestions,
};
