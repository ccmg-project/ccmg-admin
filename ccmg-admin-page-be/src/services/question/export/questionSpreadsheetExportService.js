import * as xlsx from 'xlsx';
import {
  sanitizeId,
  parseQuestionStatus,
  parseTopicNumber,
  QUESTION_STATUS,
} from '../core/questionSharedService.js';
import { normalizeCategoryForCompare } from '../core/questionDuplicateService.js';
import { normalizeQuestionContent } from '../../../utils/textSanitizer.js';

const IMPORT_TEMPLATE_SHEET_NAME = 'Mau_Import';
const MULTIPLE_CHOICE_SPREADSHEET_HEADERS = [
  'STT',
  'Câu Hỏi',
  'Đáp án',
  'Đáp án đúng',
  'Giải thích',
  'Sửa đổi',
  'Ưu tiên',
  'Chuyên đề',
  'Import',
  'Status',
];
const MULTIPLE_CHOICE_EXPORT_HEADERS = MULTIPLE_CHOICE_SPREADSHEET_HEADERS;

const SPREADSHEET_COL_WIDTHS = [
  { wch: 8 },
  { wch: 58 },
  { wch: 60 },
  { wch: 12 },
  { wch: 55 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 14 },
];
const EXPORT_SPREADSHEET_COL_WIDTHS = SPREADSHEET_COL_WIDTHS;

const toYesNo = (value) => (value ? 'Yes' : 'No');

const normalizeCategoryForSheetName = (value) => {
  const normalized = normalizeCategoryForCompare(value);
  if (!normalized) return 'Khac';
  return normalized.length > 31 ? normalized.slice(0, 31) : normalized;
};

const sanitizeExcelSheetName = (value) => sanitizeId(value)
  .replace(/[\\/?*:[\]]/g, '_')
  .replace(/^'+|'+$/g, '')
  .trim();

// Tạo tên sheet hợp lệ và không trùng nhau trong cùng một workbook.
const createUniqueSheetName = (baseName, usedSheetNames) => {
  const fallback = 'Sheet';
  const normalizedBase = sanitizeExcelSheetName(baseName) || fallback;
  const maxLength = 31;

  let candidate = normalizedBase.slice(0, maxLength);
  if (!usedSheetNames.has(candidate)) {
    usedSheetNames.add(candidate);
    return candidate;
  }

  let counter = 2;
  while (counter < 1000) {
    const suffix = `_${counter}`;
    const baseLength = Math.max(maxLength - suffix.length, 1);
    candidate = `${normalizedBase.slice(0, baseLength)}${suffix}`;
    if (!usedSheetNames.has(candidate)) {
      usedSheetNames.add(candidate);
      return candidate;
    }
    counter += 1;
  }

  const backup = `${fallback}_${Date.now()}`.slice(0, maxLength);
  usedSheetNames.add(backup);
  return backup;
};

const normalizeStatusForExport = (value) => {
  const parsed = parseQuestionStatus(value, { defaultValue: QUESTION_STATUS.ACTIVE });
  return parsed || QUESTION_STATUS.ACTIVE;
};

const toSpreadsheetOptionsCell = (options = []) => {
  if (!Array.isArray(options) || options.length === 0) return '';

  const sortedOptions = [...options].sort((a, b) => {
    const keyA = sanitizeId(a?.key || '').toUpperCase();
    const keyB = sanitizeId(b?.key || '').toUpperCase();
    return keyA.localeCompare(keyB, 'vi');
  });

  return sortedOptions
    .map((option, index) => {
      const key = sanitizeId(option?.key || '').toUpperCase() || String.fromCharCode(65 + index);
      const text = normalizeQuestionContent(option?.text || '');
      return text ? `${key}. ${text}` : `${key}.`;
    })
    .join('\n');
};

const buildQuestionRowForExport = (question, index) => {
  const options = Array.isArray(question?.options) ? question.options : [];
  const correctOption = options.find((option) => Boolean(option?.isCorrect));

  return [
    index + 1,
    normalizeQuestionContent(question?.content || ''),
    toSpreadsheetOptionsCell(options),
    sanitizeId(correctOption?.key || '').toUpperCase(),
    normalizeQuestionContent(question?.explanation || ''),
    toYesNo(Boolean(question?.isLawUpdating)),
    toYesNo(Boolean(question?.isPriority)),
    question?.topicNumber ?? '',
    'Yes',
    normalizeStatusForExport(question?.status),
  ];
};

const appendQuestionSheet = ({
  workbook,
  sheetName,
  questions = [],
  usedSheetNames,
}) => {
  const rows = [MULTIPLE_CHOICE_EXPORT_HEADERS];

  (Array.isArray(questions) ? questions : []).forEach((question, index) => {
    rows.push(buildQuestionRowForExport(question, index));
  });

  const worksheet = xlsx.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = EXPORT_SPREADSHEET_COL_WIDTHS;
  xlsx.utils.book_append_sheet(
    workbook,
    worksheet,
    createUniqueSheetName(sheetName, usedSheetNames)
  );
};

// Tạo workbook mẫu đúng cấu trúc import để frontend tải về dùng trực tiếp.
export const buildImportTemplateWorkbookBuffer = () => {
  const sheetData = [
    MULTIPLE_CHOICE_SPREADSHEET_HEADERS,
    [
      1,
      'Theo quy định hiện hành, cơ quan nào có thẩm quyền xử phạt vi phạm hành chính?',
      'A. UBND cấp xã\nB. UBND cấp huyện\nC. UBND cấp tỉnh\nD. Cả ba đáp án trên tùy mức xử phạt',
      'D',
      'Căn cứ theo thẩm quyền xử phạt tại các văn bản pháp luật hiện hành.',
      'Yes',
      'No',
      1,
      'Yes',
      'active',
    ],
    [
      2,
      'Dòng ví dụ để bỏ qua khi import.',
      'A. Phương án 1\nB. Phương án 2',
      'A',
      '',
      '',
      '',
      '',
      'No',
      '',
    ],
  ];

  const worksheet = xlsx.utils.aoa_to_sheet(sheetData);
  worksheet['!cols'] = SPREADSHEET_COL_WIDTHS;

  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, IMPORT_TEMPLATE_SHEET_NAME);
  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

// Xuất dữ liệu câu hỏi ra workbook theo cùng format với mẫu import để dễ tái sử dụng.
export const buildMultipleChoiceExportWorkbookBuffer = (questions = []) => {
  const workbook = xlsx.utils.book_new();
  const usedSheetNames = new Set();
  const safeQuestions = Array.isArray(questions) ? questions : [];

  const questionsByCategory = new Map();
  const questionsByTopic = new Map();
  const questionsByStatus = new Map();

  safeQuestions.forEach((item) => {
    const normalizedCategory = normalizeCategoryForCompare(item?.category) || 'KHAC';
    if (!questionsByCategory.has(normalizedCategory)) {
      questionsByCategory.set(normalizedCategory, []);
    }
    questionsByCategory.get(normalizedCategory).push(item);

    const topicNumber = parseTopicNumber(item?.topicNumber);
    const topicKey = Number.isInteger(topicNumber) ? String(topicNumber) : 'KHONG_XAC_DINH';
    if (!questionsByTopic.has(topicKey)) {
      questionsByTopic.set(topicKey, []);
    }
    questionsByTopic.get(topicKey).push(item);

    const statusKey = normalizeStatusForExport(item?.status);
    if (!questionsByStatus.has(statusKey)) {
      questionsByStatus.set(statusKey, []);
    }
    questionsByStatus.get(statusKey).push(item);
  });

  const preferredOrder = ['CO_SO', 'CHUYEN_MON'];
  const dynamicCategories = [...questionsByCategory.keys()]
    .filter((category) => !preferredOrder.includes(category))
    .sort((a, b) => a.localeCompare(b, 'vi'));
  const categoryOrder = [...preferredOrder, ...dynamicCategories]
    .filter((category) => questionsByCategory.has(category));

  if (categoryOrder.length === 0) {
    const emptyWorksheet = xlsx.utils.aoa_to_sheet([MULTIPLE_CHOICE_EXPORT_HEADERS]);
    emptyWorksheet['!cols'] = EXPORT_SPREADSHEET_COL_WIDTHS;
    xlsx.utils.book_append_sheet(
      workbook,
      emptyWorksheet,
      createUniqueSheetName(IMPORT_TEMPLATE_SHEET_NAME, usedSheetNames)
    );
    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  categoryOrder.forEach((category) => {
    appendQuestionSheet({
      workbook,
      sheetName: normalizeCategoryForSheetName(category),
      questions: questionsByCategory.get(category) || [],
      usedSheetNames,
    });
  });

  const topicOrder = [...questionsByTopic.keys()].sort((a, b) => {
    const topicA = Number.parseInt(a, 10);
    const topicB = Number.parseInt(b, 10);
    if (Number.isInteger(topicA) && Number.isInteger(topicB)) return topicA - topicB;
    if (Number.isInteger(topicA)) return -1;
    if (Number.isInteger(topicB)) return 1;
    return a.localeCompare(b, 'vi');
  });
  topicOrder.forEach((topicKey) => {
    const topicSheetName = topicKey === 'KHONG_XAC_DINH'
      ? 'TOPIC_KHONG_XAC_DINH'
      : `TOPIC_${topicKey}`;
    appendQuestionSheet({
      workbook,
      sheetName: topicSheetName,
      questions: questionsByTopic.get(topicKey) || [],
      usedSheetNames,
    });
  });

  const preferredStatusOrder = [QUESTION_STATUS.ACTIVE, QUESTION_STATUS.INACTIVE, QUESTION_STATUS.OUT_DATE];
  const dynamicStatuses = [...questionsByStatus.keys()]
    .filter((status) => !preferredStatusOrder.includes(status))
    .sort((a, b) => a.localeCompare(b, 'vi'));
  const statusOrder = [...preferredStatusOrder, ...dynamicStatuses]
    .filter((status) => questionsByStatus.has(status));

  statusOrder.forEach((status) => {
    appendQuestionSheet({
      workbook,
      sheetName: `STATUS_${status.toUpperCase()}`,
      questions: questionsByStatus.get(status) || [],
      usedSheetNames,
    });
  });

  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};
