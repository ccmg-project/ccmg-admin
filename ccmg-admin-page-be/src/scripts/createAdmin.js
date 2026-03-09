import 'dotenv/config';
import connectDB from '../config/database.js';
import mongoose from 'mongoose';
import { createAdminAccount } from '../services/authService.js';

const [usernameArg, passwordArg, displayNameArg, roleArg] = process.argv.slice(2);

const run = async () => {
  if (!usernameArg || !passwordArg) {
    console.error('Sử dụng: node src/scripts/createAdmin.js <username> <password> [displayName] [role]');
    console.error('Ví dụ: node src/scripts/createAdmin.js nva 123456 "Nguyen Van A" law');
    process.exit(1);
  }

  // Nếu người dùng không nhập tham số thứ 4 (role), mặc định sẽ sử dụng logic cũ dưới DB (DEFAULT_ROLES=['admin']) 
  const roles = roleArg ? [roleArg] : ['admin'];

  await connectDB();

  try {
    const admin = await createAdminAccount({
      username: usernameArg,
      password: passwordArg,
      displayName: displayNameArg,
      roles: roles,
    });

    console.log('✅ Đã tạo tài khoản quản trị:', admin.username);
    if (admin.displayName) {
      console.log('Tên hiển thị:', admin.displayName);
    }
    console.log('Quyền (Roles):', admin.roles.join(', '));
  } catch (error) {
    console.error('❌ Không thể tạo tài khoản quản trị:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Đã ngắt kết nối database.');
  }
};

run();
