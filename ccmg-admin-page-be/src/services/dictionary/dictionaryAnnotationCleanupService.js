import { countAnnotationMarkupByDictionaryId, stripAnnotationMarkupByDictionaryId } from '../../utils/annotationMarkup.js';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createDictionaryMarkerRegex = (dictionaryId) => {
  const normalizedId = sanitizeId(dictionaryId);
  if (!normalizedId) return null;
  return new RegExp(`\\{\\{[^{}]*-\\s*${escapeRegex(normalizedId)}\\s*\\}\\}`, 'i');
};

const stripAnnotationArrayByDictionaryId = (annotations = [], dictionaryId = '') => {
  const normalizedId = sanitizeId(dictionaryId);
  const source = Array.isArray(annotations) ? annotations : [];
  if (!normalizedId || source.length === 0) {
    return {
      nextAnnotations: source,
      removedCount: 0,
    };
  }

  let removedCount = 0;
  const nextAnnotations = source.filter((item) => {
    const annotationDictionaryId = sanitizeId(item?.dictionaryId);
    if (annotationDictionaryId && annotationDictionaryId === normalizedId) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  return {
    nextAnnotations,
    removedCount,
  };
};

const cleanupQuestionDocByDictionaryId = (doc = {}, dictionaryId = '') => {
  const normalizedId = sanitizeId(dictionaryId);
  if (!normalizedId) {
    return {
      changed: false,
      updateData: {},
      removedAnnotationCount: 0,
      removedMarkerCount: 0,
    };
  }

  const { nextAnnotations, removedCount } = stripAnnotationArrayByDictionaryId(doc.annotations, normalizedId);
  const content = typeof doc.content === 'string' ? doc.content : '';
  const explanation = typeof doc.explanation === 'string' ? doc.explanation : '';
  const options = Array.isArray(doc.options) ? doc.options : [];

  const contentMarkerCount = countAnnotationMarkupByDictionaryId(content, normalizedId);
  const explanationMarkerCount = countAnnotationMarkupByDictionaryId(explanation, normalizedId);

  let optionsMarkerCount = 0;
  const nextOptions = options.map((option) => {
    const optionText = typeof option?.text === 'string' ? option.text : '';
    const markerCount = countAnnotationMarkupByDictionaryId(optionText, normalizedId);
    optionsMarkerCount += markerCount;
    if (markerCount === 0) return option;

    return {
      ...option,
      text: stripAnnotationMarkupByDictionaryId(optionText, normalizedId),
    };
  });

  const nextContent = contentMarkerCount > 0 ? stripAnnotationMarkupByDictionaryId(content, normalizedId) : content;
  const nextExplanation = explanationMarkerCount > 0
    ? stripAnnotationMarkupByDictionaryId(explanation, normalizedId)
    : explanation;

  const annotationsChanged = removedCount > 0;
  const contentChanged = nextContent !== content;
  const explanationChanged = nextExplanation !== explanation;
  const optionsChanged = nextOptions.some((option, index) => option !== options[index]);
  const changed = annotationsChanged || contentChanged || explanationChanged || optionsChanged;

  if (!changed) {
    return {
      changed: false,
      updateData: {},
      removedAnnotationCount: 0,
      removedMarkerCount: 0,
    };
  }

  return {
    changed: true,
    updateData: {
      annotations: nextAnnotations,
      content: nextContent,
      explanation: nextExplanation,
      options: nextOptions,
      updatedAt: new Date(),
    },
    removedAnnotationCount: removedCount,
    removedMarkerCount: contentMarkerCount + explanationMarkerCount + optionsMarkerCount,
  };
};

const cleanupEssayDocByDictionaryId = (doc = {}, dictionaryId = '') => {
  const normalizedId = sanitizeId(dictionaryId);
  if (!normalizedId) {
    return {
      changed: false,
      updateData: {},
      removedAnnotationCount: 0,
      removedMarkerCount: 0,
    };
  }

  const { nextAnnotations, removedCount } = stripAnnotationArrayByDictionaryId(doc.annotations, normalizedId);
  const content = typeof doc.content === 'string' ? doc.content : '';
  const contentMarkerCount = countAnnotationMarkupByDictionaryId(content, normalizedId);
  const nextContent = contentMarkerCount > 0 ? stripAnnotationMarkupByDictionaryId(content, normalizedId) : content;

  const annotationsChanged = removedCount > 0;
  const contentChanged = nextContent !== content;
  const changed = annotationsChanged || contentChanged;

  if (!changed) {
    return {
      changed: false,
      updateData: {},
      removedAnnotationCount: 0,
      removedMarkerCount: 0,
    };
  }

  return {
    changed: true,
    updateData: {
      annotations: nextAnnotations,
      content: nextContent,
      updatedAt: new Date(),
    },
    removedAnnotationCount: removedCount,
    removedMarkerCount: contentMarkerCount,
  };
};

// Gỡ toàn bộ chú thích liên quan đến dictionaryId trong questions/essays.
export const cleanupDictionaryReferencesByModels = async ({
  questionModel,
  essayModel,
  dictionaryId,
}) => {
  const normalizedId = sanitizeId(dictionaryId);
  const markerRegex = createDictionaryMarkerRegex(normalizedId);

  const summary = {
    dictionaryId: normalizedId,
    questions: {
      matched: 0,
      updated: 0,
      removedAnnotations: 0,
      removedMarkers: 0,
    },
    essays: {
      matched: 0,
      updated: 0,
      removedAnnotations: 0,
      removedMarkers: 0,
    },
  };

  if (!normalizedId || !questionModel || !essayModel) {
    return summary;
  }

  const questionFilter = {
    $or: [
      { 'annotations.dictionaryId': normalizedId },
      ...(markerRegex
        ? [
          { content: { $regex: markerRegex } },
          { explanation: { $regex: markerRegex } },
          { 'options.text': { $regex: markerRegex } },
        ]
        : []),
    ],
  };
  const essayFilter = {
    $or: [
      { 'annotations.dictionaryId': normalizedId },
      ...(markerRegex ? [{ content: { $regex: markerRegex } }] : []),
    ],
  };

  const [questionDocs, essayDocs] = await Promise.all([
    questionModel.find(questionFilter, '_id annotations content explanation options').lean(),
    essayModel.find(essayFilter, '_id annotations content').lean(),
  ]);

  summary.questions.matched = questionDocs.length;
  summary.essays.matched = essayDocs.length;

  const questionBulkOps = [];
  questionDocs.forEach((doc) => {
    const cleanupResult = cleanupQuestionDocByDictionaryId(doc, normalizedId);
    if (!cleanupResult.changed) return;

    summary.questions.updated += 1;
    summary.questions.removedAnnotations += cleanupResult.removedAnnotationCount;
    summary.questions.removedMarkers += cleanupResult.removedMarkerCount;
    questionBulkOps.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: cleanupResult.updateData },
      },
    });
  });

  const essayBulkOps = [];
  essayDocs.forEach((doc) => {
    const cleanupResult = cleanupEssayDocByDictionaryId(doc, normalizedId);
    if (!cleanupResult.changed) return;

    summary.essays.updated += 1;
    summary.essays.removedAnnotations += cleanupResult.removedAnnotationCount;
    summary.essays.removedMarkers += cleanupResult.removedMarkerCount;
    essayBulkOps.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: cleanupResult.updateData },
      },
    });
  });

  if (questionBulkOps.length > 0) {
    await questionModel.bulkWrite(questionBulkOps, { ordered: false });
  }
  if (essayBulkOps.length > 0) {
    await essayModel.bulkWrite(essayBulkOps, { ordered: false });
  }

  return summary;
};

export default {
  cleanupDictionaryReferencesByModels,
};
