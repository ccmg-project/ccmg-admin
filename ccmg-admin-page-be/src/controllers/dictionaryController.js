import httpStatus from 'http-status';
import {
  listDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  deleteDictionary,
  checkDuplicateTerm,
} from '../services/dictionaryService.js';

// Lấy danh sách từ điển (hỗ trợ tìm kiếm theo thuật ngữ/định nghĩa)
export const listDictionariesController = async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const dictionaries = await listDictionaries(search);

    res.json({ data: dictionaries });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết một từ điển
export const getDictionaryController = async (req, res, next) => {
  try {
    const dictionary = await getDictionary(req.params.id);
    res.json({ data: dictionary });
  } catch (error) {
    next(error);
  }
};

// Tạo mới từ điển
export const createDictionaryController = async (req, res, next) => {
  try {
    const dictionary = await createDictionary(req.validatedBody);
    res.status(httpStatus.CREATED).json({
      message: 'Tạo từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật từ điển
export const updateDictionaryController = async (req, res, next) => {
  try {
    const dictionary = await updateDictionary(req.params.id, req.validatedBody);
    res.json({
      message: 'Cập nhật từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa từ điển
export const deleteDictionaryController = async (req, res, next) => {
  try {
    await deleteDictionary(req.params.id);
    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra thuật ngữ trùng
export const checkDuplicateDictionaryController = async (req, res, next) => {
  try {
    const { term, excludeId } = req.query;
    if (!term) {
      return res.status(httpStatus.BAD_REQUEST).json({ message: 'Thiếu tham số term.' });
    }

    const exists = await checkDuplicateTerm(term, excludeId);
    res.json({ exists });
  } catch (error) {
    next(error);
  }
};

export default {
  listDictionariesController,
  getDictionaryController,
  createDictionaryController,
  updateDictionaryController,
  deleteDictionaryController,
  checkDuplicateDictionaryController,
};
