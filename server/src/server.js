import './env.js';
import { createApp } from './app.js';

const PORT = process.env.PORT || 5000;

createApp().listen(PORT, () => {
  console.log(`Máy chủ đang chạy tại http://localhost:${PORT}`);
});
