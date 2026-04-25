import * as xlsx from 'xlsx';
import { sanitizeId } from '../core/questionSharedService.js';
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
];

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
];

const toYesNo = (value) => (value ? 'Yes' : 'No');

const normalizeCategoryForSheetName = (value) => {
  const normalized = normalizeCategoryForCompare(value);
  if (!normalized) return 'Khac';
  return normalized.length > 31 ? normalized.slice(0, 31) : normalized;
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

  const questionsByCategory = new Map();
  (Array.isArray(questions) ? questions : []).forEach((item) => {
    const normalizedCategory = normalizeCategoryForCompare(item?.category) || 'KHAC';
    if (!questionsByCategory.has(normalizedCategory)) {
      questionsByCategory.set(normalizedCategory, []);
    }
    questionsByCategory.get(normalizedCategory).push(item);
  });

  const preferredOrder = ['CO_SO', 'CHUYEN_MON'];
  const dynamicCategories = [...questionsByCategory.keys()]
    .filter((category) => !preferredOrder.includes(category))
    .sort((a, b) => a.localeCompare(b, 'vi'));
  const categoryOrder = [...preferredOrder, ...dynamicCategories]
    .filter((category) => questionsByCategory.has(category));

  if (categoryOrder.length === 0) {
    const emptyWorksheet = xlsx.utils.aoa_to_sheet([MULTIPLE_CHOICE_SPREADSHEET_HEADERS]);
    emptyWorksheet['!cols'] = SPREADSHEET_COL_WIDTHS;
    xlsx.utils.book_append_sheet(workbook, emptyWorksheet, IMPORT_TEMPLATE_SHEET_NAME);
    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  categoryOrder.forEach((category) => {
    const rows = [MULTIPLE_CHOICE_SPREADSHEET_HEADERS];
    const questionsInCategory = questionsByCategory.get(category) || [];

    questionsInCategory.forEach((question, index) => {
      const options = Array.isArray(question?.options) ? question.options : [];
      const correctOption = options.find((option) => Boolean(option?.isCorrect));

      rows.push([
        index + 1,
        normalizeQuestionContent(question?.content || ''),
        toSpreadsheetOptionsCell(options),
        sanitizeId(correctOption?.key || '').toUpperCase(),
        normalizeQuestionContent(question?.explanation || ''),
        toYesNo(Boolean(question?.isLawUpdating)),
        toYesNo(Boolean(question?.isPriority)),
        question?.topicNumber ?? '',
        'Yes',
      ]);
    });

    const worksheet = xlsx.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = SPREADSHEET_COL_WIDTHS;
    xlsx.utils.book_append_sheet(workbook, worksheet, normalizeCategoryForSheetName(category));
  });

  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};
