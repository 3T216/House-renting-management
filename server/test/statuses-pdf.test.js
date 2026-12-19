import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';
import fs from 'fs';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

const require = createRequire(import.meta.url);

let server;
let factory;
let api;
let landlordToken;
let statuses;
let pdf;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlordToken = await server.login((await factory.landlord()).email);
  statuses = await import('../src/services/statuses.js');
  pdf = await import('../src/services/pdf.js');
});
after(() => server.close());

const invoiceStatus = async (id) => (await server.prisma.invoice.findUnique({ where: { id } })).status;
const contractStatus = async (id) => (await server.prisma.contract.findUnique({ where: { id } })).status;

test('hóa đơn quá hạn chuyển đúng lúc hết ngày hạn nộp theo giờ Việt Nam', async () => {
  const ctx = await factory.rented();
  const due = new Date('2020-01-10T00:00:00Z');
  const invoice = await factory.invoice({ contract: ctx.contract, ...period(0), status: 'UNPAID', dueDate: due });

  // Đồng hồ giả ở năm 2020 để không chạm vào dữ liệu của test khác. 23:59 ngày 10/01 giờ Việt Nam (16:59 UTC): vẫn trong hạn
  const before = await statuses.syncStatuses(server.prisma, new Date('2020-01-10T16:59:00Z'));
  assert.equal(before.overdueInvoices, 0);
  assert.equal(await invoiceStatus(invoice.id), 'UNPAID');

  // 00:00 ngày 11/01 giờ Việt Nam (17:00 UTC): hết hạn
  const after = await statuses.syncStatuses(server.prisma, new Date('2020-01-10T17:00:00Z'));
  assert.equal(after.overdueInvoices, 1);
  assert.equal(await invoiceStatus(invoice.id), 'OVERDUE');

  const again = await statuses.syncStatuses(server.prisma, new Date('2020-01-10T17:00:00Z'));
  assert.equal(again.overdueInvoices, 0, 'chạy lại không đổi thêm gì');
});

test('chỉ hóa đơn Chưa thanh toán mới thành Quá hạn; đã trả, chờ duyệt, đã hủy giữ nguyên', async () => {
  const ctx = await factory.rented();
  const past = new Date('2020-01-01T00:00:00Z');
  const rows = {};
  for (const [k, status] of ['PAID', 'PENDING_APPROVAL', 'CANCELLED', 'OVERDUE'].entries()) {
    rows[status] = await factory.invoice({ contract: ctx.contract, ...period(-k), status, dueDate: past });
  }
  await statuses.syncStatuses(server.prisma);
  for (const status of Object.keys(rows)) assert.equal(await invoiceStatus(rows[status].id), status, status);
});

test('hợp đồng hết hạn theo cùng mốc, khách vẫn ở, hợp đồng đã thanh lý không bị đụng tới', async () => {
  const active = await factory.rented({}, { endDate: new Date('2020-03-05T00:00:00Z') });
  const ended = await factory.rented({}, { endDate: new Date('2020-03-05T00:00:00Z'), status: 'TERMINATED' });

  const early = await statuses.syncStatuses(server.prisma, new Date('2020-03-05T16:59:00Z'));
  assert.equal(early.expiredContracts, 0);
  assert.equal(await contractStatus(active.contract.id), 'ACTIVE');

  const late = await statuses.syncStatuses(server.prisma, new Date('2020-03-05T17:00:00Z'));
  assert.equal(late.expiredContracts, 1);
  assert.equal(await contractStatus(active.contract.id), 'EXPIRED');
  assert.equal(await contractStatus(ended.contract.id), 'TERMINATED');
  assert.equal((await server.prisma.room.findUnique({ where: { id: active.room.id } })).status, 'RENTED');
});

test('API danh sách tự đồng bộ trạng thái, không cần chờ bộ hẹn giờ', async () => {
  const lapsed = await factory.rented({}, { startDate: new Date('2019-01-01T00:00:00Z'), endDate: new Date('2019-12-31T00:00:00Z') });
  const contracts = await api.get(`/api/contracts?status=EXPIRED&roomId=${lapsed.room.id}`, { token: landlordToken });
  assert.equal(contracts.body.length, 1);
  assert.equal(await contractStatus(lapsed.contract.id), 'EXPIRED');

  const ctx = await factory.rented();
  const invoice = await factory.invoice({ contract: ctx.contract, ...period(-1), status: 'UNPAID', dueDate: new Date('2019-06-01T00:00:00Z') });
  const invoices = await api.get('/api/invoices?status=OVERDUE', { token: landlordToken });
  assert.ok(invoices.body.some((i) => i.id === invoice.id));
  assert.equal(await invoiceStatus(invoice.id), 'OVERDUE');

  const other = await factory.rented();
  const late = await factory.invoice({ contract: other.contract, ...period(-1), status: 'UNPAID', dueDate: new Date('2019-06-01T00:00:00Z') });
  const dashboard = await api.get('/api/stats/dashboard', { token: landlordToken });
  assert.equal(dashboard.status, 200);
  assert.equal(await invoiceStatus(late.id), 'OVERDUE', 'bảng điều khiển cũng đồng bộ trước khi đếm');
});

test('bộ hẹn giờ chạy ngay lúc khởi động và không giữ tiến trình sống', async () => {
  const ctx = await factory.rented();
  const invoice = await factory.invoice({ contract: ctx.contract, ...period(0), status: 'UNPAID', dueDate: new Date('2020-02-02T00:00:00Z') });
  const timer = statuses.startStatusScheduler({ intervalMs: 3600 * 1000 });
  try {
    assert.equal(timer.hasRef(), false);
    for (let i = 0; i < 50 && (await invoiceStatus(invoice.id)) !== 'OVERDUE'; i++) await new Promise((r) => setTimeout(r, 40));
    assert.equal(await invoiceStatus(invoice.id), 'OVERDUE');
  } finally {
    clearInterval(timer);
  }
});

test('phông nhúng trong PDF có đủ chữ cái tiếng Việt, có kèm giấy phép, không tải lúc chạy', () => {
  const fontkit = require('fontkit');
  const upper = 'AĂÂBCDĐEÊGHIKLMNOÔƠPQRSTUƯVXY';
  const marks = 'ÁÀẢÃẠẮẰẲẴẶẤẦẨẪẬÉÈẺẼẸẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌỐỒỔỖỘỚỜỞỠỢÚÙỦŨỤỨỪỬỮỰÝỲỶỸỴ';
  const letters = [...(upper + marks)].flatMap((c) => [c, c.toLowerCase()]).concat([...'₫³×→']);

  for (const file of [pdf.FONT_REGULAR, pdf.FONT_BOLD]) {
    const font = fontkit.openSync(file);
    const missing = letters.filter((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)));
    assert.deepEqual(missing, [], `phông ${file} thiếu chữ`);
  }
  // Đối chứng âm: thước đo phải báo thiếu với chữ Hán, không phải lúc nào cũng trả có
  assert.equal(fontkit.openSync(pdf.FONT_REGULAR).hasGlyphForCodePoint(0x4e2d), false);

  const license = pdf.FONT_REGULAR.replace(/ttf[\\/]DejaVuSans\.ttf$/, 'LICENSE');
  assert.ok(fs.existsSync(license), 'gói phông phải kèm tệp giấy phép');
  assert.match(fs.readFileSync(license, 'utf8'), /Bitstream Vera|DejaVu/);
});
