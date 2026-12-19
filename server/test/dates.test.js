import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  vnDayNumber,
  vnParts,
  startOfVnDay,
  vnPeriod,
  contractCoversMonth,
  defaultDueDate,
  formatVnDate,
  comparePeriod,
  isFuturePeriod,
} from '../src/lib/dates.js';

test('ngày theo giờ Việt Nam: 17:00 UTC đã sang ngày hôm sau', () => {
  assert.deepEqual(vnParts(new Date('2026-11-05T16:59:59Z')), { year: 2026, month: 11, day: 5 });
  assert.deepEqual(vnParts(new Date('2026-11-05T17:00:00Z')), { year: 2026, month: 11, day: 6 });
});

test('ngày thuần 00:00 UTC và 17:00 UTC hôm trước cùng một ngày Việt Nam', () => {
  assert.equal(vnDayNumber(new Date('2026-11-05T00:00:00Z')), vnDayNumber(new Date('2026-11-04T17:00:00Z')));
});

test('đầu ngày giờ Việt Nam', () => {
  assert.equal(startOfVnDay(new Date('2026-11-05T20:00:00Z')).toISOString(), '2026-11-05T17:00:00.000Z');
});

test('kỳ hiện tại tính theo giờ Việt Nam, qua nửa đêm là sang tháng mới', () => {
  assert.deepEqual(vnPeriod(new Date('2026-12-31T16:59:00Z')), { month: 12, year: 2026 });
  assert.deepEqual(vnPeriod(new Date('2026-12-31T17:00:00Z')), { month: 1, year: 2027 });
});

test('hạn nộp mặc định là ngày 5 tháng sau, kể cả qua năm', () => {
  assert.equal(defaultDueDate(10, 2026).toISOString(), '2026-11-05T00:00:00.000Z');
  assert.equal(defaultDueDate(12, 2026).toISOString(), '2027-01-05T00:00:00.000Z');
});

test('hợp đồng có giao với tháng không', () => {
  const contract = { startDate: new Date('2026-03-15T00:00:00Z'), endDate: new Date('2026-09-10T00:00:00Z') };
  assert.equal(contractCoversMonth(contract, 3, 2026), true);
  assert.equal(contractCoversMonth(contract, 9, 2026), true);
  assert.equal(contractCoversMonth(contract, 2, 2026), false);
  assert.equal(contractCoversMonth(contract, 10, 2026), false);
});

test('định dạng ngày và so sánh kỳ', () => {
  assert.equal(formatVnDate(new Date('2026-11-05T00:00:00Z')), '05/11/2026');
  assert.ok(comparePeriod({ month: 1, year: 2027 }, { month: 12, year: 2026 }) > 0);
  assert.equal(comparePeriod({ month: 5, year: 2026 }, { month: 5, year: 2026 }), 0);
});

test('kỳ tương lai', () => {
  const now = new Date('2026-12-19T03:00:00Z');
  assert.equal(isFuturePeriod(12, 2026, now), false);
  assert.equal(isFuturePeriod(1, 2027, now), true);
  assert.equal(isFuturePeriod(11, 2026, now), false);
});
