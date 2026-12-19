import './env.js';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './routes/auth.routes.js';
import roomRoutes from './routes/room.routes.js';
import contractRoutes from './routes/contract.routes.js';
import utilityRoutes from './routes/utility.routes.js';
import invoiceRoutes from './routes/invoice.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import statsRoutes from './routes/stats.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Tạo ứng dụng Express nhưng không mở cổng, để máy chủ thật (server.js)
// và bộ test cùng dùng được.
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'OK',
      message: 'House Renting Management API is running smoothly!',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/utilities', utilityRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/feedbacks', feedbackRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/stats', statsRoutes);

  app.use((err, req, res, next) => {
    console.error('Unhandled Server Error:', err);
    res.status(500).json({
      message: 'Đã xảy ra lỗi máy chủ nội bộ.',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  });

  return app;
}
