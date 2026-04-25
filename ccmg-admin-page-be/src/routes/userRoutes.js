// Routes quản lý người dùng
import express from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import { updateUserSchema } from '../validators/userValidator.js';
import {
  listUsersController,
  getUserController,
  updateUserController,
  deleteUserController
} from '../controllers/userController.js';

const router = express.Router();

const adminOnly = authorize(['admin']);

router.get('/users', adminOnly, listUsersController);
router.get('/users/:id', adminOnly, getUserController);
router.put('/users/:id', adminOnly, validateRequest(updateUserSchema), updateUserController);
router.delete('/users/:id', adminOnly, deleteUserController);

export default router;
