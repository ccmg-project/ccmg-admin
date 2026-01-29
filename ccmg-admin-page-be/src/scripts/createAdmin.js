#!/usr/bin/env node
import 'dotenv/config';
import { createAdminAccount } from '../services/authService.js';

const [usernameArg, passwordArg, displayNameArg] = process.argv.slice(2);

const run = async () => {
  if (!usernameArg || !passwordArg) {
    console.error('Sử dụng: node src/scripts/createAdmin.js <username> <password> [displayName]');
    process.exit(1);
  }

  try {
    const admin = await createAdminAccount({
      username: usernameArg,
      password: passwordArg,
      displayName: displayNameArg,
    });

    console.log('✅ Đã tạo tài khoản quản trị:', admin.username);
    if (admin.displayName) {
      console.log('Tên hiển thị:', admin.displayName);
    }
  } catch (error) {
    console.error('❌ Không thể tạo tài khoản quản trị:', error.message);
    process.exitCode = 1;
  }
};

run();
