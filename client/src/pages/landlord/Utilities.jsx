import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Zap, Droplets, History, Lock, AlertTriangle, Save, Settings as SettingsIcon, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PeriodPicker from '../../components/money/PeriodPicker';
import { currentPeriod } from '../../components/money/period';
import { formatMoney, formatNumber, formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Ghi điện nước cả khu trong một bảng, theo tháng.
//  - Số cũ lấy sẵn từ kỳ trước và khóa. Tích "Thay đồng hồ" (hoặc phòng chưa có kỳ nào) thì mở ô số cũ.
//  - Phòng đã có hóa đơn thì khóa kèm lý do. Tiêu thụ gấp đôi kỳ trước thì cảnh báo trước khi lưu.
//  - Đơn giá lấy từ trang Cài đặt, chỉ để ước tính tiền; hóa đơn chụp lại đơn giá lúc lập.

const HISTORY_PAGE = 30;
const SPIKE_RATIO = 2;

const str = (v) => (v === null || v === undefined ? '' : String(v));
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const cmpPeriod = (a, b) => a.year - b.year || a.month - b.month;
const round3 = (v) => Math.round(v * 1000) / 1000;

// Bản nháp ban đầu của một phòng: số đã ghi (nếu có) hoặc số cũ lấy từ kỳ trước
function initDraft(row) {
  if (row.reading) {
    return {
      eOld: str(row.reading.electricityOld),
      eNew: str(row.reading.electricityNew),
      wOld: str(row.reading.waterOld),
      wNew: str(row.reading.waterNew),
      replaced: Boolean(row.reading.meterReplaced),
    };
  }
  const prev = row.previous;
  return { eOld: prev ? str(prev.electricityNew) : '', eNew: '', wOld: prev ? str(prev.waterNew) : '', wNew: '', replaced: false };
}

// Đánh giá một phòng: có khóa không, có cần lưu không, nhập sai chỗ nào, có tiêu thụ bất thường không
function evaluate(row, draft, { period, latest, future }) {
  const out = { locked: '', dirty: false, errors: [], warnings: [], usage: { e: null, w: null } };
  if (!draft) return out;

  if (future) out.locked = `Chưa tới tháng ${period.month}/${period.year}, chưa ghi điện nước được.`;
  else if (row.hasInvoice) out.locked = `Tháng ${period.month}/${period.year} đã có hóa đơn nên khóa sửa số.`;
  else if (latest && cmpPeriod(latest, period) > 0) {
    out.locked = row.reading
      ? `Chỉ sửa được kỳ ghi gần nhất của phòng (tháng ${latest.month}/${latest.year}).`
      : `Phòng đã ghi tới tháng ${latest.month}/${latest.year}, không ghi chen kỳ cũ.`;
  }

  const eOld = num(draft.eOld);
  const eNew = num(draft.eNew);
  const wOld = num(draft.wOld);
  const wNew = num(draft.wNew);

  const touched = draft.eNew !== '' || draft.wNew !== '';
  const changed = row.reading
    ? draft.eNew !== str(row.reading.electricityNew) ||
      draft.wNew !== str(row.reading.waterNew) ||
      draft.replaced !== Boolean(row.reading.meterReplaced) ||
      (draft.replaced || !row.previous ? draft.eOld !== str(row.reading.electricityOld) || draft.wOld !== str(row.reading.waterOld) : false)
    : touched;
  out.dirty = !out.locked && changed;

  if (out.dirty) {
    if (draft.eNew === '' || Number.isNaN(eNew)) out.errors.push('Chưa nhập số điện mới.');
    if (draft.wNew === '' || Number.isNaN(wNew)) out.errors.push('Chưa nhập số nước mới.');
    if ((draft.replaced || !row.previous) && (Number.isNaN(eOld) || Number.isNaN(wOld))) {
      out.errors.push('Cần nhập số cũ của đồng hồ.');
    }
    if (!Number.isNaN(eNew) && !Number.isNaN(eOld) && eNew < eOld) out.errors.push(`Số điện mới (${eNew}) nhỏ hơn số cũ (${eOld}).`);
    if (!Number.isNaN(wNew) && !Number.isNaN(wOld) && wNew < wOld) out.errors.push(`Số nước mới (${wNew}) nhỏ hơn số cũ (${wOld}).`);
  }

  if (!Number.isNaN(eNew) && !Number.isNaN(eOld) && eNew >= eOld) out.usage.e = round3(eNew - eOld);
  if (!Number.isNaN(wNew) && !Number.isNaN(wOld) && wNew >= wOld) out.usage.w = round3(wNew - wOld);

  // Tiêu thụ gấp đôi kỳ trước (không so sánh khi thay đồng hồ vì hai kỳ không cùng đồng hồ)
  const prev = row.previous;
  if (prev && !draft.replaced && !out.locked) {
    const prevE = round3(prev.electricityNew - prev.electricityOld);
    const prevW = round3(prev.waterNew - prev.waterOld);
    if (out.usage.e !== null && prevE > 0 && out.usage.e > prevE * SPIKE_RATIO) {
      out.warnings.push(`Điện tăng bất thường: ${formatNumber(out.usage.e)} kWh, kỳ trước ${formatNumber(prevE)} kWh.`);
    }
    if (out.usage.w !== null && prevW > 0 && out.usage.w > prevW * SPIKE_RATIO) {
      out.warnings.push(`Nước tăng bất thường: ${formatNumber(out.usage.w)} m³, kỳ trước ${formatNumber(prevW)} m³.`);
    }
  }
  return out;
}

function MeterBlock({ kind, row, draft, ev, rates, disabled, onChange }) {
  const isElec = kind === 'e';
  const Icon = isElec ? Zap : Droplets;
  const unit = isElec ? 'kWh' : 'm³';
  const name = isElec ? 'điện' : 'nước';
  const oldKey = isElec ? 'eOld' : 'wOld';
  const newKey = isElec ? 'eNew' : 'wNew';
  const oldEditable = !disabled && (draft.replaced || !row.previous);
  const usage = ev.usage[kind];
  const rate = isElec ? rates.electricityRate : rates.waterRate;

  return (
    <div className={`meter-block ${isElec ? 'elec' : 'water'}`}>
      <div className="meter-title">
        <Icon size={15} /> {isElec ? 'Điện' : 'Nước'} ({unit})
      </div>
      <div className="meter-inputs">
        <div>
          <label className="meter-label" htmlFor={`r${row.roomId}-${oldKey}`}>Số cũ</label>
          <input
            id={`r${row.roomId}-${oldKey}`}
            type="number"
            step="any"
            min="0"
            inputMode="decimal"
            className="form-input"
            value={draft[oldKey]}
            readOnly={!oldEditable}
            disabled={disabled}
            aria-label={`Số ${name} cũ phòng ${row.roomCode}`}
            title={!oldEditable && !disabled ? 'Lấy từ số mới của kỳ trước. Tích "Thay đồng hồ" nếu đã đổi đồng hồ.' : undefined}
            onChange={(e) => onChange({ [oldKey]: e.target.value })}
          />
        </div>
        <div>
          <label className="meter-label" htmlFor={`r${row.roomId}-${newKey}`}>Số mới</label>
          <input
            id={`r${row.roomId}-${newKey}`}
            type="number"
            step="any"
            min="0"
            inputMode="decimal"
            className="form-input"
            value={draft[newKey]}
            disabled={disabled}
            aria-label={`Số ${name} mới phòng ${row.roomCode}`}
            onChange={(e) => onChange({ [newKey]: e.target.value })}
          />
        </div>
      </div>
      <div className="meter-usage">
        {usage === null ? (
          <span className="field-hint">Dùng: chưa có</span>
        ) : (
          <>
            Dùng <strong>{formatNumber(usage)} {unit}</strong>
            {rate !== undefined && <span className="field-hint"> ≈ {formatMoney(Math.round(usage * rate))}</span>}
          </>
        )}
      </div>
    </div>
  );
}

export default function Utilities() {
  const toast = useToast();
  const confirm = useConfirm();
  const [period, setPeriod] = useState(currentPeriod);
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveErrors, setSaveErrors] = useState([]);
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE);
  const keepRef = useRef({});

  const { data, loading, error, reload } = useLoad(async () => {
    const { month, year } = period;
    const [statusRes, historyRes, settingsRes] = await Promise.all([
      api.get('/utilities/status', { params: { month, year } }),
      api.get('/utilities'),
      api.get('/settings'),
    ]);
    return { rows: statusRes.data, history: historyRes.data, settings: settingsRes.data, month, year };
  }, [period.month, period.year]);

  // Tải xong thì dựng lại bản nháp từ máy chủ; phòng vừa lưu lỗi thì giữ số đang nhập
  useEffect(() => {
    if (!data) return;
    const next = {};
    for (const row of data.rows) next[row.roomId] = keepRef.current[row.roomId] || initDraft(row);
    keepRef.current = {};
    setDrafts(next);
  }, [data]);

  const future = useMemo(() => cmpPeriod(period, currentPeriod()) > 0, [period]);

  // Kỳ ghi gần nhất của từng phòng (từ lịch sử), để biết phòng nào chỉ còn sửa được kỳ mới nhất
  const latestByRoom = useMemo(() => {
    const map = {};
    for (const r of data?.history || []) {
      if (!map[r.roomId] || cmpPeriod(r, map[r.roomId]) > 0) map[r.roomId] = { month: r.month, year: r.year };
    }
    return map;
  }, [data]);

  const evals = useMemo(() => {
    const map = {};
    for (const row of data?.rows || []) {
      map[row.roomId] = evaluate(row, drafts[row.roomId], { period, latest: latestByRoom[row.roomId], future });
    }
    return map;
  }, [data, drafts, period, latestByRoom, future]);

  if (loading) return <Loading label="Đang tải dữ liệu điện nước..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { rows, history, settings } = data;
  const rates = { electricityRate: settings.electricityRate, waterRate: settings.waterRate };
  const periodText = `${period.month}/${period.year}`;
  // Vừa đổi tháng mà số liệu tháng đó chưa về: bảng không được hiện số của tháng cũ
  const stale = cmpPeriod(data, period) !== 0;

  const changeDraft = (roomId, patch) => setDrafts((d) => ({ ...d, [roomId]: { ...d[roomId], ...patch } }));

  const toggleReplaced = (row, checked) => {
    const prev = row.previous;
    changeDraft(row.roomId, {
      replaced: checked,
      // Đồng hồ mới thường bắt đầu từ 0; bỏ tích thì trả về số cũ lấy từ kỳ trước
      eOld: checked ? '0' : prev ? str(prev.electricityNew) : '',
      wOld: checked ? '0' : prev ? str(prev.waterNew) : '',
    });
  };

  const dirtyRows = rows.filter((r) => evals[r.roomId]?.dirty);
  const invalidRows = dirtyRows.filter((r) => evals[r.roomId].errors.length > 0);
  const warnRows = dirtyRows.filter((r) => evals[r.roomId].errors.length === 0 && evals[r.roomId].warnings.length > 0);
  const recorded = rows.filter((r) => r.hasReading).length;

  const saveAll = async () => {
    if (saving || stale || dirtyRows.length === 0) return;
    if (invalidRows.length > 0) {
      toast.warning(`Còn ${invalidRows.length} phòng nhập chưa đúng. Hãy sửa các ô báo đỏ rồi lưu lại.`);
      return;
    }
    if (warnRows.length > 0) {
      const ok = await confirm({
        title: 'Tiêu thụ tăng bất thường',
        message: `Phòng ${warnRows.map((r) => r.roomCode).join(', ')} dùng nhiều gấp đôi kỳ trước. Bạn đã kiểm tra lại số trên đồng hồ chưa? Vẫn lưu?`,
        confirmText: 'Vẫn lưu',
      });
      if (!ok) return;
    }

    setSaving(true);
    setSaveErrors([]);
    const failed = [];
    let saved = 0;
    for (const row of dirtyRows) {
      const d = drafts[row.roomId];
      const body = {
        roomId: row.roomId,
        month: period.month,
        year: period.year,
        electricityNew: Number(d.eNew),
        waterNew: Number(d.wNew),
        meterReplaced: d.replaced,
      };
      // Máy chủ chỉ nhận số cũ ở kỳ đầu hoặc khi thay đồng hồ
      if (d.replaced || !row.previous) {
        body.electricityOld = Number(d.eOld);
        body.waterOld = Number(d.wOld);
      }
      try {
        await api.post('/utilities/record', body);
        saved += 1;
      } catch (err) {
        failed.push({ roomCode: row.roomCode, message: getErrorMessage(err, 'Không lưu được chỉ số.') });
        keepRef.current[row.roomId] = d;
      }
    }
    setSaveErrors(failed);
    if (saved > 0) toast.success(`Đã lưu điện nước ${saved} phòng.`);
    if (failed.length > 0) toast.error(`${failed.length} phòng chưa lưu được. Xem chi tiết phía trên bảng.`);
    await reload();
    setSaving(false);
  };

  const shownHistory = history.slice(0, historyLimit);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h2 className="page-title">Ghi Điện Nước Cả Khu</h2>
          <p className="page-sub">Nhập số mới trên đồng hồ của từng phòng, số cũ đã có sẵn.</p>
        </div>
        <div className="page-actions">
          <button type="button" onClick={saveAll} disabled={saving || stale || dirtyRows.length === 0} className="btn btn-primary">
            <Save size={18} /> {saving ? 'Đang lưu...' : dirtyRows.length > 0 ? `Lưu ${dirtyRows.length} phòng` : 'Chưa có số mới để lưu'}
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <PeriodPicker month={period.month} year={period.year} onChange={setPeriod} idPrefix="util" disabled={saving} />
        <div className="rate-box">
          <div>
            <span className="detail-label">Đơn giá hiện tại</span>
            <div>
              Điện <strong>{formatMoney(settings.electricityRate)}</strong>/kWh · Nước <strong>{formatMoney(settings.waterRate)}</strong>/m³
            </div>
          </div>
          <Link to="/landlord/settings" className="inline-link rate-link">
            <SettingsIcon size={14} /> Đổi đơn giá
          </Link>
        </div>
      </div>

      {future && (
        <div className="notice-box warn" role="status">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>Tháng {periodText} chưa tới nên chưa ghi được. Hãy chọn tháng hiện tại hoặc tháng trước.</span>
        </div>
      )}

      {saveErrors.length > 0 && (
        <div className="notice-box danger" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <div>
            <strong>Các phòng chưa lưu được:</strong>
            <ul className="error-list">
              {saveErrors.map((e) => (
                <li key={e.roomCode}>
                  {e.roomCode}: {e.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {stale ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <Loading label={`Đang tải số liệu tháng ${periodText}...`} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Zap}
            title="Chưa có phòng nào đang có người thuê"
            message="Điện nước chỉ ghi cho phòng có hợp đồng. Hãy lập hợp đồng trước."
            action={
              <Link to="/landlord/contracts" className="btn btn-primary btn-sm">
                Đến trang Hợp đồng
              </Link>
            }
          />
        </div>
      ) : (
        <div className="card meter-card">
          <div className="card-header">
            <h3 className="card-title">
              <Zap size={20} color="#f59e0b" /> Tháng {periodText}
            </h3>
            <span className="field-hint" style={{ marginTop: 0 }}>
              Đã ghi {recorded}/{rows.length} phòng
            </span>
          </div>

          <div className="read-list">
            {rows.map((row) => {
              const draft = drafts[row.roomId];
              const ev = evals[row.roomId];
              if (!draft || !ev) return null;
              const disabled = Boolean(ev.locked) || saving;
              return (
                <div key={row.roomId} className={`read-row ${ev.locked ? 'locked' : ''}`}>
                  <div className="read-room">
                    <strong className="room-code">{row.roomCode}</strong>
                    <span className="cell-sub">{row.tenantName}</span>
                    {row.hasReading && !ev.dirty && (
                      <span className="read-state ok">
                        <CheckCircle2 size={13} /> Đã ghi
                      </span>
                    )}
                    {!row.hasReading && !ev.dirty && !ev.locked && <span className="read-state">Chưa ghi</span>}
                    {ev.dirty && <span className="read-state dirty">Chưa lưu</span>}
                  </div>

                  <MeterBlock kind="e" row={row} draft={draft} ev={ev} rates={rates} disabled={disabled} onChange={(p) => changeDraft(row.roomId, p)} />
                  <MeterBlock kind="w" row={row} draft={draft} ev={ev} rates={rates} disabled={disabled} onChange={(p) => changeDraft(row.roomId, p)} />

                  <div className="read-extra">
                    <label className="meter-check">
                      <input
                        type="checkbox"
                        checked={draft.replaced}
                        disabled={disabled}
                        onChange={(e) => toggleReplaced(row, e.target.checked)}
                      />
                      <span>Thay đồng hồ</span>
                    </label>
                    {!row.previous && !ev.locked && <span className="field-hint">Kỳ đầu tiên: nhập cả số cũ.</span>}
                  </div>

                  {(ev.locked || ev.errors.length > 0 || ev.warnings.length > 0 || !row.contractCoversMonth) && (
                    <div className="read-notes">
                      {ev.locked && (
                        <div className="note locked-note" role="status">
                          <Lock size={14} />
                          <span>
                            {ev.locked}
                            {row.hasInvoice && (
                              <>
                                {' '}
                                <Link to="/landlord/invoices" className="inline-link">Mở hóa đơn</Link> (hủy hóa đơn nếu cần sửa số).
                              </>
                            )}
                          </span>
                        </div>
                      )}
                      {!row.contractCoversMonth && !ev.locked && (
                        <div className="note warn-note">
                          <AlertTriangle size={14} />
                          <span>Hợp đồng của phòng này không có hiệu lực trong tháng {periodText}, nên sẽ không lập được hóa đơn.</span>
                        </div>
                      )}
                      {ev.errors.map((m) => (
                        <div key={m} className="note error-note" role="alert">
                          <AlertTriangle size={14} />
                          <span>{m}</span>
                        </div>
                      ))}
                      {ev.warnings.map((m) => (
                        <div key={m} className="note warn-note" role="status">
                          <AlertTriangle size={14} />
                          <span>{m}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lịch sử ghi số */}
      <div className="card" style={{ padding: 0 }}>
        <div className="history-head">
          <History size={18} color="#4f46e5" />
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Lịch Sử Chỉ Số Đã Ghi</h3>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Kỳ</th>
                <th>Điện</th>
                <th>Nước</th>
                <th className="col-hide-sm">Ngày ghi</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan="5">
                    <EmptyState compact icon={History} title="Chưa có lịch sử ghi số" />
                  </td>
                </tr>
              ) : (
                shownHistory.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.room?.roomCode}</strong></td>
                    <td className="nowrap">{r.month}/{r.year}</td>
                    <td>
                      <strong className="usage-e">{formatNumber(round3(r.electricityNew - r.electricityOld))} kWh</strong>
                      <div className="cell-sub nowrap">{formatNumber(r.electricityOld)} → {formatNumber(r.electricityNew)}</div>
                    </td>
                    <td>
                      <strong className="usage-w">{formatNumber(round3(r.waterNew - r.waterOld))} m³</strong>
                      <div className="cell-sub nowrap">{formatNumber(r.waterOld)} → {formatNumber(r.waterNew)}</div>
                    </td>
                    <td className="col-hide-sm cell-sub nowrap">
                      {formatDate(r.recordedAt)}
                      {r.meterReplaced && <div>Thay đồng hồ</div>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {history.length > historyLimit && (
          <div style={{ padding: '12px', textAlign: 'center' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistoryLimit((n) => n + HISTORY_PAGE)}>
              Hiện thêm ({history.length - historyLimit} dòng nữa)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
