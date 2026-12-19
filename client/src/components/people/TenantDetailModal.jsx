import React from 'react';
import { FileText, Receipt } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Modal from '../Modal';
import Loading from '../Loading';
import ErrorState from '../ErrorState';
import EmptyState from '../EmptyState';
import StatusBadge from '../StatusBadge';
import { formatDate, formatMoney, formatPeriod } from '../../utils/format';

const METHOD_LABELS = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', QR: 'Quét mã QR', DEPOSIT: 'Trừ vào cọc' };

// Chi tiết một khách: thông tin liên hệ, lịch sử thuê phòng (kèm người ở cùng) và các hóa đơn.
export default function TenantDetailModal({ tenantId, fallbackName, onClose }) {
  const { data: tenant, loading, error, reload } = useLoad(async () => (await api.get(`/tenants/${tenantId}`)).data);

  return (
    <Modal
      onClose={onClose}
      maxWidth={880}
      title={tenant ? tenant.fullName : fallbackName || 'Khách thuê'}
      subtitle={tenant ? tenant.email : undefined}
    >
      {loading && <Loading label="Đang tải thông tin khách..." />}
      {error && <ErrorState message={error} onRetry={reload} compact />}
      {tenant && (
        <div className="detail-stack">
          <dl className="detail-grid">
            <div>
              <dt>Số điện thoại</dt>
              <dd>{tenant.phone || 'Chưa có'}</dd>
            </div>
            <div>
              <dt>Số CCCD</dt>
              <dd>{tenant.identityCard || 'Chưa có'}</dd>
            </div>
            <div>
              <dt>Tạo tài khoản</dt>
              <dd>{formatDate(tenant.createdAt)}</dd>
            </div>
            <div>
              <dt>Đang nợ</dt>
              <dd className={tenant.outstandingDebt > 0 ? 'text-danger' : 'text-ok'}>
                {tenant.outstandingDebt > 0 ? formatMoney(tenant.outstandingDebt) : 'Không nợ'}
              </dd>
            </div>
          </dl>

          <section aria-label="Lịch sử thuê phòng">
            <h3 className="detail-heading">
              <FileText size={16} aria-hidden="true" /> Lịch sử thuê phòng
            </h3>
            {tenant.contracts.length === 0 ? (
              <EmptyState compact icon={FileText} title="Chưa thuê phòng nào" message="Lập hợp đồng ở trang Hợp đồng để khách có phòng." />
            ) : (
              <div className="table-container">
                <table className="data-table table-stack">
                  <thead>
                    <tr>
                      <th>Phòng</th>
                      <th>Thời gian thuê</th>
                      <th>Giá thuê</th>
                      <th>Tiền cọc</th>
                      <th>Người ở cùng</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenant.contracts.map((c) => (
                      <tr key={c.id}>
                        <td data-label="Phòng">
                          <strong>{c.room?.roomCode}</strong>
                        </td>
                        <td data-label="Thời gian thuê">
                          {formatDate(c.startDate)} đến {formatDate(c.endDate)}
                          {c.terminatedAt && <span className="cell-note">Trả phòng {formatDate(c.terminatedAt)}</span>}
                        </td>
                        <td data-label="Giá thuê">{formatMoney(c.monthlyRent)}</td>
                        <td data-label="Tiền cọc">
                          {formatMoney(c.depositAmount)}
                          {c.status === 'TERMINATED' && <span className="cell-note">Hoàn lại {formatMoney(c.depositRefund || 0)}</span>}
                        </td>
                        <td data-label="Người ở cùng">{c.occupants?.length > 0 ? c.occupants.map((o) => o.fullName).join(', ') : 'Không có'}</td>
                        <td data-label="Trạng thái">
                          <StatusBadge type="contract" status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Hóa đơn của khách">
            <h3 className="detail-heading">
              <Receipt size={16} aria-hidden="true" /> Hóa đơn
            </h3>
            {tenant.invoices.length === 0 ? (
              <EmptyState compact icon={Receipt} title="Chưa có hóa đơn" />
            ) : (
              <div className="table-container">
                <table className="data-table table-stack">
                  <thead>
                    <tr>
                      <th>Kỳ</th>
                      <th>Phòng</th>
                      <th>Tổng tiền</th>
                      <th>Hạn nộp</th>
                      <th>Trạng thái</th>
                      <th>Cách trả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenant.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td data-label="Kỳ">{formatPeriod(inv.month, inv.year)}</td>
                        <td data-label="Phòng">{inv.room?.roomCode}</td>
                        <td data-label="Tổng tiền">
                          <strong>{formatMoney(inv.totalAmount)}</strong>
                        </td>
                        <td data-label="Hạn nộp">{formatDate(inv.dueDate)}</td>
                        <td data-label="Trạng thái">
                          <StatusBadge type="invoice" status={inv.status} />
                        </td>
                        <td data-label="Cách trả">{METHOD_LABELS[inv.paymentMethod] || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
      <div className="modal-footer">
        <button type="button" onClick={onClose} className="btn btn-secondary">
          Đóng
        </button>
      </div>
    </Modal>
  );
}
