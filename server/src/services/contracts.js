// Quyết toán khi trả phòng: nợ = tổng hóa đơn chưa trả; cấn trừ = nợ + tiền bồi thường;
// cọc đủ thì hoàn phần dư, cọc thiếu thì chủ trọ phải thu phần còn thiếu mới được kết thúc.
import { OPEN_INVOICE_STATUSES } from '../lib/constants.js';

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

export async function computeSettlement(client, contract, damageFee = 0) {
  const invoices = await client.invoice.findMany({
    where: { contractId: contract.id, status: { in: [...OPEN_INVOICE_STATUSES, 'PENDING_APPROVAL'] } },
    orderBy: [{ year: 'asc' }, { month: 'asc' }],
    select: { id: true, month: true, year: true, totalAmount: true, status: true },
  });
  const unpaidInvoices = invoices.filter((invoice) => OPEN_INVOICE_STATUSES.includes(invoice.status));
  const pendingInvoices = invoices.filter((invoice) => invoice.status === 'PENDING_APPROVAL');

  const debt = sum(unpaidInvoices, (invoice) => invoice.totalAmount);
  const deduction = debt + damageFee;
  const deposit = contract.depositAmount;

  return {
    contractId: contract.id,
    deposit,
    debt,
    damageFee,
    deduction,
    refund: Math.max(0, deposit - deduction),
    shortfall: Math.max(0, deduction - deposit),
    unpaidInvoices,
    pendingApprovalCount: pendingInvoices.length,
    pendingInvoices,
  };
}
