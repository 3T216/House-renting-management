import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Đích proxy cho /api lấy từ biến môi trường API_TARGET, để chạy song song
// nhiều máy chủ thử nghiệm mà không phải sửa tệp này.
const apiTarget = process.env.API_TARGET || 'http://localhost:5000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
