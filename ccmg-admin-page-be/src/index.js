// File chính khởi tạo Express server
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';

// Import các routes
import connectDB from './config/database.js';
import { connectApprovalDB } from './config/approvalDatabase.js';
import { connectProductionDB } from './config/productionDatabase.js';

import authRoutes from './routes/authRoutes.js';
import questionRoutes from './routes/questionRoutes.js';
import essayRoutes from './routes/essayRoutes.js';
import examRoutes from './routes/examRoutes.js';
import userRoutes from './routes/userRoutes.js';
import validationRoutes from './routes/validationRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import authenticate from './middlewares/authenticate.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandlers.js';
import { logRateLimitHit } from './services/security/securityLogger.js';
import topicRoutes from './routes/topicRoutes.js';
import lessonRoutes from './routes/lessonRoutes.js';
import bannerRoutes from './routes/bannerRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import videoAdRoutes from './routes/videoAdRoutes.js';
import dictionaryRoutes from './routes/dictionaryRoutes.js';
import ttsAbbreviationRoutes from './routes/ttsAbbreviationRoutes.js';
import approvalRoutes from './routes/approvalRoutes.js';
import { startCronJobs } from './services/system/cronJobService.js';
import { isApprovalEnabled } from './services/approval/approvalConfig.js';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Cấu hình CORS - chỉ cho phép các domain được khai báo
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
  : ['http://localhost:3000'];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('CORS không cho phép truy cập từ nguồn này.'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Helmet giúp bảo vệ app khỏi các lỗ hổng web phổ biến
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: isProduction
      ? {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.gstatic.com'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
        },
      }
      : false,
  })
);

// Giới hạn số request chung: 1000 req / 10 phút
const generalLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isProduction ? 1000 : 20000,
  message: { message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' },
  handler: (req, res, next, options) => {
    logRateLimitHit(req);
    res.status(options.statusCode).json(options.message);
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Giới hạn riêng cho auth: 100 req / 10 phút (chống brute force)
const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isProduction ? 100 : 10000,
  message: { message: 'Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau.' },
  handler: (req, res, next, options) => {
    logRateLimitHit(req);
    res.status(options.statusCode).json(options.message);
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(generalLimiter);

// Log request - dev hiển thị màu, production log đầy đủ
app.use(morgan(isProduction ? 'combined' : 'dev'));

// Health check endpoint
app.get('/healthz', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes công khai (có rate limit riêng)
app.use('/api/auth', authLimiter, authRoutes);

// Routes cần xác thực
app.use('/api', authenticate, questionRoutes);
app.use('/api', authenticate, essayRoutes);
app.use('/api', authenticate, examRoutes);
app.use('/api', authenticate, userRoutes);
app.use('/api', authenticate, validationRoutes);
app.use('/api', authenticate, announcementRoutes);
app.use('/api', authenticate, dictionaryRoutes);
app.use('/api', authenticate, ttsAbbreviationRoutes);
app.use('/api/categories/:category/topics', authenticate, topicRoutes);
app.use('/api/categories/:category/topics/:topicId/lessons', authenticate, lessonRoutes);
app.use('/api/banners', authenticate, bannerRoutes);
app.use('/api/video-ads', authenticate, videoAdRoutes);
app.use('/api/upload', authenticate, uploadRoutes);
if (isApprovalEnabled()) {
  app.use('/api', authenticate, approvalRoutes);
}

// Xử lý lỗi 404 và lỗi chung
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;

app.listen(PORT, async () => {
  try {
    // Kết nối cơ sở dữ liệu
    await connectDB();
    if (isApprovalEnabled()) {
      await connectApprovalDB();
      await connectProductionDB();
    }

    console.log(`Server đang lắng nghe tại http://localhost:${PORT}`);

    // Khởi động các tác vụ nền (Cron Jobs)
    startCronJobs();

    if (!isProduction) {
      console.log(`CORS cho phép: ${allowedOrigins.join(', ')}`);
    }
  } catch (error) {
    console.error('Khoi dong server that bai:', error.message);
    process.exit(1);
  }
});

