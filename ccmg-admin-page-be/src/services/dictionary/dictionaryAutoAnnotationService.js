import { decodeTextWithAnnotationMarkup } from '../../utils/annotationMarkup.js';
import { buildStoredQuestionPayloadWithMarkup } from '../../utils/questionAnnotationStorage.js';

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

  return Array.from(merged.values()).sort(compareAnnotationPosition);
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

const compareAutoAnnotationCandidate = (a, b) => {
  if (FIELD_ORDER[a.field] !== FIELD_ORDER[b.field]) {
    return FIELD_ORDER[a.field] - FIELD_ORDER[b.field];
  }
  if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) {
    return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
  }

  // Trong cùng một vùng, ưu tiên match dài hơn để hạn chế trường hợp thuật ngữ ngắn "ăn" mất thuật ngữ dài.
  const lengthDiff = (b.endIndex - b.startIndex) - (a.endIndex - a.startIndex);
  if (lengthDiff !== 0) return lengthDiff;

  if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
  if (a.endIndex !== b.endIndex) return a.endIndex - b.endIndex;

  // Tie-break cố định để kết quả ổn định qua nhiều lần chạy, không phụ thuộc thứ tự query DB.
  const dictionaryIdCompare = a.dictionaryId.localeCompare(b.dictionaryId, 'vi');
  if (dictionaryIdCompare !== 0) return dictionaryIdCompare;
  return a.term.localeCompare(b.term, 'vi');
};

const collectAutoAnnotationCandidates = ({
  annotations,
  sources,
  dictionaries,
}) => {
  const candidates = [];
  const seenCandidates = new Set();

  const pushByField = (dictionaryItem, field, optionIndex = null) => {
    const source = getSourceByField(sources, field, optionIndex);
    if (!source) return;

    const ranges = findTermRanges(source, dictionaryItem.term);
    ranges.forEach(({ startIndex, endIndex }) => {
      // Giữ nguyên nguyên tắc: không đè lên annotation có sẵn ngoài phạm vi dictionary đang sync.
      if (isOverlappingRange(annotations, field, optionIndex, startIndex, endIndex)) return;

      const candidateKey = [
        field,
        optionIndex ?? -1,
        startIndex,
        endIndex,
        dictionaryItem.dictionaryId,
      ].join(':');
      if (seenCandidates.has(candidateKey)) return;
      seenCandidates.add(candidateKey);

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

  (Array.isArray(dictionaries) ? dictionaries : []).forEach((dictionaryItem) => {
    if (!dictionaryItem?.enabled || !dictionaryItem?.term) return;

    pushByField(dictionaryItem, ANNOTATION_FIELD.CONTENT);
    pushByField(dictionaryItem, ANNOTATION_FIELD.EXPLANATION);
    sources.options.forEach((_, index) => pushByField(dictionaryItem, ANNOTATION_FIELD.OPTION, index));
  });

  return candidates;
};

const addAutoAnnotationsDeterministic = ({
  annotations,
  sources,
  dictionaries,
}) => {
  const nextAnnotations = [...annotations];
  let addedCount = 0;

  const candidates = collectAutoAnnotationCandidates({
    annotations,
    sources,
    dictionaries,
  }).sort(compareAutoAnnotationCandidate);

  candidates.forEach((candidate) => {
    if (
      isOverlappingRange(
        nextAnnotations,
        candidate.field,
        candidate.optionIndex ?? null,
        candidate.startIndex,
        candidate.endIndex
      )
    ) {
      return;
    }

    nextAnnotations.push(candidate);
    addedCount += 1;
  });

  nextAnnotations.sort(compareAnnotationPosition);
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

const DEFAULT_CURSOR_BATCH_SIZE = 200;
const EVENT_LOOP_YIELD_INTERVAL = 50;

const buildQuestionAnnotationSyncPatch = ({
  doc,
  dictionaries,
  affectedDictionaryIds,
}) => {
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

  const { nextAnnotations, addedCount } = addAutoAnnotationsDeterministic({
    annotations: withoutAffectedDictionaries,
    sources,
    dictionaries,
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

  if (!hasChanged) {
    return null;
  }

  return {
    update: {
      content: storedPayload.content,
      explanation: storedPayload.explanation,
      options: storedPayload.options,
      annotations: nextAnnotations,
      updatedAt: new Date(),
    },
    addedCount,
    removedCount,
  };
};

const yieldToEventLoop = async () => new Promise((resolve) => {
  setImmediate(resolve);
});

// Đồng bộ auto-annotate cho nhiều thuật ngữ trong một lần quét question để tối ưu hiệu năng.
export const syncBulkDictionaryAutoAnnotationForQuestions = async ({
  questionModel,
  dictionaries = [],
  batchSize = DEFAULT_CURSOR_BATCH_SIZE,
  guaranteeCoverage = true,
  onProgress = null,
}) => {
  const normalizedDictionaries = normalizeBulkDictionaryItems(dictionaries);
  const normalizedBatchSize = Number.isInteger(batchSize) && batchSize > 0
    ? Math.min(batchSize, 1000)
    : DEFAULT_CURSOR_BATCH_SIZE;
  const summary = {
    dictionaryCount: normalizedDictionaries.length,
    scannedQuestions: 0,
    primaryScannedQuestions: 0,
    rescannedQuestions: 0,
    updatedQuestions: 0,
    addedAnnotations: 0,
    removedAnnotations: 0,
  };
  const canReportProgress = typeof onProgress === 'function';
  let progressTargetTotal = 0;
  let progressProcessed = 0;

  const notifyProgress = async ({
    stage = '',
    processed = progressProcessed,
    total = progressTargetTotal,
    detail = null,
  } = {}) => {
    if (!canReportProgress) return;
    const safeTotal = Number.isInteger(total) && total >= 0 ? total : 0;
    const safeProcessed = Number.isInteger(processed) && processed >= 0 ? processed : 0;
    const percent = safeTotal > 0 ? Math.min(100, Math.round((safeProcessed / safeTotal) * 100)) : 0;
    await onProgress({
      stage,
      processed: safeProcessed,
      total: safeTotal,
      percent,
      detail,
    });
  };

  if (!questionModel || normalizedDictionaries.length === 0) {
    return summary;
  }

  const affectedDictionaryIds = new Set(normalizedDictionaries.map((item) => item.dictionaryId));
  // Dùng mốc bắt đầu để quét bù các bản ghi thay đổi trong lúc job đang chạy.
  const syncStartedAt = new Date();
  const firstPassTotal = await questionModel.countDocuments({});
  progressTargetTotal = firstPassTotal;
  await notifyProgress({
    stage: 'primary_scan',
    processed: 0,
    total: progressTargetTotal,
    detail: {
      dictionaryCount: summary.dictionaryCount,
      pass: 1,
      totalPasses: guaranteeCoverage ? 2 : 1,
    },
  });

  const syncByQuery = async (query = {}, { isRescan = false, pass = 1, totalPasses = 1 } = {}) => {
    const cursor = questionModel
      .find(
        query,
        '_id content explanation options annotations updatedAt'
      )
      .sort({ _id: 1 })
      .lean()
      .cursor({ batchSize: normalizedBatchSize });

    let processedCount = 0;
    let pendingOps = [];

    for await (const doc of cursor) {
      processedCount += 1;
      summary.scannedQuestions += 1;
      if (isRescan) {
        summary.rescannedQuestions += 1;
      } else {
        summary.primaryScannedQuestions += 1;
      }
      progressProcessed += 1;

      const patch = buildQuestionAnnotationSyncPatch({
        doc,
        dictionaries: normalizedDictionaries,
        affectedDictionaryIds,
      });

      if (patch) {
        summary.updatedQuestions += 1;
        summary.addedAnnotations += patch.addedCount;
        summary.removedAnnotations += patch.removedCount;

        pendingOps.push({
          updateOne: {
            filter: { _id: doc._id },
            update: {
              $set: patch.update,
            },
          },
        });
      }

      if (pendingOps.length >= normalizedBatchSize) {
        await questionModel.bulkWrite(pendingOps, { ordered: false });
        pendingOps = [];
      }

      if (processedCount % 10 === 0) {
        await notifyProgress({
          stage: isRescan ? 'rescan' : 'primary_scan',
          processed: progressProcessed,
          total: progressTargetTotal,
          detail: {
            pass,
            totalPasses,
            updatedQuestions: summary.updatedQuestions,
          },
        });
      }

      if (processedCount % EVENT_LOOP_YIELD_INTERVAL === 0) {
        // Chủ động nhường event loop để các request polling không bị nghẽn quá lâu.
        await yieldToEventLoop();
      }
    }

    if (pendingOps.length > 0) {
      await questionModel.bulkWrite(pendingOps, { ordered: false });
    }

    await notifyProgress({
      stage: isRescan ? 'rescan' : 'primary_scan',
      processed: progressProcessed,
      total: progressTargetTotal,
      detail: {
        pass,
        totalPasses,
        updatedQuestions: summary.updatedQuestions,
      },
    });
  };

  await syncByQuery({}, {
    isRescan: false,
    pass: 1,
    totalPasses: guaranteeCoverage ? 2 : 1,
  });

  if (guaranteeCoverage) {
    // Quét bù các bản ghi bị chỉnh sửa sau khi job bắt đầu để giảm rủi ro bỏ sót.
    const rescanTotal = await questionModel.countDocuments({
      updatedAt: { $gt: syncStartedAt },
    });
    progressTargetTotal += rescanTotal;
    await notifyProgress({
      stage: 'rescan',
      processed: progressProcessed,
      total: progressTargetTotal,
      detail: {
        pass: 2,
        totalPasses: 2,
        rescanTotal,
      },
    });

    await syncByQuery({
      updatedAt: { $gt: syncStartedAt },
    }, {
      isRescan: true,
      pass: 2,
      totalPasses: 2,
    });
  }

  await notifyProgress({
    stage: 'completed',
    processed: progressTargetTotal,
    total: progressTargetTotal,
    detail: {
      updatedQuestions: summary.updatedQuestions,
    },
  });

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
