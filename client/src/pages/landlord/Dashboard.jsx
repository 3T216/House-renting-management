import 'chart.js/auto';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Home,
  CheckCircle2,
  DollarSign,
  AlertTriangle,
  Zap,
  Receipt,
  MessageSquareWarning,
  PieChart as PieIcon,
  TrendingUp,
  Wallet,
  PiggyBank,
  FileDown,
  CalendarClock,
  CircleCheck,
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import PeriodPicker from '../../components/money/PeriodPicker';
import StatTile from '../../components/money/StatTile';
import { currentPeriod } from '../../components/money/period';
import { downloadFile } from '../../services/files';
import { formatMoney, formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
);

// Rút gọn số tiền trên trục biểu đồ: 12.500.000 -> "12,5 tr"
const shortMoney = (v) => {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  if (abs >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (abs >= 1e3) return `${(v / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} k`;
  return String(v);
};

const daysLeftText = (days) => {
  if (days < 0) return `Đã quá hạn ${-days} ngày`;
  if (days === 0) return 'Hết hạn hôm nay';
  return `Còn ${days} ngày`;
};

export default function Dashboard() {
  const toast = useToast();
  const [period, setPeriod] = useState(currentPeriod);
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, reload } = useLoad(async () => {
    const [dashRes, revRes] = await Promise.all([
      api.get('/stats/dashboard', { params: { month: period.month, year: period.year } }),
      api.get('/stats/revenue', { params: { year: period.year } }),
    ]);
    return { stats: dashRes.data, revenueData: revRes.data };
  }, [period.month, period.year]);

  if (loading) return <Loading label="Đang nạp dữ liệu thống kê..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { stats, revenueData } = data;
  const finance = stats.finance;
  const alerts = stats.alerts;
  const missing = stats.roomsMissingReadings || [];
  const expiring = stats.expiringContracts || [];
  const hasRevenue = revenueData.some((d) => d.totalRevenue > 0 || d.expense > 0 || d.unpaidAmount > 0);
  const todo = (alerts.pendingApprovalsCount || 0) + (alerts.pendingFeedbacksCount || 0) + (alerts.overdueInvoicesCount || 0);
  const profit = finance.profitThisMonth;
  const m = period.month;

  // Số phòng và tổng nợ luôn là số hôm nay: hệ thống không lưu trạng thái phòng của các tháng trước
  const today = currentPeriod();
  const isCurrentPeriod = period.month === today.month && period.year === today.year;
  const todayNote = isCurrentPeriod ? '' : `. Số hôm nay, không phải của tháng ${m}/${period.year}`;

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadFile(`/stats/export?year=${period.year}`, `bao-cao-doanh-thu-${period.year}.xlsx`);
      toast.success(`Đã tải báo cáo năm ${period.year}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không xuất được báo cáo Excel.'));
    } finally {
      setExporting(false);
    }
  };

  // Biểu đồ theo năm: doanh thu đã thu (tiền phòng + điện nước) cộng dồn, chi phí đứng riêng, lợi nhuận là đường
  const barChartData = {
    labels: revenueData.map((d) => d.label),
    datasets: [
      {
        type: 'bar',
        label: 'Tiền phòng đã thu',
        data: revenueData.map((d) => d.roomRevenue),
        backgroundColor: '#4f46e5',
        borderRadius: 4,
        stack: 'thu',
      },
      {
        type: 'bar',
        label: 'Điện, nước & dịch vụ đã thu',
        data: revenueData.map((d) => d.utilityRevenue),
        backgroundColor: '#0ea5e9',
        borderRadius: 4,
        stack: 'thu',
      },
      {
        type: 'bar',
        label: 'Chi phí',
        data: revenueData.map((d) => d.expense),
        backgroundColor: '#f59e0b',
        borderRadius: 4,
        stack: 'chi',
      },
      {
        type: 'line',
        label: 'Lợi nhuận',
        data: revenueData.map((d) => d.profit),
        borderColor: '#10b981',
        backgroundColor: '#10b981',
        borderWidth: 2,
        tension: 0.25,
        pointRadius: 3,
      },
    ],
  };

  const roomCounts = [
    { label: 'Đang thuê', value: stats.rooms.rented, color: '#ef4444' },
    { label: 'Còn trống', value: stats.rooms.vacant, color: '#10b981' },
    { label: 'Bảo trì', value: stats.rooms.maintenance, color: '#f59e0b' },
    { label: 'Ngừng sử dụng', value: stats.rooms.inactive || 0, color: '#94a3b8' },
  ].filter((r, i) => i < 3 || r.value > 0);

  const doughnutData = {
    labels: roomCounts.map((r) => r.label),
    datasets: [
      {
        data: roomCounts.map((r) => r.value),
        backgroundColor: roomCounts.map((r) => r.color),
        borderWidth: 2,
        borderColor: '#ffffff',
      },
    ],
  };

  return (
    <div className="page-stack" style={{ gap: 28 }}>
      <div className="page-head">
        <div>
          <h2 className="page-title">Tổng Quan Tháng {m}/{period.year}</h2>
          <p className="page-sub">Chọn tháng và năm để xem số liệu của kỳ đó.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleExport} disabled={exporting}>
            <FileDown size={18} /> {exporting ? 'Đang xuất...' : `Xuất Excel năm ${period.year}`}
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <PeriodPicker month={period.month} year={period.year} onChange={setPeriod} idPrefix="dash" />
      </div>

      {/* Hàng thẻ số liệu */}
      <div className="tile-grid">
        <StatTile
          label="Tỷ lệ lấp đầy hiện tại"
          value={`${stats.rooms.occupancyRate}%`}
          hint={`${stats.rooms.rented} / ${stats.rooms.total} phòng đang thuê${todayNote}`}
          color="#4f46e5"
          icon={Home}
          iconBg="#eef2ff"
          iconColor="#4f46e5"
        />
        <StatTile
          label={`Đã thu tháng ${m}`}
          value={formatMoney(finance.totalCollectedThisMonth)}
          hint={`Tổng hóa đơn tháng: ${formatMoney(finance.totalInvoicedThisMonth)}`}
          color="#10b981"
          icon={DollarSign}
          iconBg="#d1fae5"
          iconColor="#059669"
        />
        <StatTile
          label={`Chi phí tháng ${m}`}
          value={formatMoney(finance.totalExpensesThisMonth)}
          hint="Tính theo ngày chi. Ghi ở mục Chi phí vận hành."
          color="#d97706"
          icon={Wallet}
          iconBg="#fef3c7"
          iconColor="#d97706"
        />
        <StatTile
          label={`Lợi nhuận tháng ${m}`}
          value={formatMoney(profit)}
          hint="Đã thu trừ chi phí"
          color={profit < 0 ? '#dc2626' : '#059669'}
          icon={PiggyBank}
          iconBg={profit < 0 ? '#fee2e2' : '#d1fae5'}
          iconColor={profit < 0 ? '#dc2626' : '#059669'}
        />
        <StatTile
          label="Tổng nợ hiện tại"
          value={formatMoney(finance.totalOutstandingDebt)}
          hint={`Gồm chưa nộp, quá hạn và chờ duyệt${todayNote}`}
          color="#ef4444"
          icon={AlertTriangle}
          iconBg="#fee2e2"
          iconColor="#dc2626"
        />
        <StatTile
          label="Việc cần xử lý ngay"
          value={String(todo)}
          hint={`${alerts.pendingApprovalsCount} bill chờ duyệt, ${alerts.pendingFeedbacksCount} phản ánh, ${alerts.overdueInvoicesCount} hóa đơn quá hạn`}
          color="#f59e0b"
          icon={CheckCircle2}
          iconBg="#fef3c7"
          iconColor="#d97706"
        />
      </div>

      {/* Việc cần làm theo kỳ */}
      <div className="split-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Zap size={20} color="#f59e0b" /> Phòng chưa ghi điện nước
            </h2>
            <span className="field-hint" style={{ marginTop: 0 }}>Tháng {m}/{period.year}</span>
          </div>
          {missing.length === 0 ? (
            <div className="notice-box ok" role="status" style={{ marginTop: 0 }}>
              <CircleCheck size={16} style={{ flexShrink: 0 }} />
              <span>Tất cả phòng đang có người đã ghi điện nước tháng này.</span>
            </div>
          ) : (
            <>
              <ul className="bulk-list" aria-label="Phòng chưa ghi điện nước">
                {missing.map((r) => (
                  <li key={r.roomId} className="bulk-row">
                    <div className="bulk-row-main">
                      <strong>{r.roomCode}</strong>
                      <span className="bulk-row-sub">{r.tenantName}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/landlord/utilities" className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
                <Zap size={14} /> Ghi điện nước ngay
              </Link>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <CalendarClock size={20} color="#4f46e5" /> Hợp đồng sắp hết hạn
            </h2>
            <span className="field-hint" style={{ marginTop: 0 }}>Trong 30 ngày tới</span>
          </div>
          {expiring.length === 0 ? (
            <div className="notice-box ok" role="status" style={{ marginTop: 0 }}>
              <CircleCheck size={16} style={{ flexShrink: 0 }} />
              <span>Không có hợp đồng nào sắp hết hạn.</span>
            </div>
          ) : (
            <>
              <ul className="bulk-list" aria-label="Hợp đồng sắp hết hạn">
                {expiring.map((c) => (
                  <li key={c.id} className="bulk-row">
                    <div className="bulk-row-main">
                      <strong>{c.roomCode}</strong>
                      <span className="bulk-row-sub">{c.tenantName}</span>
                    </div>
                    <div className="bulk-row-side">
                      <span className={`days-left ${c.daysLeft < 0 ? 'late' : ''}`}>
                        {daysLeftText(c.daysLeft)} ({formatDate(c.endDate)})
                      </span>
                      {c.status === 'EXPIRED' && <StatusBadge type="contract" status="EXPIRED" />}
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/landlord/contracts" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
                Gia hạn hoặc trả phòng
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Hàng biểu đồ */}
      <div className="dashboard-charts">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <TrendingUp size={20} color="#4f46e5" /> Thu, Chi & Lợi Nhuận Năm {period.year}
            </h2>
            <span style={{ fontSize: '13px', color: '#64748b' }}>Đơn vị: nghìn (k), triệu (tr)</span>
          </div>
          {!hasRevenue ? (
            <EmptyState compact icon={TrendingUp} title={`Chưa có số liệu năm ${period.year}`} message="Hóa đơn và chi phí sẽ hiện ở đây." />
          ) : (
            <div
              className="chart-box"
              role="img"
              aria-label={`Biểu đồ thu, chi và lợi nhuận từng tháng năm ${period.year}`}
            >
              <Bar
                data={barChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  interaction: { mode: 'index', intersect: false },
                  scales: {
                    x: { stacked: true, grid: { display: false } },
                    y: {
                      stacked: true,
                      grid: { color: '#f1f5f9' },
                      ticks: { callback: (v) => shortMoney(v) },
                    },
                  },
                  plugins: {
                    legend: { position: 'top', labels: { boxWidth: 12 } },
                    tooltip: {
                      callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` },
                    },
                  },
                }}
              />
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <PieIcon size={20} color="#0ea5e9" /> Hiện Trạng Phòng Trọ
            </h2>
          </div>
          <div className="chart-box small" role="img" aria-label="Biểu đồ tròn trạng thái các phòng">
            <Doughnut
              data={doughnutData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 12 } },
                },
                cutout: '70%',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: '20px', textAlign: 'center' }}>
            {roomCounts.map((r) => (
              <div key={r.label}>
                <span style={{ fontSize: '18px', fontWeight: 800, color: r.color }}>{r.value}</span>
                <p style={{ fontSize: '12px', color: '#64748b' }}>{r.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lối tắt tác vụ nhanh */}
      <div className="card">
        <h2 className="card-title" style={{ marginBottom: '16px' }}>Thao Tác Nhanh Thường Dùng</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '16px' }}>
          <Link to="/landlord/utilities" className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '14px' }}>
            <Zap size={20} color="#f59e0b" />
            <div style={{ textAlign: 'left' }}>
              <strong>Ghi điện nước cả khu</strong>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Nhập số mới của các phòng</div>
            </div>
          </Link>

          <Link to="/landlord/invoices" className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '14px' }}>
            <Receipt size={20} color="#4f46e5" />
            <div style={{ textAlign: 'left' }}>
              <strong>Hóa đơn & thu tiền</strong>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Lập hàng loạt, duyệt bill</div>
            </div>
          </Link>

          <Link to="/landlord/expenses" className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '14px' }}>
            <Wallet size={20} color="#d97706" />
            <div style={{ textAlign: 'left' }}>
              <strong>Ghi chi phí vận hành</strong>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Sửa chữa, lương, thuế</div>
            </div>
          </Link>

          <Link to="/landlord/feedbacks" className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '14px' }}>
            <MessageSquareWarning size={20} color="#ef4444" />
            <div style={{ textAlign: 'left' }}>
              <strong>Hộp thư sự cố / báo hỏng</strong>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Xem và phản hồi khiếu nại</div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
