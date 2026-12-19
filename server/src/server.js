import './env.js';
import { createApp } from './app.js';
import prisma from './prisma.js';
import { startStatusScheduler } from './services/statuses.js';

const PORT = Number(process.env.PORT) || 5000;

let app;
try {
  app = createApp();
} catch (error) {
  console.error(`\nKhông khởi động được máy chủ: ${error.message}\n`);
  process.exit(1);
}

const server = app.listen(PORT, () => {
  console.log(`Máy chủ đang chạy tại http://localhost:${server.address().port} (${process.env.NODE_ENV || 'development'})`);
});

server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Cổng ${PORT} đang được chương trình khác dùng. Đổi PORT trong server/.env hoặc tắt chương trình đó.`
      : `Lỗi máy chủ: ${error.message}`
  );
  process.exit(1);
});

// Hóa đơn quá hạn và hợp đồng hết hạn được đồng bộ lúc khởi động và mỗi giờ
const timer = startStatusScheduler();

function shutdown() {
  clearInterval(timer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
