// Controller quản lý người dùng
import userService from '../services/user/userService.js';

// Lấy danh sách người dùng với phân trang
export const listUsersController = async (req, res, next) => {
  try {
    const { page, limit, search, platform } = req.query;
    const result = await userService.listUsers({ page, limit, search, platform });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

// Lấy thông tin 1 người dùng
export const getUserController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await userService.getUserById(id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }
    res.json(user);
  } catch (error) {
    next(error);
  }
};

// Cập nhật thông tin người dùng
export const updateUserController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const payload = req.validatedBody || req.body;
    const updatedUser = await userService.updateUser(id, payload);
    res.json(updatedUser);
  } catch (error) {
    next(error);
  }
};

// Xóa người dùng
export const deleteUserController = async (req, res, next) => {
  try {
    const { id } = req.params;
    await userService.deleteUser(id);
    res.json({ message: 'Xóa người dùng thành công.' });
  } catch (error) {
    next(error);
  }
};
