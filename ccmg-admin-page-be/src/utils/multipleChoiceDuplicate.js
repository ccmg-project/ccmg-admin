import { normalizeOptionText, normalizeQuestionContent } from './textSanitizer.js';

// Chuẩn hóa text để so sánh trùng theo nghĩa nội dung.
const normalizeTextForCompare = (value) => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) return '';

  return normalized
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const buildMultipleChoiceContentKey = (content) =>
  normalizeTextForCompare(content);

export const buildMultipleChoiceOptionState = (options = []) => {
  const textKeys = new Set();
  const correctKeys = new Set();

  (Array.isArray(options) ? options : []).forEach((option, index) => {
    const optionKey = option?.key || option?.label || String.fromCharCode(65 + index);
    const normalizedText = normalizeOptionText(option?.text, optionKey);
    const textKey = normalizeTextForCompare(normalizedText);
    if (!textKey) return;

    textKeys.add(textKey);
    if (option?.isCorrect) {
      correctKeys.add(textKey);
    }
  });

  const sortedTextKeys = Array.from(textKeys).sort((a, b) => a.localeCompare(b, 'vi'));
  const sortedCorrectKeys = Array.from(correctKeys).sort((a, b) => a.localeCompare(b, 'vi'));

  return {
    textKeys,
    correctKeys,
    textSignature: sortedTextKeys.join('||'),
    correctSignature: sortedCorrectKeys.join('||'),
    count: sortedTextKeys.length,
  };
};

export const compareMultipleChoiceOptionState = (incomingState, candidateState) => {
  const incomingKeys = incomingState?.textKeys || new Set();
  const candidateKeys = candidateState?.textKeys || new Set();

  const incomingOnly = [];
  incomingKeys.forEach((key) => {
    if (!candidateKeys.has(key)) incomingOnly.push(key);
  });

  const candidateOnly = [];
  candidateKeys.forEach((key) => {
    if (!incomingKeys.has(key)) candidateOnly.push(key);
  });

  const intersectionCount = incomingKeys.size - incomingOnly.length;
  const isEqualOptionSet = incomingOnly.length === 0 && candidateOnly.length === 0;
  const isSubsetOrSuperset = incomingOnly.length === 0 || candidateOnly.length === 0;
  const hasBidirectionalDifference = incomingOnly.length > 0 && candidateOnly.length > 0;
  const isEqualCorrectSet =
    (incomingState?.correctSignature || '') === (candidateState?.correctSignature || '');

  return {
    incomingOnlyCount: incomingOnly.length,
    candidateOnlyCount: candidateOnly.length,
    intersectionCount,
    symmetricDifferenceCount: incomingOnly.length + candidateOnly.length,
    isEqualOptionSet,
    isSubsetOrSuperset,
    hasBidirectionalDifference,
    isEqualCorrectSet,
  };
};

const toUnixTime = (value) => {
  const parsed = value instanceof Date ? value : new Date(value || 0);
  const unix = parsed.getTime();
  return Number.isNaN(unix) ? 0 : unix;
};

export const pickBestCompatibleOptionCandidate = (incomingState, candidates = []) => {
  let selected = null;

  (Array.isArray(candidates) ? candidates : []).forEach((candidate) => {
    const comparison = compareMultipleChoiceOptionState(incomingState, candidate?.optionState);
    if (!comparison.isSubsetOrSuperset) return;

    const score = {
      exactOptionSet: comparison.isEqualOptionSet ? 1 : 0,
      exactCorrectSet: comparison.isEqualCorrectSet ? 1 : 0,
      intersectionCount: comparison.intersectionCount,
      symmetricDifferenceCount: comparison.symmetricDifferenceCount,
      updatedAtUnix: toUnixTime(candidate?.updatedAt),
    };

    if (!selected) {
      selected = { candidate, comparison, score };
      return;
    }

    const current = selected.score;
    const isBetter =
      score.exactOptionSet > current.exactOptionSet
      || (score.exactOptionSet === current.exactOptionSet && score.exactCorrectSet > current.exactCorrectSet)
      || (
        score.exactOptionSet === current.exactOptionSet
        && score.exactCorrectSet === current.exactCorrectSet
        && score.intersectionCount > current.intersectionCount
      )
      || (
        score.exactOptionSet === current.exactOptionSet
        && score.exactCorrectSet === current.exactCorrectSet
        && score.intersectionCount === current.intersectionCount
        && score.symmetricDifferenceCount < current.symmetricDifferenceCount
      )
      || (
        score.exactOptionSet === current.exactOptionSet
        && score.exactCorrectSet === current.exactCorrectSet
        && score.intersectionCount === current.intersectionCount
        && score.symmetricDifferenceCount === current.symmetricDifferenceCount
        && score.updatedAtUnix > current.updatedAtUnix
      );

    if (isBetter) {
      selected = { candidate, comparison, score };
    }
  });

  return selected;
};

export default {
  buildMultipleChoiceContentKey,
  buildMultipleChoiceOptionState,
  compareMultipleChoiceOptionState,
  pickBestCompatibleOptionCandidate,
};
