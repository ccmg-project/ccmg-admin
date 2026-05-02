import { getMultipleChoiceExamCompositionRule } from '../../../constants/examCompositionRules.js';

const parseTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return null;
  return parsed;
};

const buildTopicCountMap = (topicNumbers = []) => {
  const topicCountMap = new Map();
  for (const rawTopicNumber of topicNumbers) {
    const topicNumber = parseTopicNumber(rawTopicNumber);
    if (topicNumber === null) continue;
    topicCountMap.set(topicNumber, (topicCountMap.get(topicNumber) || 0) + 1);
  }
  return topicCountMap;
};

const formatTopicRangeLabel = (topics = []) => {
  if (!Array.isArray(topics) || topics.length === 0) return '';
  if (topics.length === 1) return `${topics[0]}`;

  const sorted = [...topics].sort((a, b) => a - b);
  return `${sorted[0]} đến ${sorted[sorted.length - 1]}`;
};

const buildInvalidTopicNumbers = (topicNumbers = [], allowedTopics = []) => {
  const allowedSet = new Set(allowedTopics);
  const invalidTopicNumbers = [];
  for (const rawTopicNumber of topicNumbers) {
    const topicNumber = parseTopicNumber(rawTopicNumber);
    if (topicNumber === null || !allowedSet.has(topicNumber)) {
      invalidTopicNumbers.push(rawTopicNumber);
    }
  }
  return invalidTopicNumbers;
};

// Kiểm tra công thức phân bổ chuyên đề của bộ đề trắc nghiệm theo danh mục.
export const validateMultipleChoiceExamComposition = (category, topicNumbers = []) => {
  const rule = getMultipleChoiceExamCompositionRule(category);
  if (!rule) {
    throw Object.assign(
      new Error('Danh mục bộ đề không hợp lệ để áp dụng công thức phân bổ chuyên đề.'),
      { status: 400 }
    );
  }

  if (!Array.isArray(topicNumbers) || topicNumbers.length === 0) {
    throw Object.assign(new Error('Danh sách câu hỏi của bộ đề đang trống.'), { status: 400 });
  }

  const invalidTopicNumbers = buildInvalidTopicNumbers(topicNumbers, rule.allowedTopics);
  if (invalidTopicNumbers.length > 0) {
    throw Object.assign(
      new Error(
        `Danh sách câu hỏi có chuyên đề không hợp lệ. Danh mục ${category} chỉ nhận chuyên đề từ ${formatTopicRangeLabel(rule.allowedTopics)}.`
      ),
      { status: 400 }
    );
  }

  if (topicNumbers.length !== rule.total) {
    const categoryLabel = category === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn';
    throw Object.assign(
      new Error(
        `Bộ đề trắc nghiệm ${categoryLabel} phải chứa đúng ${rule.total} câu hỏi (Hiện tại: ${topicNumbers.length}).`
      ),
      { status: 400 }
    );
  }

  const topicCountMap = buildTopicCountMap(topicNumbers);
  for (const validationRule of rule.validationRules || []) {
    if (validationRule.type === 'min_per_topic') {
      const minPerTopic = Number(validationRule.min) || 0;
      for (const topicNumber of validationRule.topics || []) {
        const currentCount = topicCountMap.get(topicNumber) || 0;
        if (currentCount < minPerTopic) {
          throw Object.assign(
            new Error(
              `Bộ đề chưa đạt công thức phân bổ: chuyên đề ${topicNumber} cần tối thiểu ${minPerTopic} câu, hiện có ${currentCount}.`
            ),
            { status: 400 }
          );
        }
      }
      continue;
    }

    if (validationRule.type === 'min_total_in_topics') {
      const minTotal = Number(validationRule.min) || 0;
      const currentTotal = (validationRule.topics || []).reduce(
        (sum, topicNumber) => sum + (topicCountMap.get(topicNumber) || 0),
        0
      );
      if (currentTotal < minTotal) {
        throw Object.assign(
          new Error(
            `Bộ đề chưa đạt công thức phân bổ: nhóm chuyên đề ${formatTopicRangeLabel(validationRule.topics)} cần tối thiểu ${minTotal} câu, hiện có ${currentTotal}.`
          ),
          { status: 400 }
        );
      }
      continue;
    }

    if (validationRule.type === 'exact_count_per_topic') {
      const topicCounts = validationRule.topicCounts || {};
      for (const [rawTopicNumber, rawExpectedCount] of Object.entries(topicCounts)) {
        const topicNumber = parseTopicNumber(rawTopicNumber);
        const expectedCount = Number(rawExpectedCount);
        const currentCount = topicCountMap.get(topicNumber) || 0;
        if (currentCount !== expectedCount) {
          throw Object.assign(
            new Error(
              `Bộ đề chưa đạt công thức phân bổ: chuyên đề ${topicNumber} cần đúng ${expectedCount} câu, hiện có ${currentCount}.`
            ),
            { status: 400 }
          );
        }
      }
    }
  }
};

export const summarizeTopicDistribution = (topicNumbers = []) => {
  const topicCountMap = buildTopicCountMap(topicNumbers);
  const topicDistribution = {};
  for (const [topicNumber, count] of topicCountMap.entries()) {
    topicDistribution[String(topicNumber)] = count;
  }
  return topicDistribution;
};

export default {
  validateMultipleChoiceExamComposition,
  summarizeTopicDistribution,
};
