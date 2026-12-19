import './env.js';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { assertConfig, clientDistDir, corsOptions, isProduction, publicConfig } from './config.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { createLoginLimiter } from './middlewares/loginLimiter.js';

import authRoutes from './routes/auth.routes.js';
import roomRoutes from './routes/room.routes.js';
import tenantRoutes from './routes/tenant.routes.js';
import contractRoutes from './routes/contract.routes.js';
import utilityRoutes from './routes/utility.routes.js';
import invoiceRoutes from './routes/invoice.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import expenseRoutes from './routes/expense.routes.js';
import statsRoutes from './routes/stats.routes.js';

function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'same-origin',
  });
  next();
}

// Chạy production: Express phục vụ luôn giao diện đã build (client/dist), mọi đường dẫn
// không phải /api đều trả index.html để React Router xử lý (tải lại trang /rooms không bị 404).
function serveClient(app) {
  const dist = clientDistDir();
  const indexFile = path.join(dist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    console.warn(`Chưa có ${indexFile}: chạy "npm run build" để build giao diện. API vẫn hoạt động bình thường.`);
    return false;
  }
  app.use(
    express.static(dist, {
      index: false,
      setHeaders(res, file) {
        if (file.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });
  return true;
}

// Tạo ứng dụng Express nhưng không mở cổng, để máy chủ thật (server.js)
// và bộ test cùng dùng được. Thiếu cấu hình bắt buộc (JWT_SECRET) thì ném lỗi ngay.
export function createApp() {
  assertConfig();
  const app = express();
  app.disable('x-powered-by');
  app.locals.loginLimiter = createLoginLimiter();

  app.use(securityHeaders);
  app.use(cors(corsOptions()));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'OK',
      message: 'House Renting Management API is running smoothly!',
      timestamp: new Date().toISOString(),
    });
  });
  app.get('/api/config', (req, res) => res.json(publicConfig()));

  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/tenants', tenantRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/utilities', utilityRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/feedbacks', feedbackRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api', notFoundHandler);

  // Không có giao diện để phục vụ (không phải production, hoặc chưa build) thì đường dẫn lạ trả 404 JSON
  const servingClient = isProduction() && serveClient(app);
  if (!servingClient) app.use(notFoundHandler);

  app.use(errorHandler);
  return app;
}
