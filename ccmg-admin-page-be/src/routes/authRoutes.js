// Routes xác thực: đăng nhập, đăng xuất, làm mới token
import { Router } from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import { loginSchema } from '../validators/authValidator.js';
import { login, refresh, logout, logoutAll, getCurrentUser } from '../controllers/authController.js';
import authenticate from '../middlewares/authenticate.js';

const router = Router();

// Routes công khai
router.post('/login', validateRequest(loginSchema), login);
router.post('/refresh', refresh);

// Routes cần xác thực
router.get('/me', authenticate, getCurrentUser);
router.post('/logout', logout); // Logout không cần auth để tránh lỗi 401 khi token hết hạn
router.post('/logout-all', authenticate, logoutAll);

export default router;
