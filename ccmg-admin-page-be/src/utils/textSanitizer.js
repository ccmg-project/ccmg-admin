export const normalizeQuestionContent = (value) => {
  const raw = value == null ? '' : String(value);

  return raw
    // Handle escaped sequences from imported/raw text (e.g. "\n", "\t")
    .replace(/\\[nrt]/gi, ' ')
    // Remove invisible characters that can break duplicate checks
    .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
    // Collapse all whitespace including tabs/newlines
    .replace(/\s+/g, ' ')
    .trim();
};

export default {
  normalizeQuestionContent,
};
