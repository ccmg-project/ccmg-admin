import User from '../../models/User.js';

const mapUserDoc = (u) => {
  if (!u) return null;
  return {
    id: u.id,
    userName: u.name,
    displayName: u.name,
    phoneNumber: u.phoneNumber,
    phone: u.phoneNumber,
    email: u.email || '',
    gender: u.gender,
    avatar: u.avatar,
    bod: u.bod,
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt
  };
};

export const listUsers = async ({ page = 1, limit = 10, search = '' }) => {
  const query = {};

  if (search) {
    const searchRegex = new RegExp(search, 'i');
    query.$or = [
      { name: searchRegex },
      { email: searchRegex },
      { phoneNumber: searchRegex }
    ];
  }

  const limitNum = Number(limit);
  const pageNum = Number(page);
  const skip = (pageNum - 1) * limitNum;

  const users = await User.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limitNum);

  const total = await User.countDocuments(query);

  return {
    data: users.map(mapUserDoc),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum)
    }
  };
};

export const getUserById = async (id) => {
  const user = await User.findById(id);
  return mapUserDoc(user);
};

export const updateUser = async (id, data) => {
  const updateData = { ...data };

  if (updateData.userName && !updateData.name) {
    updateData.name = updateData.userName;
  }
  if (updateData.displayName && !updateData.name) {
    updateData.name = updateData.displayName;
  }
  if (updateData.phone && !updateData.phoneNumber) {
    updateData.phoneNumber = updateData.phone;
  }

  const user = await User.findByIdAndUpdate(id, updateData, { returnDocument: 'after', runValidators: true });
  if (!user) {
    throw new Error('Không tìm thấy người dùng.');
  }

  return mapUserDoc(user);
};

export const deleteUser = async (id) => {
  await User.findByIdAndDelete(id);
  return true;
};

export default {
  listUsers,
  getUserById,
  updateUser,
  deleteUser
};
