import React from 'react';
import PropTypes from 'prop-types';

export const ANNOTATION_FIELD = {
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

const isValidRange = (startIndex, endIndex, sourceLength) => {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  return endIndex <= sourceLength;
};

const normalizeComparableText = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const doesRangeMatchTerm = (sourceText, startIndex, endIndex, term) => {
  if (!isValidRange(startIndex, endIndex, sourceText.length)) return false;
  const normalizedTerm = normalizeComparableText(term);
  if (!normalizedTerm) return false;

  const textFromRange = sourceText.slice(startIndex, endIndex);
  return normalizeComparableText(textFromRange) === normalizedTerm;
};

const findUnusedRangeByTerm = (sourceText, term, usedRanges) => {
  const source = typeof sourceText === 'string' ? sourceText : '';
  const normalizedTerm = typeof term === 'string' ? term.trim() : '';
  if (!source || !normalizedTerm) return null;

  const sourceLower = source.toLowerCase();
  const termLower = normalizedTerm.toLowerCase();
  let searchFrom = 0;

  while (searchFrom < source.length) {
    const foundAt = sourceLower.indexOf(termLower, searchFrom);
    if (foundAt < 0) return null;

    const startIndex = foundAt;
    const endIndex = foundAt + normalizedTerm.length;
    const rangeKey = `${startIndex}:${endIndex}`;

    if (!usedRanges.has(rangeKey)) {
      return { startIndex, endIndex };
    }

    searchFrom = foundAt + 1;
  }

  return null;
};

const resolveAnnotationField = (item) => {
  const rawField = typeof item?.field === 'string' ? item.field.trim() : '';
  if (!rawField) {
    return normalizeOptionIndex(item?.optionIndex) !== null
      ? ANNOTATION_FIELD.OPTION
      : ANNOTATION_FIELD.CONTENT;
  }
  return normalizeField(rawField);
};

const getScopedAnnotations = (annotations, field, optionIndex, sourceText) => {
  const sourceLength = sourceText.length;
  const normalizedField = normalizeField(field);
  const normalizedOptionIndex = normalizeOptionIndex(optionIndex);

  if (!Array.isArray(annotations) || sourceLength === 0) return [];

  const sorted = annotations
    .filter((item) => {
      const itemField = resolveAnnotationField(item);
      if (itemField !== normalizedField) return false;
      if (itemField !== ANNOTATION_FIELD.OPTION) return true;
      return normalizeOptionIndex(item?.optionIndex) === normalizedOptionIndex;
    })
    .map((item) => ({
      startIndex: Number(item?.startIndex),
      endIndex: Number(item?.endIndex),
      term: typeof item?.term === 'string' ? item.term.trim() : '',
      dictionaryId: typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
      definition: typeof item?.definition === 'string' ? item.definition.trim() : '',
    }))
    .sort((a, b) => {
      if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
      return a.endIndex - b.endIndex;
    });

  const scoped = [];
  const usedRanges = new Set();

  sorted.forEach((item) => {
    let startIndex = item.startIndex;
    let endIndex = item.endIndex;

    // Range bị lệch vì dữ liệu cũ thì suy luận lại bằng term.
    const hasValidRange = isValidRange(startIndex, endIndex, sourceLength);
    const isRangeMatching = hasValidRange && doesRangeMatchTerm(sourceText, startIndex, endIndex, item.term);
    if (!hasValidRange || !isRangeMatching) {
      const inferredRange = findUnusedRangeByTerm(sourceText, item.term, usedRanges);
      if (!inferredRange) return;
      startIndex = inferredRange.startIndex;
      endIndex = inferredRange.endIndex;
    }

    const rangeKey = `${startIndex}:${endIndex}`;
    if (usedRanges.has(rangeKey)) return;
    usedRanges.add(rangeKey);

    scoped.push({
      ...item,
      startIndex,
      endIndex,
    });
  });

  return scoped.sort((a, b) => {
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return a.endIndex - b.endIndex;
  });
};

const AnnotatedText = ({
  text = '',
  annotations = [],
  field = ANNOTATION_FIELD.CONTENT,
  optionIndex = null,
  termClassName = 'question-annotation-term',
}) => {
  const source = typeof text === 'string' ? text : '';
  if (!source) return null;

  const scoped = getScopedAnnotations(annotations, field, optionIndex, source);
  if (scoped.length === 0) return source;

  const nodes = [];
  let cursor = 0;

  scoped.forEach((item, index) => {
    if (item.startIndex > cursor) {
      nodes.push(
        <React.Fragment key={`text-${index}-${cursor}`}>
          {source.slice(cursor, item.startIndex)}
        </React.Fragment>
      );
    }

    const term = source.slice(item.startIndex, item.endIndex);
    nodes.push(
      <span
        key={`ann-${index}-${item.startIndex}-${item.endIndex}`}
        className={termClassName || 'question-annotation-term'}
        title={item.definition || undefined}
        data-dictionary-id={item.dictionaryId || ''}
      >
        {term}
      </span>
    );
    cursor = item.endIndex;
  });

  if (cursor < source.length) {
    nodes.push(
      <React.Fragment key={`text-tail-${cursor}`}>
        {source.slice(cursor)}
      </React.Fragment>
    );
  }

  return <>{nodes}</>;
};

AnnotatedText.propTypes = {
  text: PropTypes.string,
  annotations: PropTypes.arrayOf(PropTypes.shape({
    field: PropTypes.string,
    optionIndex: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    startIndex: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    endIndex: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    dictionaryId: PropTypes.string,
    definition: PropTypes.string,
  })),
  field: PropTypes.oneOf([
    ANNOTATION_FIELD.CONTENT,
    ANNOTATION_FIELD.OPTION,
    ANNOTATION_FIELD.EXPLANATION,
  ]),
  optionIndex: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  termClassName: PropTypes.string,
};

export default AnnotatedText;
