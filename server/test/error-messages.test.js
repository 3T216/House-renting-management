import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

// Câu lỗi là để người dùng thường đọc: tiếng Việt, không lộ tên trường, giá trị kỹ thuật trong mã.
const VIETNAMESE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹắằẳẵặấầẩẫậếềểễệốồổỗộớờởỡợứừửữựĂÂĐÊÔƠƯ]/i;
const CAMEL_CASE = /\b[a-z]+[A-Z][A-Za-z]*\b/;
const TECHNICAL_VALUE = /\b(?:true|false|null|undefined)\b|[{}]/;
const ALLOWED_TERMS = new Set(['kWh']);

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let server;
let factory;
let api;
let landlordToken;
let tenantToken;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlordToken = await server.login((await factory.landlord()).email);
  tenantToken = await server.login((await factory.tenant()).email);
});
after(() => server.close());

function assertReadable(label, message) {
  assert.equal(typeof message, 'string', `${label}: thiếu câu lỗi`);
  assert.match(message, VIETNAMESE, `${label}: câu lỗi không phải tiếng Việt: ${message}`);
  const camel = message.match(CAMEL_CASE);
  assert.ok(!camel || ALLOWED_TERMS.has(camel[0]), `${label}: câu lỗi còn tên trường kỹ thuật "${camel?.[0]}": ${message}`);
  assert.doesNotMatch(message, TECHNICAL_VALUE, `${label}: câu lỗi còn giá trị kỹ thuật: ${message}`);
}

// Mọi chuỗi trong mã nguồn (bỏ dòng chú thích), kèm vị trí; đoạn nội suy ${...} được cắt đi.
// Quét theo cả tệp để bắt luôn chỗ gọi hàm tạo lỗi xuống dòng giữa chừng.
const QUOTED = "(?:'((?:[^'\\\\\\n]|\\\\.)*)'|`((?:[^`\\\\\\n]|\\\\.)*)`)";

function sourceStrings() {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) files.push(full);
    }
  };
  walk(path.join(serverDir, 'src'));

  const all = [];
  const inErrorCalls = [];
  const callPattern = new RegExp(
    `(?:badRequest|conflict|notFound|forbidden|unauthorized|tooManyRequests)\\(\\s*${QUOTED}`,
    'g'
  );
  for (const file of files) {
    const source = fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line) => (line.trim().startsWith('//') ? '' : line))
      .join('\n');
    const where = (index) => `${path.relative(serverDir, file)}:${source.slice(0, index).split('\n').length}`;
    const clean = (match) => match.slice(1).find((part) => part !== undefined)?.replace(/\$\{[^}]*\}/g, '').replace(/\\[nrt]/g, ' ');

    for (const match of source.matchAll(new RegExp(QUOTED, 'g'))) {
      const text = clean(match);
      if (text && VIETNAMESE.test(text)) all.push({ where: where(match.index), text });
    }
    for (const match of source.matchAll(callPattern)) {
      const text = clean(match);
      if (text) inErrorCalls.push({ where: where(match.index), text });
    }
  }
  return { all, inErrorCalls };
}

test('trả phòng khi cọc thiếu: câu lỗi nói bằng lời thường, không có tên trường hay giá trị kỹ thuật', async () => {
  const { contract } = await factory.rented({}, { depositAmount: 1000000 });
  await factory.invoice({ contract, ...period(-1), status: 'OVERDUE', totalAmount: 3000000 });

  const res = await api.put(`/api/contracts/${contract.id}/terminate`, {}, { token: landlordToken });
  assert.equal(res.status, 409);
  assertReadable('trả phòng cọc thiếu', res.body.message);
  assert.doesNotMatch(res.body.message, /collectedRemaining/);
  assert.match(res.body.message, /thu thêm/);
  assert.match(res.body.message, /xác nhận đã thu/);
  assert.equal(res.body.shortfall, 2000000, 'số liệu máy đọc vẫn nằm ở trường riêng của phản hồi');
});

test('không câu chữ tiếng Việt nào trong mã nguồn còn tên trường tiếng Anh hay giá trị kỹ thuật', () => {
  const { all, inErrorCalls } = sourceStrings();
  assert.ok(all.length > 300, `chỉ tìm thấy ${all.length} chuỗi, bộ quét có thể đang hỏng`);
  assert.ok(inErrorCalls.length > 60, `chỉ tìm thấy ${inErrorCalls.length} câu lỗi, bộ quét có thể đang hỏng`);

  // Đối chứng dương: bộ quét phải bắt được câu lỗi cũ
  const sample = 'Cần thu thêm rồi gửi collectedRemaining: true.';
  assert.ok(CAMEL_CASE.test(sample) && TECHNICAL_VALUE.test(sample));

  const bad = all.filter(({ text }) => {
    const camel = text.match(CAMEL_CASE);
    return (camel && !ALLOWED_TERMS.has(camel[0])) || TECHNICAL_VALUE.test(text);
  });
  assert.deepEqual(bad, []);
  // Câu lỗi tạo bằng hàm lỗi nghiệp vụ đều phải có dấu tiếng Việt
  assert.deepEqual(inErrorCalls.filter(({ text }) => !VIETNAMESE.test(text)), []);
});

test('mọi lỗi kiểm tra dữ liệu ở các API đều là tiếng Việt dễ hiểu', async () => {
  const sweep = [
    ['POST', '/api/auth/register', {}, null],
    ['POST', '/api/auth/register', { email: 'khong-phai-email', password: '1', fullName: '' }, null],
    ['POST', '/api/auth/register', { email: 'a@b.vn', password: '123456', fullName: 'A', identityCard: 'abc' }, null],
    ['POST', '/api/auth/login', {}, null],
    ['PUT', '/api/auth/profile', { avatarUrl: 'khong-phai-duong-dan' }, 'landlord'],
    ['PUT', '/api/auth/change-password', { oldPassword: '', newPassword: '1' }, 'landlord'],
    ['GET', '/api/rooms?status=SAI&floor=a', undefined, 'landlord'],
    ['POST', '/api/rooms', { roomCode: '', floor: 'a', area: -1, basePrice: 0, status: 'RENTED' }, 'landlord'],
    ['PUT', '/api/rooms/abc', {}, 'landlord'],
    ['POST', '/api/contracts', {}, 'landlord'],
    ['POST', '/api/contracts', { roomId: 1, tenantId: 1, startDate: '2026-02-31', endDate: '2026-01-01', depositAmount: -1, monthlyRent: 0 }, 'landlord'],
    ['PUT', '/api/contracts/1/renew', { endDate: 'hôm qua' }, 'landlord'],
    ['PUT', '/api/contracts/1/terminate', { damageFee: 'nhiều', collectedRemaining: 'có' }, 'landlord'],
    ['PUT', '/api/contracts/1/occupants', { occupants: 'ai đó' }, 'landlord'],
    ['GET', '/api/contracts?status=SAI', undefined, 'landlord'],
    ['POST', '/api/utilities/record', { roomId: 'a', month: 13, year: 1900, electricityNew: 'x', waterNew: -1 }, 'landlord'],
    ['GET', '/api/utilities/status?month=0', undefined, 'landlord'],
    ['POST', '/api/invoices/generate', { roomId: 1, month: 1, year: 2026, otherCharge: 'x', dueDate: 'mai' }, 'landlord'],
    ['POST', '/api/invoices/generate-bulk', {}, 'landlord'],
    ['PUT', '/api/invoices/1', { otherCharge: -5, dueDate: 'mai' }, 'landlord'],
    ['PUT', '/api/invoices/1/reject-payment', {}, 'landlord'],
    ['GET', '/api/invoices?status=SAI&month=13', undefined, 'landlord'],
    ['POST', '/api/feedbacks', { roomId: 'a', title: '', content: '', category: 'SAI' }, 'tenant'],
    ['PUT', '/api/feedbacks/1/reply', { status: 'SAI' }, 'landlord'],
    ['POST', '/api/feedbacks/1/messages', {}, 'tenant'],
    ['POST', '/api/notifications', { title: '', content: '', type: 'SAI' }, 'landlord'],
    ['GET', '/api/notifications?limit=0', undefined, 'tenant'],
    ['PUT', '/api/settings', { electricityRate: -1, bankAccountNo: 'abc' }, 'landlord'],
    ['POST', '/api/expenses', { title: '', amount: 0, category: 'SAI', spentAt: 'hôm nay' }, 'landlord'],
    ['PUT', '/api/expenses/abc', {}, 'landlord'],
    ['GET', '/api/expenses?month=13', undefined, 'landlord'],
    ['POST', '/api/tenants', { fullName: '', email: 'x', password: '1' }, 'landlord'],
    ['PUT', '/api/tenants/1/reset-password', { password: '1' }, 'landlord'],
    ['GET', '/api/stats/dashboard?month=13', undefined, 'landlord'],
    ['GET', '/api/stats/revenue?year=1', undefined, 'landlord'],
    // Lỗi phân quyền, không tìm thấy, trái trạng thái
    ['POST', '/api/rooms', { roomCode: 'X' }, 'tenant'],
    ['GET', '/api/rooms/999999', undefined, 'landlord'],
    ['GET', '/api/contracts/999999', undefined, 'landlord'],
    ['PUT', '/api/contracts/999999/terminate', {}, 'landlord'],
    ['PUT', '/api/invoices/999999/cancel', {}, 'landlord'],
    ['PUT', '/api/invoices/999999/verify-payment', {}, 'landlord'],
    ['GET', '/api/invoices/999999/pdf', undefined, 'landlord'],
    ['GET', '/api/rooms', undefined, null],
    ['GET', '/api/khong-co-duong-nay', undefined, 'landlord'],
  ];
  const tokens = { landlord: landlordToken, tenant: tenantToken, null: undefined };

  let checked = 0;
  for (const [method, url, body, who] of sweep) {
    const label = `${method} ${url} ${JSON.stringify(body ?? '')}`;
    const res = await api.raw(method, url, { token: tokens[who], body });
    assert.ok(res.status >= 400 && res.status < 500, `${label}: mã ${res.status}, cần lỗi 4xx`);
    assertReadable(label, res.body?.message);
    for (const item of res.body?.errors ?? []) assertReadable(`${label} (${item.field})`, item.message);
    checked++;
  }
  assert.equal(checked, sweep.length);
});

test('tải biên lai sai loại tệp và JSON hỏng cũng báo bằng tiếng Việt', async () => {
  const broken = await api.raw('POST', '/api/auth/login', { headers: { 'Content-Type': 'application/json' }, form: '{"email": ' });
  assert.equal(broken.status, 400);
  assertReadable('JSON hỏng', broken.body.message);

  const { tenant, contract } = await factory.rented();
  const invoice = await factory.invoice({ contract, ...period(-1) });
  const token = await server.login(tenant.email);
  const form = new FormData();
  form.append('proof', new Blob(['không phải ảnh'], { type: 'text/plain' }), 'ghi-chu.txt');
  const res = await api.upload(`/api/invoices/${invoice.id}/submit-payment`, form, { token });
  assert.equal(res.status, 400);
  assertReadable('tệp sai loại', res.body.message);
});
