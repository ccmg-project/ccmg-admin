const MARKUP_REGEX = /\{\{([^{}]+)\}\}/g;
const MARKUP_SEPARATOR = ' - ';

const isValidRange = (startIndex, endIndex, sourceLength) => {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  return endIndex <= sourceLength;
};

const parseMarkerPayload = (payload = '') => {
  const raw = String(payload || '').trim();
  if (!raw) return null;

  const separatorIndex = raw.lastIndexOf(MARKUP_SEPARATOR);
  if (separatorIndex <= 0) return null;

  const term = raw.slice(0, separatorIndex).trim();
  const dictionaryId = raw.slice(separatorIndex + MARKUP_SEPARATOR.length).trim();

  if (!term || !dictionaryId) return null;
  return { term, dictionaryId };
};

const sanitizeId = (value) => (
  typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : ''
);

// Gắn marker chú thích vào text để lưu DB theo định dạng {{term - dictionaryId}}.
export const encodeTextWithAnnotationMarkup = (sourceText = '', annotations = []) => {
  const source = typeof sourceText === 'string' ? sourceText : '';
  if (!source || !Array.isArray(annotations) || annotations.length === 0) return source;

  const ranges = annotations
    .map((item) => ({
      startIndex: Number(item?.startIndex),
      endIndex: Number(item?.endIndex),
      dictionaryId: typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
    }))
    .filter((item) => item.dictionaryId)
    .filter((item) => isValidRange(item.startIndex, item.endIndex, source.length))
    .sort((a, b) => a.startIndex - b.startIndex);

  if (ranges.length === 0) return source;

  let cursor = 0;
  let output = '';

  ranges.forEach((range) => {
    if (range.startIndex < cursor) return;
    output += source.slice(cursor, range.startIndex);

    const term = source.slice(range.startIndex, range.endIndex);
    output += `{{${term} - ${range.dictionaryId}}}`;
    cursor = range.endIndex;
  });

  if (cursor < source.length) {
    output += source.slice(cursor);
  }

  return output;
};

// Bóc marker chú thích từ text đã lưu DB, đồng thời trả về text sạch.
export const decodeTextWithAnnotationMarkup = (storedText = '') => {
  const raw = typeof storedText === 'string' ? storedText : '';
  if (!raw) {
    return { text: '', annotations: [] };
  }

  const annotations = [];
  let text = '';
  let rawCursor = 0;

  raw.replace(MARKUP_REGEX, (fullMatch, markerBody, markerIndex) => {
    text += raw.slice(rawCursor, markerIndex);
    const textStart = text.length;

    const parsed = parseMarkerPayload(markerBody);
    if (!parsed) {
      text += fullMatch;
      rawCursor = markerIndex + fullMatch.length;
      return fullMatch;
    }

    text += parsed.term;
    const textEnd = text.length;
    annotations.push({
      term: parsed.term,
      dictionaryId: parsed.dictionaryId,
      startIndex: textStart,
      endIndex: textEnd,
    });

    rawCursor = markerIndex + fullMatch.length;
    return fullMatch;
  });

  if (rawCursor < raw.length) {
    text += raw.slice(rawCursor);
  }

  return {
    text,
    annotations,
  };
};

// Gỡ marker theo dictionaryId và giữ lại đúng text term gốc.
export const stripAnnotationMarkupByDictionaryId = (storedText = '', dictionaryId = '') => {
  const raw = typeof storedText === 'string' ? storedText : '';
  const normalizedDictionaryId = sanitizeId(dictionaryId);
  if (!raw || !normalizedDictionaryId) return raw;

  return raw.replace(MARKUP_REGEX, (fullMatch, markerBody) => {
    const parsed = parseMarkerPayload(markerBody);
    if (!parsed) return fullMatch;
    if (sanitizeId(parsed.dictionaryId) !== normalizedDictionaryId) return fullMatch;
    return parsed.term;
  });
};

// Đếm số marker thuộc dictionaryId trong chuỗi đã lưu DB.
export const countAnnotationMarkupByDictionaryId = (storedText = '', dictionaryId = '') => {
  const raw = typeof storedText === 'string' ? storedText : '';
  const normalizedDictionaryId = sanitizeId(dictionaryId);
  if (!raw || !normalizedDictionaryId) return 0;

  let count = 0;
  raw.replace(MARKUP_REGEX, (fullMatch, markerBody) => {
    const parsed = parseMarkerPayload(markerBody);
    if (parsed && sanitizeId(parsed.dictionaryId) === normalizedDictionaryId) {
      count += 1;
    }
    return fullMatch;
  });
  return count;
};

export default {
  encodeTextWithAnnotationMarkup,
  decodeTextWithAnnotationMarkup,
  stripAnnotationMarkupByDictionaryId,
  countAnnotationMarkupByDictionaryId,
};
