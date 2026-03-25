import Dictionary from '../models/Dictionary.js';
import { normalizeMultilineContent, normalizeQuestionContent } from '../utils/textSanitizer.js';

const sanitizeId = (value) =>
  typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '';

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

const mapDictionaryDoc = (doc) => {
  if (!doc) return null;

  return {
    id: doc.id,
    term: doc.term,
    definition: doc.definition,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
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
  return !!exists;
};

export const createDictionary = async (payload) => {
  const term = normalizeDictionaryTerm(payload?.term);
  const definition = normalizeDictionaryDefinition(payload?.definition);

  if (!term) throw createHttpError('Thuật ngữ không được để trống.', 400);
  if (!definition) throw createHttpError('Định nghĩa không được để trống.', 400);

  const exists = await checkDuplicateTerm(term);
  if (exists) throw createHttpError('Thuật ngữ đã tồn tại trong từ điển.', 409);

  const dictionary = await Dictionary.create({ term, definition });
  return mapDictionaryDoc(dictionary);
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

  const updated = await Dictionary.findByIdAndUpdate(sanitizedId, updateData, {
    new: true,
    runValidators: true,
  });

  return mapDictionaryDoc(updated);
};

export const deleteDictionary = async (dictionaryId) => {
  const sanitizedId = sanitizeId(dictionaryId);
  if (!sanitizedId) throw createHttpError('Thiếu ID từ điển.', 400);

  const deleted = await Dictionary.findByIdAndDelete(sanitizedId);
  if (!deleted) throw createHttpError('Không tìm thấy từ điển.', 404);

  return true;
};

export default {
  listDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  deleteDictionary,
  checkDuplicateTerm,
};
