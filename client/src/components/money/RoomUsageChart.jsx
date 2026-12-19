import React from 'react';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip } from 'chart.js';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Loading from '../Loading';
import ErrorState from '../ErrorState';
import { formatNumber } from '../../utils/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

// Số kỳ gần nhất hiện trên biểu đồ
const MAX_PERIODS = 12;

// Điện (kWh) và nước (m³) khác đơn vị nên vẽ hai biểu đồ riêng, không chung một trục.
function UsageBar({ title, unit, color, labels, values }) {
  const latest = values[values.length - 1];
  return (
    <div className="usage-chart">
      <div className="usage-chart-head">
        <strong>{title}</strong>
        <span>Kỳ gần nhất: {formatNumber(latest)} {unit}</span>
      </div>
      <div
        className="usage-chart-box"
        role="img"
        aria-label={`${title}: ${labels.map((label, i) => `${label} ${formatNumber(values[i])} ${unit}`).join(', ')}`}
      >
        <Bar
          data={{ labels, datasets: [{ label: title, data: values, backgroundColor: color, borderRadius: 4, maxBarThickness: 28 }] }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 11 } } },
              y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { maxTicksLimit: 4, font: { size: 11 } } },
            },
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (ctx) => `${formatNumber(ctx.parsed.y)} ${unit}` } },
            },
          }}
        />
      </div>
    </div>
  );
}

// Lượng điện nước đã dùng của một phòng qua các kỳ, cũ bên trái, mới bên phải.
// Tính theo phòng nên gồm cả số của khách thuê trước.
export default function RoomUsageChart({ roomId }) {
  const { data, loading, error, reload } = useLoad(
    async () => (await api.get('/utilities', { params: { roomId } })).data,
    [roomId]
  );

  if (loading) return <Loading inline label="Đang tải điện nước..." />;
  if (error) return <ErrorState compact message={error} onRetry={reload} />;
  if (data.length === 0) return <p className="field-hint">Phòng này chưa ghi số điện nước lần nào.</p>;

  // Máy chủ trả kỳ mới trước
  const readings = data.slice(0, MAX_PERIODS).reverse();
  const labels = readings.map((r) => `${r.month}/${String(r.year).slice(-2)}`);

  return (
    <div className="usage-charts">
      <UsageBar title="Điện" unit="kWh" color="#f59e0b" labels={labels} values={readings.map((r) => r.electricityNew - r.electricityOld)} />
      <UsageBar title="Nước" unit="m³" color="#0ea5e9" labels={labels} values={readings.map((r) => r.waterNew - r.waterOld)} />
    </div>
  );
}
