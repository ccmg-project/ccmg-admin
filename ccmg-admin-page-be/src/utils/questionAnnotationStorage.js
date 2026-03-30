import { encodeTextWithAnnotationMarkup } from './annotationMarkup.js';

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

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

const getAnnotationsByField = (annotations = [], field, optionIndex = null) =>
  (Array.isArray(annotations) ? annotations : []).filter((item) => {
    const normalizedField = normalizeField(item?.field);
    if (field === ANNOTATION_FIELD.OPTION) {
      return normalizedField === ANNOTATION_FIELD.OPTION
        && normalizeOptionIndex(item?.optionIndex) === optionIndex;
    }
    return normalizedField === field;
  });

export const buildStoredQuestionPayloadWithMarkup = (input = {}) => {
  const {
    content,
    explanation,
    options,
    annotations = [],
  } = input && typeof input === 'object' ? input : {};
  const hasContent = typeof content === 'string';
  const hasExplanation = typeof explanation === 'string';
  const hasOptions = Array.isArray(options);
  const contentAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.CONTENT);
  const explanationAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.EXPLANATION);
  const hasOptionAnnotations = (Array.isArray(annotations) ? annotations : []).some(
    (item) => normalizeField(item?.field) === ANNOTATION_FIELD.OPTION
  );

  const result = {};

  if (hasContent || contentAnnotations.length > 0) {
    result.content = encodeTextWithAnnotationMarkup(
      hasContent ? content : '',
      contentAnnotations
    );
  }

  if (hasExplanation || explanationAnnotations.length > 0) {
    result.explanation = encodeTextWithAnnotationMarkup(
      hasExplanation ? explanation : '',
      explanationAnnotations
    );
  }

  if (hasOptions || hasOptionAnnotations) {
    const safeOptions = hasOptions ? options : [];
    result.options = safeOptions.map((option, optionIndex) => ({
      ...option,
      text: encodeTextWithAnnotationMarkup(
        typeof option?.text === 'string' ? option.text : '',
        getAnnotationsByField(annotations, ANNOTATION_FIELD.OPTION, optionIndex)
      ),
    }));
  }

  return result;
};

export const buildStoredEssayPayloadWithMarkup = (input = {}) => {
  const {
    content,
    annotations = [],
  } = input && typeof input === 'object' ? input : {};

  const hasContent = typeof content === 'string';
  const contentAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.CONTENT);

  const result = {};
  if (hasContent || contentAnnotations.length > 0) {
    result.content = encodeTextWithAnnotationMarkup(
      hasContent ? content : '',
      contentAnnotations
    );
  }

  return result;
};

export default {
  buildStoredQuestionPayloadWithMarkup,
  buildStoredEssayPayloadWithMarkup,
};
