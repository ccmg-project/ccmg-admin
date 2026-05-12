import * as xlsx from 'xlsx';
import { getCellText } from '../core/questionSharedService.js';
import { normalizeOptionText } from '../../../utils/textSanitizer.js';

const extractHeaderText = (value) => {
  if (value && typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text || '').join('');
    }
  }
  return value;
};

const normalizeHeader = (value) => {
  const rawValue = extractHeaderText(value);
  if (!rawValue) return '';
  return String(rawValue)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, '')
    .trim();
};

const doesHeaderMatchField = (headerKey, field) => {
  if (!headerKey) return false;

  if (field === 'correct') {
    return headerKey.includes('dapan') && headerKey.includes('dung');
  }
  if (field === 'options') {
    return headerKey.includes('dapan') && !headerKey.includes('dung');
  }
  if (field === 'topicNumber') {
    return headerKey.includes('chuyende') || (headerKey.includes('chuyen') && headerKey.includes('de'));
  }

  const headerAliases = {
    stt: ['stt', 'sothutu'],
    content: ['cauhoi', 'noidungcauhoi', 'question'],
    options: ['phuongan', 'traloi'],
    correct: ['dapandung', 'dapanchinhxac', 'correct'],
    explanation: ['giaithich', 'explanation'],
    isLawUpdating: ['suadoi', 'lawupdating', 'capnhat'],
    isPriority: ['uutien', 'priority'],
    topicNumber: ['chuyende', 'topicnumber', 'topic'],
    status: ['status', 'trangthai'],
    importFlag: ['import'],
  };

  const aliases = headerAliases[field] || [];
  if (aliases.some((alias) => headerKey === alias || headerKey.includes(alias))) {
    return true;
  }

  return false;
};

const ensureColumnsFromCsv = (rowSet) => {
  const firstRow = rowSet[0] || [];
  if (firstRow.length === 1 && typeof firstRow[0] === 'string') {
    const headerText = firstRow[0];
    const delimiter = headerText.includes(';') ? ';' : (headerText.includes('\t') ? '\t' : null);
    if (delimiter) {
      const expectedLength = headerText.split(delimiter).length;
      return rowSet.map((row) => {
        if (!row || row.length === 0) return [];
        const raw = row[0] == null ? '' : String(row[0]);
        const parts = raw.split(delimiter);
        if (parts.length < expectedLength) {
          return [...parts, ...Array(expectedLength - parts.length).fill('')];
        }
        return parts;
      });
    }
  }
  return rowSet;
};

// Chuẩn hóa dữ liệu sheet và giữ thông tin dòng gốc + trạng thái ẩn dòng.
const buildSheetEntries = (worksheet) => {
  if (!worksheet?.['!ref']) return [];

  const range = xlsx.utils.decode_range(worksheet['!ref']);
  const hiddenRows = Array.isArray(worksheet['!rows']) ? worksheet['!rows'] : [];

  let sheetRows = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  if (!Array.isArray(sheetRows) || sheetRows.length === 0) return [];

  sheetRows = ensureColumnsFromCsv(sheetRows);

  return sheetRows.map((cells, rowOffset) => {
    const absoluteRowIndex = range.s.r + rowOffset;
    return {
      cells: Array.isArray(cells) ? cells : [],
      excelRowNumber: absoluteRowIndex + 1,
      isHidden: Boolean(hiddenRows[absoluteRowIndex]?.hidden),
    };
  });
};

const buildHeaderMatchSummary = (row) => {
  const fields = [
    'stt',
    'content',
    'options',
    'correct',
    'explanation',
    'isLawUpdating',
    'isPriority',
    'topicNumber',
    'status',
    'importFlag',
  ];
  const matched = {};

  row.forEach((cell, index) => {
    const key = normalizeHeader(cell);
    if (!key) return;
    fields.forEach((field) => {
      if (matched[field] === undefined && doesHeaderMatchField(key, field)) {
        matched[field] = index;
      }
    });
  });

  const requiredFields = ['content', 'options', 'correct', 'topicNumber', 'importFlag'];
  const requiredCount = requiredFields.filter((field) => matched[field] !== undefined).length;
  const totalCount = Object.keys(matched).length;

  return { requiredCount, totalCount };
};

const detectHeaderIndex = (rowSet, scanLimit = 120) => {
  let bestIndex = 0;
  let bestRequiredCount = -1;
  let bestTotalCount = -1;

  for (let i = 0; i < Math.min(rowSet.length, scanLimit); i += 1) {
    const entry = rowSet[i] || {};
    if (entry.isHidden) continue;
    const row = entry.cells || [];
    const { requiredCount, totalCount } = buildHeaderMatchSummary(row);

    if (
      requiredCount > bestRequiredCount ||
      (requiredCount === bestRequiredCount && totalCount > bestTotalCount)
    ) {
      bestRequiredCount = requiredCount;
      bestTotalCount = totalCount;
      bestIndex = i;
    }

    if (requiredCount >= 5 && totalCount >= 7) {
      break;
    }
  }

  return { index: bestIndex, score: bestRequiredCount };
};

const applyHeaderScan = (row, columnIndex) => {
  row.forEach((header, index) => {
    const key = normalizeHeader(header);
    if (!key) return;

    if (columnIndex.stt === undefined && doesHeaderMatchField(key, 'stt')) columnIndex.stt = index;
    if (columnIndex.content === undefined && doesHeaderMatchField(key, 'content')) columnIndex.content = index;
    if (columnIndex.correct === undefined && doesHeaderMatchField(key, 'correct')) columnIndex.correct = index;
    if (columnIndex.options === undefined && doesHeaderMatchField(key, 'options')) columnIndex.options = index;
    if (columnIndex.explanation === undefined && doesHeaderMatchField(key, 'explanation')) columnIndex.explanation = index;
    if (columnIndex.isLawUpdating === undefined && doesHeaderMatchField(key, 'isLawUpdating')) {
      columnIndex.isLawUpdating = index;
    }
    if (columnIndex.isPriority === undefined && doesHeaderMatchField(key, 'isPriority')) {
      columnIndex.isPriority = index;
    }
    if (columnIndex.topicNumber === undefined && doesHeaderMatchField(key, 'topicNumber')) {
      columnIndex.topicNumber = index;
    }
    if (columnIndex.status === undefined && doesHeaderMatchField(key, 'status')) {
      columnIndex.status = index;
    }
    if (columnIndex.importFlag === undefined && doesHeaderMatchField(key, 'importFlag')) {
      columnIndex.importFlag = index;
    }
  });
};

export const parseMultipleChoiceImportWorkbook = ({ fileBuffer, requestedSheetName = '' }) => {
  // Bật cellStyles để thư viện đọc được metadata dòng (bao gồm trạng thái ẩn).
  const workbook = xlsx.read(fileBuffer, { type: 'buffer', cellStyles: true });
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    const error = new Error('File import không có dữ liệu hợp lệ.');
    error.status = 400;
    throw error;
  }

  const normalizedRequestedSheetName = requestedSheetName || '';
  if (normalizedRequestedSheetName && !sheetNames.includes(normalizedRequestedSheetName)) {
    const error = new Error('Sheet đã chọn không tồn tại trong file import.');
    error.status = 400;
    error.details = { availableSheets: sheetNames };
    throw error;
  }

  let rows = [];
  let headerIndex = 0;
  let bestScore = -1;
  let selectedSheetName = sheetNames[0];
  const candidateSheets = normalizedRequestedSheetName ? [normalizedRequestedSheetName] : sheetNames;

  candidateSheets.forEach((name) => {
    const worksheet = workbook.Sheets[name];
    if (!worksheet) return;

    const sheetEntries = buildSheetEntries(worksheet);
    if (!Array.isArray(sheetEntries) || sheetEntries.length === 0) return;

    const detected = detectHeaderIndex(sheetEntries, 120);
    if (detected.score > bestScore) {
      bestScore = detected.score;
      headerIndex = detected.index;
      rows = sheetEntries;
      selectedSheetName = name;
    }
  });

  if (!Array.isArray(rows) || rows.length < 2) {
    const error = new Error('File import phải có ít nhất 1 dòng dữ liệu.');
    error.status = 400;
    throw error;
  }

  if (bestScore <= 0) {
    const error = new Error('Không tìm thấy dòng tiêu đề hợp lệ trong file import.');
    error.status = 400;
    error.details = { sheet: selectedSheetName };
    throw error;
  }

  const headerRow = rows[headerIndex]?.cells || [];
  const columnIndex = {};
  applyHeaderScan(headerRow, columnIndex);

  // Fallback: quét thêm các dòng đầu nếu vẫn thiếu cột.
  const fallbackScanRows = rows.slice(0, Math.min(rows.length, 20));
  fallbackScanRows.forEach((entry) => applyHeaderScan(entry?.cells || [], columnIndex));

  const requiredColumns = ['content', 'options', 'correct', 'topicNumber', 'importFlag'];
  const missingColumns = requiredColumns.filter((col) => columnIndex[col] === undefined);

  if (missingColumns.length > 0) {
    const columnLabels = {
      content: 'Câu Hỏi',
      options: 'Đáp án',
      correct: 'Đáp án đúng',
      topicNumber: 'Chuyên đề',
      importFlag: 'Import',
    };
    const missingLabels = missingColumns.map((key) => columnLabels[key] || key);
    const detectedHeaders = headerRow
      .map((cell) => extractHeaderText(cell))
      .filter((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')
      .map((cell) => String(cell).trim());
    const error = new Error(`File import thiếu các cột bắt buộc: ${missingLabels.join(', ')}.`);
    error.status = 400;
    error.details = {
      missing: missingLabels,
      detectedHeaders,
    };
    throw error;
  }

  return {
    rows,
    headerIndex,
    selectedSheetName,
    sheetNames,
    columnIndex,
  };
};

export const parseCorrectKey = (value, validKeys = []) => {
  const text = getCellText(value).toUpperCase();
  if (!text) return null;

  const normalizedValidKeys = Array.from(new Set(
    (Array.isArray(validKeys) ? validKeys : [])
      .map((key) => getCellText(key).toUpperCase())
      .filter((key) => /^[A-Z]$/.test(key))
  ));
  const validKeySet = new Set(normalizedValidKeys);

  // Chỉ nhận key đứng độc lập (A/B/C/...) để tránh bắt nhầm chữ cái trong câu chữ.
  const standaloneMatches = Array.from(
    text.matchAll(/(?:^|[^A-Z0-9])([A-Z])(?:[^A-Z0-9]|$)/g)
  ).map((match) => match[1]);

  const candidates = standaloneMatches.filter((key) => (
    validKeySet.size === 0 || validKeySet.has(key)
  ));
  const uniqueCandidates = Array.from(new Set(candidates));

  if (uniqueCandidates.length === 1) return uniqueCandidates[0];
  if (uniqueCandidates.length > 1) return null;

  if (/^[A-Z]$/.test(text)) {
    if (validKeySet.size === 0 || validKeySet.has(text)) return text;
    return null;
  }

  return null;
};

export const parseOptionsCell = (value) => {
  const raw = getCellText(value);
  if (!raw) return { options: [], error: 'Thiếu dữ liệu ở cột "Đáp án".' };

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const options = [];
  const seenKeys = new Set();
  let current = null;
  let hasInvalidLine = false;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const match = trimmed.match(/^([A-Z])\s*[.):-]\s*(.+)$/i);
    if (match) {
      if (current) options.push(current);
      const key = match[1].toUpperCase();
      const text = match[2].trim();

      if (!text) {
        hasInvalidLine = true;
        return;
      }

      if (seenKeys.has(key)) {
        hasInvalidLine = true;
        return;
      }

      seenKeys.add(key);
      current = { key, text };
      return;
    }

    if (!current) {
      hasInvalidLine = true;
      return;
    }

    current.text = `${current.text} ${trimmed}`.trim();
  });

  if (current) options.push(current);

  if (hasInvalidLine) {
    return { options: [], error: 'Sai cú pháp ở cột "Đáp án". Hãy dùng dạng A. ..., B. ...' };
  }

  if (options.length < 2) {
    return { options: [], error: 'Cột "Đáp án" cần tối thiểu 2 phương án.' };
  }

  const normalizedOptions = options.map((opt) => ({
    key: opt.key,
    text: normalizeOptionText(opt.text, opt.key),
  })).filter((opt) => opt.text);

  if (normalizedOptions.length < 2) {
    return { options: [], error: 'Cột "Đáp án" có nội dung trống.' };
  }

  return { options: normalizedOptions, error: null };
};
