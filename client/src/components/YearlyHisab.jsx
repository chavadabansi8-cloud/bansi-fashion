import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Calendar, PlusCircle, Trash2, Download, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API } from '../config/api';
import { calculateDesignBonus } from '../utils/bonusCalculator';
import { savePdfBlob } from '../utils/pdfHelper';
import { playTapFeedback, playSuccessFeedback } from '../utils/feedback';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const getIstYear = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 4);
  } catch {
    return String(new Date().getFullYear());
  }
};

const getIstDate = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
};

const YearlyHisab = ({ entries = [], workers = [], advances = [] }) => {
  const { token } = useAuth();
  const [selectedYear, setSelectedYear] = useState(getIstYear());
  const [hisabItems, setHisabItems] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    type: 'income',
    title: '',
    amount: '',
    date: getIstDate(),
    note: ''
  });

  const yearOptions = useMemo(() => {
    const cur = Number(getIstYear()) || 2026;
    const years = new Set([String(cur), String(cur - 1), String(cur - 2), String(cur - 3), String(cur - 4), String(cur - 5)]);
    entries.forEach(e => {
      if (e.date && /^\d{4}/.test(e.date)) years.add(e.date.slice(0, 4));
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [entries]);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [hisabRes, stockRes] = await Promise.allSettled([
          axios.get(`${API}/hisab/all`, { headers: { Authorization: `Bearer ${token}` } }),
          axios.get(`${API}/stock/all`, { headers: { Authorization: `Bearer ${token}` } })
        ]);
        if (hisabRes.status === 'fulfilled') setHisabItems(hisabRes.value.data || []);
        if (stockRes.status === 'fulfilled') setStockItems(stockRes.value.data || []);
      } catch {}
    };
    fetchAll();
  }, [token]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !Number(form.amount)) {
      toast.error('Enter title and valid amount');
      return;
    }
    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/hisab/add`, {
        ...form,
        amount: Number(form.amount) || 0
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.item) {
        setHisabItems(prev => [res.data.item, ...prev]);
      }
      playSuccessFeedback();
      toast.success(form.type === 'income' ? '💰 Income added!' : '💸 Expense added!');
      setForm(prev => ({ ...prev, title: '', amount: '', note: '' }));
    } catch {
      toast.error('Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`${API}/hisab/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setHisabItems(prev => prev.filter(i => i._id !== id));
      toast.success('Removed');
    } catch {
      toast.error('Failed to delete');
    }
  };

  // Monthly breakdown for selected year (Jan - Dec)
  const monthlyBreakdown = useMemo(() => {
    return MONTH_NAMES.map((label, idx) => {
      const prefix = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;

      const mEntries = entries.filter(e => e.date && e.date.startsWith(prefix));
      const bonusTotal = mEntries.reduce((s, e) => s + calculateDesignBonus({
        designStitch: e.designStitch,
        machineStitch: e.machineStitch,
        frame: e.frame,
        workerCount: e.workerCount
      }) + (Number(e.extraPay) || 0), 0);
      const stitches = mEntries.reduce((s, e) => s + (Number(e.machineStitch) || 0), 0);

      const mHisab = hisabItems.filter(h => h.date && h.date.startsWith(prefix));
      const income = mHisab.filter(h => h.type === 'income').reduce((s, h) => s + (Number(h.amount) || 0), 0);
      const extraExpense = mHisab.filter(h => h.type === 'expense').reduce((s, h) => s + (Number(h.amount) || 0), 0);

      const stockCost = stockItems
        .filter(st => st.date && st.date.startsWith(prefix))
        .reduce((s, st) => s + (Number(st.totalRupees) || 0), 0);

      const upadTotal = advances
        .filter(a => a.date && a.date.startsWith(prefix))
        .reduce((s, a) => s + (Number(a.amount) || 0), 0);

      const totalExpense = bonusTotal + stockCost + extraExpense;
      const netEarning = income - totalExpense;

      return {
        label,
        prefix,
        entriesCount: mEntries.length,
        stitches,
        income,
        bonusTotal,
        stockCost,
        extraExpense,
        upadTotal,
        totalExpense,
        netEarning
      };
    });
  }, [selectedYear, entries, hisabItems, stockItems, advances]);

  const yearTotals = useMemo(() => {
    return monthlyBreakdown.reduce((acc, m) => ({
      entriesCount: acc.entriesCount + m.entriesCount,
      stitches: acc.stitches + m.stitches,
      income: acc.income + m.income,
      bonusTotal: acc.bonusTotal + m.bonusTotal,
      stockCost: acc.stockCost + m.stockCost,
      extraExpense: acc.extraExpense + m.extraExpense,
      upadTotal: acc.upadTotal + m.upadTotal,
      totalExpense: acc.totalExpense + m.totalExpense,
      netEarning: acc.netEarning + m.netEarning
    }), {
      entriesCount: 0, stitches: 0, income: 0, bonusTotal: 0, stockCost: 0, extraExpense: 0, upadTotal: 0, totalExpense: 0, netEarning: 0
    });
  }, [monthlyBreakdown]);

  const yearHisabList = useMemo(() => {
    return hisabItems.filter(h => h.date && h.date.startsWith(selectedYear));
  }, [hisabItems, selectedYear]);

  const handleDownloadYearlyPDF = async () => {
    const toastId = toast.loading(`Generating ${selectedYear} Yearly Hisab PDF...`);
    const el = document.getElementById('yearly-hisab-pdf-area');
    if (!el) {
      toast.dismiss(toastId);
      return;
    }
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      const opt = {
        margin: [0.25, 0.25, 0.25, 0.25],
        filename: `Bansi_Fashion_Yearly_Hisab_${selectedYear}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff', windowWidth: 820 },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
      };
      const pdfBlob = await html2pdf().set(opt).from(el).output('blob');
      await savePdfBlob(pdfBlob, opt.filename);
      toast.success(`${selectedYear} Yearly Hisab PDF saved!`, { id: toastId });
    } catch {
      toast.error('Failed to generate PDF', { id: toastId });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Year Selector & Download Bar */}
      <div className="admin-toolbar" style={{ marginBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <TrendingUp size={20} color="#4338ca" />
          <strong style={{ fontSize: '1rem' }}>1-Year Earning & Hisab ({selectedYear})</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <select
            className="form-control"
            value={selectedYear}
            onChange={(e) => {
              playTapFeedback();
              setSelectedYear(e.target.value);
            }}
            style={{ width: '110px', fontWeight: 800 }}
          >
            {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadYearlyPDF}>
            <Download size={14} /> Yearly PDF
          </button>
        </div>
      </div>

      {/* Add Income / Expense Form */}
      <div className="admin-toolbar" style={{ marginBottom: 0 }}>
        <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.65rem', color: '#0f172a' }}>
          ➕ Add Party Income / Other Expense (આવક / ખર્ચ ઉમેરો)
        </div>
        <form onSubmit={handleAdd}>
          <div className="form-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
            <select
              className="form-control"
              value={form.type}
              onChange={(e) => setForm(p => ({ ...p, type: e.target.value }))}
            >
              <option value="income">💰 Income (આવક)</option>
              <option value="expense">💸 Expense (ખર્ચ)</option>
            </select>
            <input
              type="text"
              className="form-control"
              value={form.title}
              onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
              placeholder="Party / Bill Name"
              required
            />
            <input
              type="number"
              className="form-control"
              value={form.amount}
              onChange={(e) => setForm(p => ({ ...p, amount: e.target.value }))}
              placeholder="Amount (₹)"
              min="1"
              required
            />
            <input
              type="date"
              className="form-control"
              value={form.date}
              onChange={(e) => setForm(p => ({ ...p, date: e.target.value }))}
              required
            />
          </div>
          <button type="submit" className="btn btn-accent btn-sm" style={{ marginTop: '0.75rem' }} disabled={submitting}>
            <PlusCircle size={15} /> {submitting ? 'Saving...' : 'Add to Hisab'}
          </button>
        </form>
      </div>

      {/* Printable 1-Year Summary & 12-Month Breakdown */}
      <div id="yearly-hisab-pdf-area" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div className="worker-quick-stats" style={{ marginBottom: 0 }}>
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">💰</span>
            <span className="worker-stat-mini-value" style={{ color: '#059669' }}>
              ₹{yearTotals.income.toLocaleString('en-IN')}
            </span>
            <span className="worker-stat-mini-label">{selectedYear} Income</span>
          </div>
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">💸</span>
            <span className="worker-stat-mini-value" style={{ color: '#dc2626' }}>
              ₹{Math.round(yearTotals.totalExpense).toLocaleString('en-IN')}
            </span>
            <span className="worker-stat-mini-label">Total Expense</span>
          </div>
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">📈</span>
            <span className="worker-stat-mini-value" style={{ color: yearTotals.netEarning >= 0 ? '#4338ca' : '#dc2626' }}>
              ₹{Math.round(yearTotals.netEarning).toLocaleString('en-IN')}
            </span>
            <span className="worker-stat-mini-label">Net Earning</span>
          </div>
        </div>

        <div className="report-table-card">
          <h3 className="report-title" style={{ fontSize: '1.05rem', textAlign: 'left', marginBottom: '0.75rem' }}>
            📅 {selectedYear} Month-by-Month Hisab (Jan – Dec)
          </h3>
          <div className="table-responsive">
            <table className="report-data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Shifts</th>
                  <th>Income (₹)</th>
                  <th>Bonus (₹)</th>
                  <th>Stock (₹)</th>
                  <th>Other Exp</th>
                  <th>Net (₹)</th>
                </tr>
              </thead>
              <tbody>
                {monthlyBreakdown.map(m => (
                  <tr key={m.prefix}>
                    <td><strong>{m.label} {selectedYear}</strong></td>
                    <td>{m.entriesCount}</td>
                    <td style={{ color: '#059669', fontWeight: 700 }}>₹{m.income.toLocaleString('en-IN')}</td>
                    <td>₹{Math.round(m.bonusTotal).toLocaleString('en-IN')}</td>
                    <td>₹{Math.round(m.stockCost).toLocaleString('en-IN')}</td>
                    <td>₹{Math.round(m.extraExpense).toLocaleString('en-IN')}</td>
                    <td style={{ fontWeight: 800, color: m.netEarning >= 0 ? '#4338ca' : '#dc2626' }}>
                      ₹{Math.round(m.netEarning).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="grand-total-row">
                  <td>TOTAL</td>
                  <td>{yearTotals.entriesCount}</td>
                  <td style={{ color: '#059669' }}>₹{yearTotals.income.toLocaleString('en-IN')}</td>
                  <td>₹{Math.round(yearTotals.bonusTotal).toLocaleString('en-IN')}</td>
                  <td>₹{Math.round(yearTotals.stockCost).toLocaleString('en-IN')}</td>
                  <td>₹{Math.round(yearTotals.extraExpense).toLocaleString('en-IN')}</td>
                  <td style={{ color: yearTotals.netEarning >= 0 ? '#4338ca' : '#dc2626' }}>
                    ₹{Math.round(yearTotals.netEarning).toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Recorded Income/Expense Entries */}
      {yearHisabList.length > 0 && (
        <div className="report-table-card">
          <h3 className="report-title" style={{ fontSize: '1rem', textAlign: 'left', marginBottom: '0.65rem' }}>
            🧾 {selectedYear} Income & Expense Entries ({yearHisabList.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {yearHisabList.map(item => (
              <div key={item._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.75rem', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>
                    {item.type === 'income' ? '💰' : '💸'} {item.title}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b' }}>📅 {item.date}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ color: item.type === 'income' ? '#059669' : '#dc2626' }}>
                    {item.type === 'income' ? '+' : '-'}₹{(Number(item.amount) || 0).toLocaleString('en-IN')}
                  </strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDelete(item._id)} style={{ color: '#dc2626', padding: '4px 6px' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default YearlyHisab;
