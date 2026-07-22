import { normalizeQuestionContent } from '../../../utils/stringUtils';
import { getMultipleChoiceExamCompositionRule } from '../constants';
import type { ExamItem, ExamQuestionItem } from '../types';

const LOADING_CONTENT_KEY = normalizeQuestionContent('Đang tải nội dung...').toLowerCase();

export const buildQuestionIdKey = (question: ExamQuestionItem) => String(question?.id ?? '').trim();

export const buildQuestionContentKey = (question: ExamQuestionItem) => {
  const normalized = normalizeQuestionContent(question?.content ?? '');
  if (!normalized) return '';
  const key = normalized.toLowerCase();
  if (key === LOADING_CONTENT_KEY) return '';
  return key;
};

export const dedupeQuestionsByIdAndContent = (questions: ExamQuestionItem[] = []) => {
  const seenIds = new Set<string>();
  const seenContents = new Set<string>();
  const uniqueQuestions: ExamQuestionItem[] = [];
  let duplicateById = 0;
  let duplicateByContent = 0;

  for (const question of questions) {
    const idKey = buildQuestionIdKey(question);
    if (!idKey) continue;

    if (seenIds.has(idKey)) {
      duplicateById += 1;
      continue;
    }

    const contentKey = buildQuestionContentKey(question);
    if (contentKey && seenContents.has(contentKey)) {
      duplicateByContent += 1;
      continue;
    }

    seenIds.add(idKey);
    if (contentKey) {
      seenContents.add(contentKey);
    }

    uniqueQuestions.push(question);
  }

  return { uniqueQuestions, duplicateById, duplicateByContent };
};

export const normalizeExamName = (value: string) => {
  return (value || '')
    .toString()
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

export const getAutoNamePrefix = (category: string) => {
  if (category === 'CHUYEN_MON') return 'đề chuyên môn số ';
  if (category === 'CO_SO') return 'đề cơ sở số ';
  return '';
};

export const buildAutoExamName = (category: string, index: number) => {
  const labelMap: Record<string, string> = {
    CO_SO: 'Đề Cơ Sở Số',
    CHUYEN_MON: 'Đề Chuyên Môn Số',
  };
  const label = labelMap[category];
  if (!label || !Number.isFinite(index)) return '';
  return `${label} ${index}`;
};

export const parseAutoExamIndex = (name: string, category: string) => {
  if (!name) return null;
  const prefix = getAutoNamePrefix(category);
  if (!prefix) return null;

  const normalized = normalizeExamName(name);
  if (!normalized.startsWith(prefix)) return null;

  const suffix = normalized.slice(prefix.length).trim();
  if (!/^\d+$/.test(suffix)) return null;

  return Number(suffix);
};

export const getNextAutoExamName = (exams: ExamItem[], category: string) => {
  const list = Array.isArray(exams) ? exams : [];
  let maxIndex = 0;

  for (const exam of list) {
    const currentIndex = parseAutoExamIndex(exam?.name, category);
    if (currentIndex && currentIndex > maxIndex) {
      maxIndex = currentIndex;
    }
  }

  return buildAutoExamName(category, maxIndex + 1);
};

export const ACTIVE_QUESTION_STATUS = 'active';

export const isActiveMultipleChoiceQuestion = (question: ExamQuestionItem) =>
  String(question?.status || ACTIVE_QUESTION_STATUS).trim() === ACTIVE_QUESTION_STATUS;

export const parseTopicNumber = (value: unknown) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(parsed) ? parsed : null;
};

export const validateMultipleChoiceCompositionOnClient = (category: string, questions: ExamQuestionItem[] = []) => {
  const rule = getMultipleChoiceExamCompositionRule(category);
  if (!rule) {
    return { valid: false, message: 'Danh mục bộ đề không hợp lệ để kiểm tra công thức.' };
  }

  const topicCountMap = new Map<number, number>();
  for (const question of questions) {
    const topicNumber = parseTopicNumber(question?.topicNumber);
    if (topicNumber === null) {
      return { valid: false, message: 'Danh sách đã chọn có câu hỏi chưa gán chuyên đề.' };
    }
    topicCountMap.set(topicNumber, (topicCountMap.get(topicNumber) || 0) + 1);
  }

  for (const validationRule of rule.validationRules || []) {
    if (validationRule.type === 'min_per_topic') {
      const minPerTopic = Number(validationRule.min) || 0;
      for (const topicNumber of validationRule.topics || []) {
        const currentCount = topicCountMap.get(topicNumber) || 0;
        if (currentCount < minPerTopic) {
          return {
            valid: false,
            message: `Chuyên đề ${topicNumber} cần tối thiểu ${minPerTopic} câu theo công thức bộ đề.`,
          };
        }
      }
      continue;
    }

    if (validationRule.type === 'min_total_in_topics') {
      const minTotal = Number(validationRule.min) || 0;
      const currentTotal = (validationRule.topics || []).reduce(
        (sum: number, topicNumber: number) => sum + (topicCountMap.get(topicNumber) || 0),
        0
      );
      if (currentTotal < minTotal) {
        return {
          valid: false,
          message: `Nhóm chuyên đề ${validationRule.topics.join(
            ', '
          )} cần tối thiểu ${minTotal} câu theo công thức bộ đề (hiện có ${currentTotal}).`,
        };
      }
      continue;
    }

    if (validationRule.type === 'exact_count_per_topic') {
      for (const [topicKey, expectedCountValue] of Object.entries(validationRule.topicCounts || {})) {
        const topicNumber = Number.parseInt(topicKey, 10);
        const expectedCount = Number(expectedCountValue);
        const currentCount = topicCountMap.get(topicNumber) || 0;
        if (currentCount !== expectedCount) {
          return {
            valid: false,
            message: `Chuyên đề ${topicNumber} cần đúng ${expectedCount} câu theo công thức bộ đề (hiện có ${currentCount}).`,
          };
        }
      }
    }
  }

  return { valid: true, message: '' };
};
