import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateInvoice, usageBetween, totalWithOtherCharge } from '../src/services/billing.js';

const base = {
  roomCharge: 3500000,
  electricityUsage: 135,
  waterUsage: 8,
  electricityRate: 3500,
  waterRate: 25000,
  internetCharge: 100000,
  trashCharge: 30000,
  otherCharge: 0,
};

test('tính đủ từng khoản và tổng hóa đơn', () => {
  const result = calculateInvoice(base);
  assert.equal(result.electricityCharge, 472500);
  assert.equal(result.waterCharge, 200000);
  assert.equal(result.totalAmount, 3500000 + 472500 + 200000 + 100000 + 30000);
});

test('chụp lại số tiêu thụ và đơn giá để đổi giá sau này không làm sai hóa đơn cũ', () => {
  const result = calculateInvoice(base);
  assert.equal(result.electricityUsage, 135);
  assert.equal(result.waterUsage, 8);
  assert.equal(result.electricityRate, 3500);
  assert.equal(result.waterRate, 25000);
});

test('phí khác cộng vào tổng', () => {
  assert.equal(calculateInvoice({ ...base, otherCharge: 50000 }).totalAmount, 4352500);
});

test('internet, rác, phí khác mặc định 0', () => {
  const { internetCharge, trashCharge, otherCharge, ...rest } = base;
  const result = calculateInvoice(rest);
  assert.equal(result.internetCharge, 0);
  assert.equal(result.trashCharge, 0);
  assert.equal(result.otherCharge, 0);
  assert.equal(result.totalAmount, 3500000 + 472500 + 200000);
});

test('không dùng điện nước thì chỉ còn các khoản cố định', () => {
  const result = calculateInvoice({ ...base, electricityUsage: 0, waterUsage: 0 });
  assert.equal(result.totalAmount, 3500000 + 100000 + 30000);
});

test('số tiêu thụ lẻ được làm tròn tới đồng', () => {
  const result = calculateInvoice({ ...base, electricityUsage: 12.5, electricityRate: 3333, waterUsage: 0.3 });
  assert.equal(result.electricityCharge, Math.round(12.5 * 3333));
  assert.equal(result.waterCharge, 7500);
  assert.ok(Number.isInteger(result.totalAmount));
});

test('từ chối số âm, chữ và giá trị thiếu', () => {
  assert.throws(() => calculateInvoice({ ...base, roomCharge: -1 }), RangeError);
  assert.throws(() => calculateInvoice({ ...base, electricityRate: NaN }), RangeError);
  assert.throws(() => calculateInvoice({ ...base, waterUsage: '8' }), RangeError);
  assert.throws(() => calculateInvoice({ ...base, roomCharge: undefined }), RangeError);
});

test('số tiêu thụ giữa hai lần ghi công tơ không dính sai số dấu phẩy động', () => {
  assert.equal(usageBetween(1320.1, 1455.3), 135.2);
  assert.equal(usageBetween(100, 100), 0);
  assert.equal(usageBetween(0, 85), 85);
  assert.equal(usageBetween(200, 150), 0);
});

test('sửa phí khác giữ nguyên các khoản đã chụp lại', () => {
  const invoice = calculateInvoice(base);
  assert.equal(totalWithOtherCharge(invoice, 0), invoice.totalAmount);
  assert.equal(totalWithOtherCharge(invoice, 120000), invoice.totalAmount + 120000);
  assert.throws(() => totalWithOtherCharge(invoice, -5), RangeError);
});
