// Routes quản lý người dùng
import express from 'express';
import {
  listUsersController,
  getUserController,
  updateUserController,
  deleteUserController
} from '../controllers/userController.js';

const router = express.Router();

router.get('/users', listUsersController);
router.get('/users/:id', getUserController);
router.put('/users/:id', updateUserController);
router.delete('/users/:id', deleteUserController);

export default router;
