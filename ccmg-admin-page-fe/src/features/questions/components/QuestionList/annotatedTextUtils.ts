export const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
} as const;

export type AnnotationField = (typeof ANNOTATION_FIELD)[keyof typeof ANNOTATION_FIELD];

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
