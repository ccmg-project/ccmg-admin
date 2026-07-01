import React from 'react';

export const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
} as const;

export type AnnotationField = (typeof ANNOTATION_FIELD)[keyof typeof ANNOTATION_FIELD];

export type TextAnnotation = {
  field?: string;
  optionIndex?: number | string | null;
  startIndex?: number | string;
  endIndex?: number | string;
  term?: string;
  dictionaryId?: string;
  definition?: string;
  [key: string]: unknown;
};

type ScopedAnnotation = {
  startIndex: number;
  endIndex: number;
  term: string;
  dictionaryId: string;
  definition: string;
};

type AnnotatedTextProps = {
  text?: string;
  annotations?: TextAnnotation[];
  field?: AnnotationField | string;
  optionIndex?: number | string | null;
  termClassName?: string;
};

const MARKUP_REGEX = /(?:\{\{([^{}]+)\}\})|(?:\[\(([^()]+)\)\])/g;
const MARKUP_SEPARATOR = ' - ';

export const stripAnnotationMarkup = (rawText: string): string => {
  if (!rawText) return '';
  return rawText.replace(MARKUP_REGEX, (fullMatch, match1, match2) => {
    const markerBody = match1 || match2;
    if (!markerBody) return fullMatch;
    const separatorIndex = markerBody.lastIndexOf(MARKUP_SEPARATOR);
    if (separatorIndex <= 0) return fullMatch;
    return markerBody.slice(0, separatorIndex).trim();
  });
};

const normalizeField = (value?: string): AnnotationField => {
  // Chuẩn hóa field để dữ liệu cũ hoặc thiếu field vẫn được gom đúng phạm vi.
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value?: number | string | null): number | null => {
  // Chỉ nhận index hợp lệ để tránh highlight nhầm giữa các đáp án.
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

const isValidRange = (startIndex: number, endIndex: number, sourceLength: number): boolean => {
  // Range phải nằm trong giới hạn nội dung và có độ dài dương.
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  return endIndex <= sourceLength;
};

const normalizeComparableText = (value: unknown): string =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const doesRangeMatchTerm = (
  sourceText: string,
  startIndex: number,
  endIndex: number,
  term: string
): boolean => {
  // Đối chiếu lại term để phát hiện annotation lệch index sau khi nội dung thay đổi.
  if (!isValidRange(startIndex, endIndex, sourceText.length)) return false;
  const normalizedTerm = normalizeComparableText(term);
  if (!normalizedTerm) return false;

  return normalizeComparableText(sourceText.slice(startIndex, endIndex)) === normalizedTerm;
};

const findUnusedRangeByTerm = (
  sourceText: string,
  term: string,
  usedRanges: Set<string>
): Pick<ScopedAnnotation, 'startIndex' | 'endIndex'> | null => {
  // Suy luận lại range theo term để vẫn hiển thị được chú thích khi index cũ không còn chính xác.
  const normalizedTerm = term.trim();
  if (!sourceText || !normalizedTerm) return null;

  const sourceLower = sourceText.toLowerCase();
  const termLower = normalizedTerm.toLowerCase();
  let searchFrom = 0;

  while (searchFrom < sourceText.length) {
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

const resolveAnnotationField = (item: TextAnnotation): AnnotationField => {
  // Dữ liệu cũ có thể thiếu field, optionIndex được dùng làm tín hiệu cho chú thích đáp án.
  const rawField = typeof item.field === 'string' ? item.field.trim() : '';
  if (!rawField) {
    return normalizeOptionIndex(item.optionIndex) !== null
      ? ANNOTATION_FIELD.OPTION
      : ANNOTATION_FIELD.CONTENT;
  }
  return normalizeField(rawField);
};

const getScopedAnnotations = (
  annotations: TextAnnotation[],
  field: AnnotationField | string,
  optionIndex: number | string | null | undefined,
  sourceText: string
): ScopedAnnotation[] => {
  // Lọc annotation theo vùng hiển thị để không trộn nội dung câu hỏi, đáp án và giải thích.
  const sourceLength = sourceText.length;
  const normalizedField = normalizeField(field);
  const normalizedOptionIndex = normalizeOptionIndex(optionIndex);

  if (!Array.isArray(annotations) || sourceLength === 0) return [];

  const sorted = annotations
    .filter((item) => {
      const itemField = resolveAnnotationField(item);
      if (itemField !== normalizedField) return false;
      if (itemField !== ANNOTATION_FIELD.OPTION) return true;
      return normalizeOptionIndex(item.optionIndex) === normalizedOptionIndex;
    })
    .map<ScopedAnnotation>((item) => ({
      startIndex: Number(item.startIndex),
      endIndex: Number(item.endIndex),
      term: typeof item.term === 'string' ? item.term.trim() : '',
      dictionaryId: typeof item.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
      definition: typeof item.definition === 'string' ? item.definition.trim() : '',
    }))
    .sort((first, second) => {
      if (first.startIndex !== second.startIndex) return first.startIndex - second.startIndex;
      return first.endIndex - second.endIndex;
    });

  const scoped: ScopedAnnotation[] = [];
  const usedRanges = new Set<string>();

  sorted.forEach((item) => {
    let { startIndex, endIndex } = item;

    // Range không hợp lệ được suy luận lại bằng term để tránh bỏ sót highlight có thể khôi phục.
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

  return scoped.sort((first, second) => {
    if (first.startIndex !== second.startIndex) return first.startIndex - second.startIndex;
    return first.endIndex - second.endIndex;
  });
};

const AnnotatedText = ({
  text = '',
  annotations = [],
  field = ANNOTATION_FIELD.CONTENT,
  optionIndex = null,
  termClassName = 'question-annotation-term',
}: AnnotatedTextProps): React.ReactElement | null => {
  // Component loại bỏ các marker {{...}} từ text gốc và dựa vào mảng annotations để render highlight
  const rawText = typeof text === 'string' ? text : '';
  const source = stripAnnotationMarkup(rawText);
  if (!source) return null;

  const scoped = getScopedAnnotations(annotations, field, optionIndex, source);
  if (scoped.length === 0) return <>{source}</>;

  const nodes: React.ReactNode[] = [];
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

export default AnnotatedText;
