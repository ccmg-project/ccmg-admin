import * as xlsx from 'xlsx';
import Dictionary from '../../models/Dictionary.js';
import Question from '../../models/Question.js';
import Essay from '../../models/Essay.js';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../utils/textSanitizer.js';
import { cleanupDictionaryReferencesByModels } from './dictionaryAnnotationCleanupService.js';
import {
  syncDictionaryAutoAnnotationForQuestions,
  syncBulkDictionaryAutoAnnotationForQuestions,
} from './dictionaryAutoAnnotationService.js';
import {
  getImportPreview,
  removeImportPreview,
  saveImportPreview,
} from './dictionaryImportPreviewStoreService.js';
import {
  BULK_ACTION_JOB_STATUS,
  buildBulkActionJobResponse,
  createBulkActionJob,
  findActiveBulkActionJob,
  findBulkActionJob,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  markBulkActionJobRunning,
  updateBulkActionJobProgress,
} from '../common/bulkActionJobStoreService.js';

const IMPORT_TEMPLATE_FILE_NAME = 'import_dictionary_template.xlsx';
const IMPORT_TEMPLATE_SHEET_NAME = 'Mau_Import_Tu_Dien';
const DICTIONARY_SPREADSHEET_HEADERS = ['Thuật ngữ', 'Nội dung thuật ngữ'];
const DICTIONARY_BULK_AUTO_ANNOTATE_ACTION = 'bulk_auto_annotate';
const DICTIONARY_IMPORT_CONFIRM_ACTION = 'import_confirm';
const DICTIONARY_JOB_MODULE = 'dictionary';

// Chuẩn hóa ID, hỗ trợ cả ObjectId để tránh mất targetId khi import/update theo lô.
const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return value.toString().trim();

  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString().trim();
    if (typeof value.toString === 'function') {
      const normalized = value.toString().trim();
      if (normalized && normalized !== '[object Object]') return normalized;
    }
  }

  return '';
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createFlexibleRegex = (str) => {
  const escaped = escapeRegex(str.trim());
  const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
  return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const createContainsRegex = (str) => {
  const escaped = escapeRegex(str.trim());
  const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
  return new RegExp(flexibleSpaces, 'i');
};

const createHttpError = (message, status) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
// Khóa so trùng thống nhất giữa bước quét và bước lưu (không phân biệt hoa/thường).
const buildDictionaryDuplicateKey = (value) => {
  const normalizedTerm = normalizeDictionaryTerm(value);
  if (!normalizedTerm) return '';
  return normalizedTerm.toLowerCase();
};
const normalizeDictionaryIdList = (dictionaryIds = []) => (
  Array.from(new Set(
    (Array.isArray(dictionaryIds) ? dictionaryIds : [])
      .map((item) => sanitizeId(item))
      .filter(Boolean)
  ))
);

const mapDictionaryDoc = (doc) => {
  if (!doc) return null;

  return {
    id: doc.id,
    term: doc.term,
    definition: doc.definition,
    autoAnnotateEnabled: Boolean(doc.autoAnnotateEnabled),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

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

  const aliases = {
    stt: ['stt', 'sothutu'],
    term: ['thuatngu', 'term'],
    definition: ['noidungthuatngu', 'dinhnghia', 'definition'],
  };

  return (aliases[field] || []).some((alias) => headerKey === alias || headerKey.includes(alias));
};

const getCellText = (value) => {
  if (value == null) return '';
  return String(value)
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .trim();
};

const ensureColumnsFromDelimitedSheet = (rowSet) => {
  const firstRow = rowSet[0] || [];
  if (firstRow.length !== 1 || typeof firstRow[0] !== 'string') return rowSet;

  const headerText = firstRow[0];
  const delimiter = headerText.includes(';') ? ';' : (headerText.includes('\t') ? '\t' : null);
  if (!delimiter) return rowSet;

  const expectedLength = headerText.split(delimiter).length;
  return rowSet.map((row) => {
    if (!row || row.length === 0) return [];
    if (row.length > 1) return row;

    const raw = row[0] == null ? '' : String(row[0]);
    const parts = raw.split(delimiter);
    if (parts.length < expectedLength) {
      return [...parts, ...Array(expectedLength - parts.length).fill('')];
    }
    return parts;
  });
};

const buildSheetEntries = (worksheet) => {
  if (!worksheet?.['!ref']) return [];

  const range = xlsx.utils.decode_range(worksheet['!ref']);
  const hiddenRows = Array.isArray(worksheet['!rows']) ? worksheet['!rows'] : [];
  let rows = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  if (!Array.isArray(rows) || rows.length === 0) return [];
  rows = ensureColumnsFromDelimitedSheet(rows);

  return rows.map((cells, rowOffset) => {
    const absoluteRowIndex = range.s.r + rowOffset;
    return {
      cells: Array.isArray(cells) ? cells : [],
      excelRowNumber: absoluteRowIndex + 1,
      isHidden: Boolean(hiddenRows[absoluteRowIndex]?.hidden),
    };
  });
};

const detectHeaderIndex = (rowSet, scanLimit = 200) => {
  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < Math.min(rowSet.length, scanLimit); i += 1) {
    const entry = rowSet[i] || {};
    if (entry.isHidden) continue;

    const row = entry.cells || [];
    let score = 0;
    row.forEach((cell) => {
      const key = normalizeHeader(cell);
      if (doesHeaderMatchField(key, 'term')) score += 1;
      if (doesHeaderMatchField(key, 'definition')) score += 1;
    });

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }

    if (score >= 2) break;
  }

  return { index: bestIndex, score: bestScore };
};

const buildExistingDictionaryMapByTerm = async () => {
  const docs = await Dictionary.find({}, '_id term definition updatedAt')
    .sort({ updatedAt: -1 })
    .lean();

  const result = new Map();
  docs.forEach((doc) => {
    const duplicateKey = buildDictionaryDuplicateKey(doc?.term);
    if (!duplicateKey) return;
    if (result.has(duplicateKey)) return;

    result.set(duplicateKey, {
      id: sanitizeId(doc?._id),
      definition: normalizeDictionaryDefinition(doc?.definition),
    });
  });

  return result;
};

const scanDictionariesFromSpreadsheet = async (fileBuffer, sheetName = '') => {
  if (!fileBuffer || !(fileBuffer instanceof Buffer)) {
    throw createHttpError('Không tìm thấy dữ liệu file cần import.', 400);
  }

  const workbook = xlsx.read(fileBuffer, { type: 'buffer', cellStyles: true });
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw createHttpError('File import không có dữ liệu hợp lệ.', 400);
  }

  const requestedSheetName = sanitizeId(sheetName);
  const candidateSheets = requestedSheetName ? [requestedSheetName] : sheetNames;

  if (requestedSheetName && !sheetNames.includes(requestedSheetName)) {
    const error = createHttpError('Sheet đã chọn không tồn tại trong file import.', 400);
    error.details = { availableSheets: sheetNames };
    throw error;
  }

  let rows = [];
  let headerIndex = 0;
  let bestScore = -1;
  let selectedSheetName = candidateSheets[0];

  candidateSheets.forEach((name) => {
    const worksheet = workbook.Sheets[name];
    if (!worksheet) return;

    const sheetEntries = buildSheetEntries(worksheet);
    if (!sheetEntries.length) return;

    const detected = detectHeaderIndex(sheetEntries);
    if (detected.score > bestScore) {
      bestScore = detected.score;
      headerIndex = detected.index;
      rows = sheetEntries;
      selectedSheetName = name;
    }
  });

  if (!rows.length || bestScore < 1) {
    const error = createHttpError('Không tìm thấy dòng tiêu đề phù hợp trong file import.', 400);
    error.details = { sheet: selectedSheetName };
    throw error;
  }

  const columnIndex = {};
  const applyHeaderScan = (row) => {
    row.forEach((header, index) => {
      const key = normalizeHeader(header);
      if (!key) return;

      if (columnIndex.stt === undefined && doesHeaderMatchField(key, 'stt')) columnIndex.stt = index;
      if (columnIndex.term === undefined && doesHeaderMatchField(key, 'term')) columnIndex.term = index;
      if (columnIndex.definition === undefined && doesHeaderMatchField(key, 'definition')) columnIndex.definition = index;
    });
  };

  applyHeaderScan(rows[headerIndex]?.cells || []);
  rows.slice(0, Math.min(rows.length, 20)).forEach((entry) => applyHeaderScan(entry?.cells || []));

  const missingColumns = ['term', 'definition'].filter((key) => columnIndex[key] === undefined);
  if (missingColumns.length > 0) {
    const labels = {
      term: 'Thuật ngữ',
      definition: 'Nội dung thuật ngữ',
    };

    throw createHttpError(
      `File import thiếu cột bắt buộc: ${missingColumns.map((key) => labels[key]).join(', ')}.`,
      400
    );
  }

  const existingMap = await buildExistingDictionaryMapByTerm();
  const seenTerms = new Set();
  const results = [];
  const importQueue = [];

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const rowEntry = rows[i] || {};
    if (rowEntry.isHidden) continue;

    const row = rowEntry.cells || [];
    const rowIndex = Number.isInteger(rowEntry.excelRowNumber) ? rowEntry.excelRowNumber : i + 1;
    const rawStt = columnIndex.stt !== undefined ? row[columnIndex.stt] : '';
    const stt = getCellText(rawStt) || `Dòng ${rowIndex}`;
    const isEmptyRow = row.every((cell) => !getCellText(cell));
    if (isEmptyRow) continue;

    const termRaw = row[columnIndex.term];
    const definitionRaw = row[columnIndex.definition];
    const hasDictionaryData = Boolean(getCellText(termRaw) || getCellText(definitionRaw));
    if (!hasDictionaryData) {
      if (getCellText(rawStt)) {
        results.push({
          rowIndex,
          stt,
          status: 'skip',
          message: 'Không có dữ liệu ở 2 cột "Thuật ngữ" và "Nội dung thuật ngữ", bỏ qua.',
        });
      }
      continue;
    }

    const term = normalizeDictionaryTerm(termRaw);
    const termKey = buildDictionaryDuplicateKey(term);
    const definition = normalizeDictionaryDefinition(definitionRaw);

    if (!term) {
      results.push({ rowIndex, stt, status: 'error', message: 'Thiếu dữ liệu ở cột "Thuật ngữ".' });
      continue;
    }
    if (!definition) {
      results.push({ rowIndex, stt, status: 'error', message: 'Thiếu dữ liệu ở cột "Nội dung thuật ngữ".' });
      continue;
    }

    if (seenTerms.has(termKey)) {
      results.push({ rowIndex, stt, status: 'error', message: 'Thuật ngữ bị trùng trong cùng file import.' });
      continue;
    }
    seenTerms.add(termKey);

    const existing = existingMap.get(termKey);
    if (existing) {
      // Nếu dữ liệu hiện có thiếu ID thì không được đưa vào hàng đợi update,
      // vì confirm sẽ không tìm được bản ghi đích để cập nhật.
      if (!sanitizeId(existing.id)) {
        results.push({
          rowIndex,
          stt,
          status: 'error',
          message: 'Không xác định được ID thuật ngữ hiện có để cập nhật.',
        });
        continue;
      }

      if (existing.definition === definition) {
        results.push({
          rowIndex,
          stt,
          status: 'skip',
          message: 'Thuật ngữ đã tồn tại và nội dung không đổi, bỏ qua.',
        });
        continue;
      }

      importQueue.push({
        rowIndex,
        stt,
        action: 'update',
        targetId: existing.id,
        payload: { term, definition },
      });
      results.push({
        rowIndex,
        stt,
        status: 'warning',
        message: 'Thuật ngữ đã tồn tại, sẽ cập nhật nội dung khi xác nhận.',
      });
      continue;
    }

    importQueue.push({
      rowIndex,
      stt,
      action: 'create',
      targetId: '',
      payload: { term, definition },
    });
    results.push({ rowIndex, stt, status: 'ok', message: 'OK' });
  }

  const summary = {
    total: results.length,
    valid: results.filter((item) => item.status === 'ok').length,
    savable: importQueue.length,
    createReady: importQueue.filter((item) => item.action === 'create').length,
    updateReady: importQueue.filter((item) => item.action === 'update').length,
    warnings: results.filter((item) => item.status === 'warning').length,
    skipped: results.filter((item) => item.status === 'skip').length,
    errors: results.filter((item) => item.status === 'error').length,
  };

  return {
    selectedSheet: selectedSheetName,
    availableSheets: sheetNames,
    results,
    importQueue,
    summary,
  };
};

export const listDictionaries = async (search = '') => {
  const normalizedSearch = normalizeDictionaryTerm(search);
  const query = {};

  if (normalizedSearch) {
    const searchRegex = createContainsRegex(normalizedSearch);
    query.$or = [{ term: { $regex: searchRegex } }, { definition: { $regex: searchRegex } }];
  }

  const dictionaries = await Dictionary.find(query).sort({ updatedAt: -1, createdAt: -1 });
  return dictionaries.map(mapDictionaryDoc);
};

export const getDictionary = async (dictionaryId) => {
  const sanitizedId = sanitizeId(dictionaryId);
  if (!sanitizedId) throw createHttpError('Thiếu ID từ điển.', 400);

  const dictionary = await Dictionary.findById(sanitizedId);
  if (!dictionary) throw createHttpError('Không tìm thấy từ điển.', 404);

  return mapDictionaryDoc(dictionary);
};

export const checkDuplicateTerm = async (term, excludeId = null) => {
  const normalizedTerm = normalizeDictionaryTerm(term);
  if (!normalizedTerm) return false;

  const query = {
    term: { $regex: createFlexibleRegex(normalizedTerm) },
  };

  const sanitizedExcludeId = sanitizeId(excludeId);
  if (sanitizedExcludeId) {
    query._id = { $ne: sanitizedExcludeId };
  }

  const exists = await Dictionary.exists(query);
  return Boolean(exists);
};

export const createDictionary = async (payload) => {
  const term = normalizeDictionaryTerm(payload?.term);
  const definition = normalizeDictionaryDefinition(payload?.definition);
  const autoAnnotateEnabled = Boolean(payload?.autoAnnotateEnabled);
  if (!term) throw createHttpError('Thuật ngữ không được để trống.', 400);
  if (!definition) throw createHttpError('Định nghĩa không được để trống.', 400);
  const exists = await checkDuplicateTerm(term);
  if (exists) throw createHttpError('Thuật ngữ đã tồn tại trong từ điển.', 409);
  const dictionary = await Dictionary.create({
    term,
    definition,
    autoAnnotateEnabled,
  });
  let autoAnnotationSync = null;
  if (autoAnnotateEnabled) {
    autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
      questionModel: Question,
      dictionaryId: sanitizeId(dictionary?._id),
      term,
      enabled: true,
    });
  }
  return {
    ...mapDictionaryDoc(dictionary),
    autoAnnotationSync,
  };
};
export const updateDictionary = async (dictionaryId, payload) => {
  const sanitizedId = sanitizeId(dictionaryId);
  if (!sanitizedId) throw createHttpError('Thiếu ID từ điển.', 400);
  const dictionary = await Dictionary.findById(sanitizedId);
  if (!dictionary) throw createHttpError('Không tìm thấy từ điển.', 404);
  const updateData = {};
  if (Object.prototype.hasOwnProperty.call(payload, 'term')) {
    const normalizedTerm = normalizeDictionaryTerm(payload.term);
    if (!normalizedTerm) throw createHttpError('Thuật ngữ không được để trống.', 400);
    const exists = await checkDuplicateTerm(normalizedTerm, sanitizedId);
    if (exists) throw createHttpError('Thuật ngữ đã tồn tại trong từ điển.', 409);
    updateData.term = normalizedTerm;
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'definition')) {
    const normalizedDefinition = normalizeDictionaryDefinition(payload.definition);
    if (!normalizedDefinition) throw createHttpError('Định nghĩa không được để trống.', 400);
    updateData.definition = normalizedDefinition;
  }
  const hasAutoAnnotateFlag = Object.prototype.hasOwnProperty.call(payload, 'autoAnnotateEnabled');
  if (hasAutoAnnotateFlag) {
    updateData.autoAnnotateEnabled = Boolean(payload.autoAnnotateEnabled);
  }
  const updated = await Dictionary.findByIdAndUpdate(sanitizedId, updateData, {
    returnDocument: 'after',
    runValidators: true,
  });
  const beforeTerm = normalizeDictionaryTerm(dictionary?.term);
  const afterTerm = normalizeDictionaryTerm(updated?.term);
  const termChanged = beforeTerm !== afterTerm;
  const beforeAutoAnnotateEnabled = Boolean(dictionary?.autoAnnotateEnabled);
  const afterAutoAnnotateEnabled = Boolean(updated?.autoAnnotateEnabled);
  let autoAnnotationSync = null;
  if (
    hasAutoAnnotateFlag
    || (termChanged && (beforeAutoAnnotateEnabled || afterAutoAnnotateEnabled))
  ) {
    autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
      questionModel: Question,
      dictionaryId: sanitizedId,
      term: afterTerm,
      enabled: afterAutoAnnotateEnabled,
    });
  }
  return {
    ...mapDictionaryDoc(updated),
    autoAnnotationSync,
  };
};
export const bulkUpdateDictionaryAutoAnnotate = async ({
  dictionaryIds = [],
  enabled = true,
  onProgress = null,
}) => {
  const normalizedDictionaryIds = normalizeDictionaryIdList(dictionaryIds);
  if (!normalizedDictionaryIds.length) {
    throw createHttpError('Danh sách thuật ngữ cần cập nhật đang trống.', 400);
  }

  const nextEnabled = Boolean(enabled);
  const matchedDocs = await Dictionary.find(
    { _id: { $in: normalizedDictionaryIds } },
    '_id term autoAnnotateEnabled'
  ).lean();

  if (!matchedDocs.length) {
    throw createHttpError('Không tìm thấy thuật ngữ phù hợp để cập nhật tự động chú thích.', 404);
  }

  const changedDocs = matchedDocs.filter(
    (item) => Boolean(item?.autoAnnotateEnabled) !== nextEnabled
  );

  if (!changedDocs.length) {
    return {
      enabled: nextEnabled,
      totalTargets: normalizedDictionaryIds.length,
      resolvedTargets: matchedDocs.length,
      changedCount: 0,
      skippedCount: normalizedDictionaryIds.length,
      autoAnnotationSync: {
        dictionaryCount: 0,
        scannedQuestions: 0,
        primaryScannedQuestions: 0,
        rescannedQuestions: 0,
        updatedQuestions: 0,
        addedAnnotations: 0,
        removedAnnotations: 0,
      },
    };
  }

  const changedIds = changedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean);
  await Dictionary.updateMany(
    { _id: { $in: changedIds } },
    { $set: { autoAnnotateEnabled: nextEnabled, updatedAt: new Date() } }
  );

  const updatedDocs = await Dictionary.find(
    { _id: { $in: changedIds } },
    '_id term autoAnnotateEnabled'
  ).lean();

  /**
   * Chạy đồng bộ một lần cho toàn bộ thuật ngữ thay đổi
   * để tránh quét lại toàn bộ câu hỏi theo từng thuật ngữ.
   */
  const autoAnnotationSync = await syncBulkDictionaryAutoAnnotationForQuestions({
    questionModel: Question,
    dictionaries: updatedDocs.map((item) => ({
      dictionaryId: sanitizeId(item?._id),
      term: item?.term || '',
      enabled: Boolean(item?.autoAnnotateEnabled),
    })),
    onProgress,
  });

  return {
    enabled: nextEnabled,
    totalTargets: normalizedDictionaryIds.length,
    resolvedTargets: matchedDocs.length,
    changedCount: changedIds.length,
    skippedCount: normalizedDictionaryIds.length - changedIds.length,
    autoAnnotationSync,
  };
};

// Khởi tạo job nền cho thao tác bật/tắt chú thích hàng loạt để tránh timeout HTTP.
export const startDictionaryBulkAutoAnnotateJob = async ({
  dictionaryIds = [],
  enabled = true,
  execute = null,
} = {}) => {
  if (typeof execute !== 'function') {
    throw createHttpError('Thiếu hàm xử lý job bật/tắt chú thích hàng loạt.', 500);
  }

  const normalizedDictionaryIds = normalizeDictionaryIdList(dictionaryIds);
  if (!normalizedDictionaryIds.length) {
    throw createHttpError('Danh sách thuật ngữ cần cập nhật đang trống.', 400);
  }

  const job = createBulkActionJob({
    module: 'dictionary',
    action: DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    metadata: {
      totalTargets: normalizedDictionaryIds.length,
      enabled: Boolean(enabled),
    },
  });

  setImmediate(async () => {
    markBulkActionJobRunning(job.jobId);
    updateBulkActionJobProgress(job.jobId, {
      stage: 'prepare',
      processed: 0,
      total: 0,
      percent: 0,
      detail: {
        totalTargets: normalizedDictionaryIds.length,
      },
    });

    const reportProgress = (progress = {}) => {
      updateBulkActionJobProgress(job.jobId, progress);
    };

    try {
      const result = await execute({ reportProgress });
      markBulkActionJobCompleted(job.jobId, result || null);
    } catch (error) {
      markBulkActionJobFailed(job.jobId, {
        message: error?.message || 'Xử lý bật/tắt chú thích hàng loạt thất bại.',
      });
    }
  });

  return buildBulkActionJobResponse(job);
};

// Lấy trạng thái job bật/tắt chú thích hàng loạt để frontend polling.
export const getDictionaryBulkAutoAnnotateJobStatus = (jobId = '') => {
  const normalizedJobId = sanitizeId(jobId);
  if (!normalizedJobId) {
    throw createHttpError('Thiếu mã job xử lý bật/tắt chú thích hàng loạt.', 400);
  }

  const job = findBulkActionJob(normalizedJobId);
  if (!job) {
    throw createHttpError('Không tìm thấy job bật/tắt chú thích hàng loạt hoặc job đã hết hạn.', 404);
  }

  if (
    job.module !== 'dictionary'
    || job.action !== DICTIONARY_BULK_AUTO_ANNOTATE_ACTION
    || !Object.values(BULK_ACTION_JOB_STATUS).includes(job.status)
  ) {
    throw createHttpError('Job xử lý không hợp lệ cho thao tác bật/tắt chú thích hàng loạt.', 404);
  }

  return buildBulkActionJobResponse(job);
};

// Chuẩn hóa options confirm để controller và job nền dùng cùng một hợp đồng dữ liệu.
const normalizeDictionaryImportConfirmOptions = (
  confirmOptions,
  {
    includeCallbacks = false,
  } = {}
) => {
  const normalized = confirmOptions && typeof confirmOptions === 'object' ? confirmOptions : {};
  const mode = normalized?.mode === 'approval_queue' ? 'approval_queue' : 'direct';
  const persistHandler = typeof normalized?.persistHandler === 'function'
    ? normalized.persistHandler
    : null;
  const onProgress = typeof normalized?.onProgress === 'function'
    ? normalized.onProgress
    : null;
  const onCompleted = includeCallbacks && typeof normalized?.onCompleted === 'function'
    ? normalized.onCompleted
    : null;
  const onFailed = includeCallbacks && typeof normalized?.onFailed === 'function'
    ? normalized.onFailed
    : null;

  return {
    mode,
    persistHandler,
    onProgress,
    onCompleted,
    onFailed,
    executionOptions: {
      mode,
      persistHandler,
    },
  };
};

export const deleteDictionary = async (dictionaryId) => {
  const sanitizedId = sanitizeId(dictionaryId);
  if (!sanitizedId) throw createHttpError('Thiếu ID từ điển.', 400);

  const deleted = await Dictionary.findByIdAndDelete(sanitizedId);
  if (!deleted) throw createHttpError('Không tìm thấy từ điển.', 404);

  const actualDictionaryId = sanitizeId(deleted?._id) || sanitizedId;
  const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
    questionModel: Question,
    essayModel: Essay,
    dictionaryId: actualDictionaryId,
  });

  return {
    id: actualDictionaryId,
    linkedAnnotationCleanup,
  };
};

export const generateDictionaryImportTemplate = () => {
  const workbook = xlsx.utils.book_new();
  const rows = [
    DICTIONARY_SPREADSHEET_HEADERS,
    ['khoản 1 Điều 54 Luật Kinh doanh bất động sản 2023', 'Nội dung định nghĩa mẫu...'],
  ];
  const worksheet = xlsx.utils.aoa_to_sheet(rows);
  xlsx.utils.book_append_sheet(workbook, worksheet, IMPORT_TEMPLATE_SHEET_NAME);

  const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  return {
    fileName: IMPORT_TEMPLATE_FILE_NAME,
    buffer,
  };
};

export const previewDictionaryImportFromSpreadsheet = async (fileBuffer, sheetName = '', options = {}) => {
  const scanned = await scanDictionariesFromSpreadsheet(fileBuffer, sheetName);
  const { previewId, expiresAt } = saveImportPreview({
    importQueue: scanned.importQueue,
    results: scanned.results,
    selectedSheet: scanned.selectedSheet,
    summary: scanned.summary,
    sourceFileName: sanitizeId(options?.sourceFileName),
  });

  return {
    previewId,
    expiresAt,
    selectedSheet: scanned.selectedSheet,
    availableSheets: scanned.availableSheets,
    summary: scanned.summary,
    results: scanned.results,
  };
};

// Lấy thông tin preview để tạo batch trước khi xác nhận import.
export const getDictionaryImportPreviewInfo = async (previewId) => {
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) {
    throw createHttpError('Thiếu mã phiên quét import.', 400);
  }

  const previewData = getImportPreview(normalizedPreviewId);
  if (!previewData) {
    throw createHttpError('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.', 404);
  }

  const summary = previewData.summary || {};
  return {
    previewId: normalizedPreviewId,
    selectedSheet: sanitizeId(previewData.selectedSheet),
    sourceFileName: sanitizeId(previewData.sourceFileName),
    summary: {
      total: Number(summary.total || 0),
      createCount: Number(summary.createReady || 0),
      updateCount: Number(summary.updateReady || 0),
      warningCount: Number(summary.warnings || 0),
      errorCount: Number(summary.errors || 0),
      skippedCount: Number(summary.skipped || 0),
    },
  };
};

// Tìm job xác nhận import đang chạy theo previewId để tránh xử lý trùng khi người dùng bấm nhiều lần.
export const getActiveDictionaryImportConfirmJobByPreviewId = (previewId = '') => {
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) return null;

  const job = findActiveBulkActionJob({
    module: DICTIONARY_JOB_MODULE,
    action: DICTIONARY_IMPORT_CONFIRM_ACTION,
    metadata: {
      previewId: normalizedPreviewId,
    },
  });

  return buildBulkActionJobResponse(job);
};

// Khởi tạo job nền cho bước xác nhận import để request HTTP không bị giữ quá lâu.
export const startDictionaryImportConfirmJob = async (previewId, confirmOptions = null) => {
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) {
    throw createHttpError('Thiếu mã phiên quét import.', 400);
  }

  const previewData = getImportPreview(normalizedPreviewId);
  if (!previewData) {
    throw createHttpError('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.', 404);
  }

  const existingJob = getActiveDictionaryImportConfirmJobByPreviewId(normalizedPreviewId);
  if (existingJob) return existingJob;

  const {
    onCompleted,
    onFailed,
    executionOptions,
  } = normalizeDictionaryImportConfirmOptions(confirmOptions, {
    includeCallbacks: true,
  });

  const totalRows = Array.isArray(previewData.importQueue) ? previewData.importQueue.length : 0;
  const job = createBulkActionJob({
    module: DICTIONARY_JOB_MODULE,
    action: DICTIONARY_IMPORT_CONFIRM_ACTION,
    metadata: {
      previewId: normalizedPreviewId,
      totalRows,
    },
  });

  setImmediate(async () => {
    markBulkActionJobRunning(job.jobId);
    updateBulkActionJobProgress(job.jobId, {
      stage: 'confirming',
      processed: 0,
      total: totalRows,
      percent: totalRows > 0 ? 0 : 100,
      detail: {
        previewId: normalizedPreviewId,
      },
    });

    try {
      const confirmResult = await confirmDictionaryImportFromSpreadsheet(normalizedPreviewId, {
        ...executionOptions,
        // Job nhận tiến độ từ service confirm để frontend polling theo dõi được trạng thái xử lý.
        onProgress: (progress) => updateBulkActionJobProgress(job.jobId, progress),
      });

      const finalResult = onCompleted
        ? (await onCompleted(confirmResult)) || confirmResult
        : confirmResult;
      markBulkActionJobCompleted(job.jobId, finalResult);
    } catch (error) {
      if (onFailed) {
        try {
          await onFailed(error);
        } catch {
          // Callback lỗi không được làm mất trạng thái failed gốc của job import.
        }
      }

      markBulkActionJobFailed(job.jobId, {
        message: error?.message || 'Xác nhận import từ điển thất bại.',
        status: Number.isInteger(error?.status) ? error.status : 500,
      });
    }
  });

  return buildBulkActionJobResponse(job);
};

// Lấy trạng thái job xác nhận import để frontend polling đến khi hoàn tất hoặc thất bại.
export const getDictionaryImportConfirmJobStatus = (jobId = '') => {
  const normalizedJobId = sanitizeId(jobId);
  if (!normalizedJobId) {
    throw createHttpError('Thiếu mã job xác nhận import từ điển.', 400);
  }

  const job = findBulkActionJob(normalizedJobId);
  if (!job) {
    throw createHttpError('Không tìm thấy job xác nhận import từ điển hoặc job đã hết hạn.', 404);
  }

  if (
    job.module !== DICTIONARY_JOB_MODULE
    || job.action !== DICTIONARY_IMPORT_CONFIRM_ACTION
    || !Object.values(BULK_ACTION_JOB_STATUS).includes(job.status)
  ) {
    throw createHttpError('Job xử lý không hợp lệ cho thao tác xác nhận import từ điển.', 404);
  }

  return buildBulkActionJobResponse(job);
};

export const confirmDictionaryImportFromSpreadsheet = async (previewId, confirmOptions = null) => {
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) {
    throw createHttpError('Thiếu mã phiên quét import.', 400);
  }

  const previewData = getImportPreview(normalizedPreviewId);
  if (!previewData) {
    throw createHttpError('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.', 404);
  }

  const {
    mode,
    persistHandler,
    onProgress,
  } = normalizeDictionaryImportConfirmOptions(confirmOptions);

  if (mode === 'approval_queue' && !persistHandler) {
    throw createHttpError('Thiếu hàm xử lý lưu hàng chờ duyệt import.', 500);
  }

  const results = Array.isArray(previewData.results) ? previewData.results.map((item) => ({ ...item })) : [];
  const resultByRowIndex = new Map(results.map((item) => [item.rowIndex, item]));
  const existingMap = await buildExistingDictionaryMapByTerm();
  const seenTerms = new Set();

  let imported = 0;
  let queued = 0;
  let created = 0;
  let updated = 0;
  let processed = 0;
  const totalRows = Array.isArray(previewData.importQueue) ? previewData.importQueue.length : 0;
  const reportConfirmProgress = (item) => {
    if (!onProgress) return;

    // Báo tiến độ theo từng dòng import để job status phản ánh đúng lượng dữ liệu đã xử lý.
    onProgress({
      stage: 'confirming',
      processed,
      total: totalRows,
      percent: totalRows > 0 ? Math.round((processed / totalRows) * 100) : 100,
      detail: {
        rowIndex: item?.rowIndex || null,
        stt: item?.stt || '',
      },
    });
  };

  for (const item of previewData.importQueue || []) {
    processed += 1;
    const resultItem = resultByRowIndex.get(item.rowIndex);
    const action = item?.action === 'update' ? 'update' : 'create';
    const payload = {
      term: normalizeDictionaryTerm(item?.payload?.term),
      definition: normalizeDictionaryDefinition(item?.payload?.definition),
    };
    const termKey = buildDictionaryDuplicateKey(payload.term);

    if (!payload.term || !payload.definition) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = 'Dữ liệu thuật ngữ không hợp lệ khi xác nhận import.';
      }
      reportConfirmProgress(item);
      continue;
    }

    if (seenTerms.has(termKey)) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = 'Thuật ngữ bị trùng trong phiên xác nhận import.';
      }
      reportConfirmProgress(item);
      continue;
    }
    seenTerms.add(termKey);

    const existing = existingMap.get(termKey) || null;
    try {
      if (action === 'update') {
        const targetId = sanitizeId(item?.targetId || existing?.id);
        if (!targetId) {
          throw createHttpError('Không tìm thấy thuật ngữ đích để cập nhật.', 404);
        }

        if (existing && existing.definition === payload.definition) {
          if (resultItem) {
            resultItem.status = 'skip';
            resultItem.message = 'Nội dung không đổi, bỏ qua cập nhật.';
          }
          continue;
        }

        if (mode === 'approval_queue') {
          await persistHandler({
            operation: 'UPDATE',
            targetId,
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queued += 1;
          updated += 1;
          if (resultItem) resultItem.message = 'Đã gửi duyệt cập nhật';
        } else {
          await updateDictionary(targetId, payload);
          imported += 1;
          updated += 1;
          if (resultItem) resultItem.message = 'Đã cập nhật';
        }

        existingMap.set(termKey, { id: targetId, definition: payload.definition });
      } else {
        if (existing) {
          if (resultItem) {
            resultItem.status = 'error';
            resultItem.message = 'Thuật ngữ đã tồn tại trong hệ thống.';
          }
          continue;
        }

        if (mode === 'approval_queue') {
          await persistHandler({
            operation: 'CREATE',
            targetId: '',
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queued += 1;
          created += 1;
          if (resultItem) resultItem.message = 'Đã gửi duyệt tạo mới';
        } else {
          const createdDoc = await createDictionary(payload);
          imported += 1;
          created += 1;
          existingMap.set(termKey, {
            id: sanitizeId(createdDoc?.id),
            definition: payload.definition,
          });
          if (resultItem) resultItem.message = 'Đã lưu';
        }
      }
    } catch (error) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = error.message || 'Không thể xử lý thuật ngữ import.';
      }
    } finally {
      reportConfirmProgress(item);
    }
  }

  removeImportPreview(normalizedPreviewId);

  const summary = {
    total: results.length,
    imported,
    queued,
    created,
    updated,
    valid: results.filter((item) => item.status === 'ok').length,
    savable: results.filter((item) => item.status === 'ok' || item.status === 'warning').length,
    warnings: results.filter((item) => item.status === 'warning').length,
    skipped: results.filter((item) => item.status === 'skip').length,
    errors: results.filter((item) => item.status === 'error').length,
  };

  return { summary, results };
};

export default {
  listDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  bulkUpdateDictionaryAutoAnnotate,
  startDictionaryBulkAutoAnnotateJob,
  getDictionaryBulkAutoAnnotateJobStatus,
  deleteDictionary,
  checkDuplicateTerm,
  generateDictionaryImportTemplate,
  previewDictionaryImportFromSpreadsheet,
  getDictionaryImportPreviewInfo,
  getActiveDictionaryImportConfirmJobByPreviewId,
  startDictionaryImportConfirmJob,
  getDictionaryImportConfirmJobStatus,
  confirmDictionaryImportFromSpreadsheet,
};

