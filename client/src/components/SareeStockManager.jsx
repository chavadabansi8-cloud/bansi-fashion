import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { PlusCircle, Trash2, Search, Minus, Plus, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API } from '../config/api';
import { playTapFeedback, playSuccessFeedback } from '../utils/feedback';

const getIstDateValue = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
};

const SAREE_TYPES = ['Silk', 'Georgette', 'Organza', 'Cotton', 'Bridal', 'Work Saree', 'Other'];

const SareeStockManager = () => {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    designNumber: '',
    sareeType: 'Work Saree',
    pieces: '',
    ratePerPiece: '',
    totalRupees: '',
    receivedRupees: '',
    partyName: '',
    date: getIstDateValue(),
    note: ''
  });

  const fetchStock = async () => {
    try {
      const res = await axios.get(`${API}/saree-stock/all`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(res.data || []);
    } catch {
      toast.error('Failed to load saree stock');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
  }, []);

  const handlePcsOrRateChange = (field, val) => {
    setForm(prev => {
      const next = { ...prev, [field]: val };
      const p = Number(field === 'pieces' ? val : next.pieces) || 0;
      const r = Number(field === 'ratePerPiece' ? val : next.ratePerPiece) || 0;
      if (p > 0 && r > 0) {
        next.totalRupees = String(Math.round(p * r));
      }
      return next;
    });
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.designNumber.trim()) {
      toast.error('Enter Saree Design # or Name');
      return;
    }

    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/saree-stock/add`, {
        ...form,
        pieces: Number(form.pieces) || 0,
        ratePerPiece: Number(form.ratePerPiece) || 0,
        totalRupees: Number(form.totalRupees) || 0,
        receivedRupees: Number(form.receivedRupees) || 0
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.item) {
        setItems(prev => [res.data.item, ...prev]);
      }
      playSuccessFeedback();
      toast.success('👗 Saree Stock added!');
      setForm({
        designNumber: '',
        sareeType: 'Work Saree',
        pieces: '',
        ratePerPiece: '',
        totalRupees: '',
        receivedRupees: '',
        partyName: '',
        date: getIstDateValue(),
        note: ''
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add saree stock');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustPieces = async (item, delta) => {
    const nextPieces = Math.max(0, (Number(item.pieces) || 0) + delta);
    playTapFeedback();
    try {
      const res = await axios.put(`${API}/saree-stock/${item._id}`, { pieces: nextPieces }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(prev => prev.map(i => (i._id === item._id ? res.data.item : i)));
    } catch {
      toast.error('Failed to update pieces');
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`${API}/saree-stock/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(prev => prev.filter(i => i._id !== id));
      toast.success('Removed');
    } catch {
      toast.error('Failed to delete');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      (i.designNumber || '').toLowerCase().includes(q) ||
      (i.sareeType || '').toLowerCase().includes(q) ||
      (i.partyName || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  const summary = useMemo(() => {
    const totalPcs = items.reduce((s, i) => s + (Number(i.pieces) || 0), 0);
    const totalRs = items.reduce((s, i) => s + (Number(i.totalRupees) || 0), 0);
    const receivedRs = items.reduce((s, i) => s + (Number(i.receivedRupees) || 0), 0);
    const bakiRs = Math.max(0, totalRs - receivedRs);
    return { totalPcs, totalRs, receivedRs, bakiRs };
  }, [items]);

  const handleShareWhatsApp = () => {
    const text = `👗 *Bansi Fashion — Saree Stock & Hisab*\n` +
      `📦 *Total Sarees:* ${summary.totalPcs.toLocaleString('en-IN')} Pcs (${items.length} Designs)\n` +
      `💰 *Total Amount:* ₹${summary.totalRs.toLocaleString('en-IN')}\n` +
      `✅ *Received:* ₹${summary.receivedRs.toLocaleString('en-IN')}\n` +
      `⏳ *Baki (Pending):* ₹${summary.bakiRs.toLocaleString('en-IN')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Summary Strip */}
      <div className="worker-quick-stats" style={{ marginBottom: 0 }}>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">👗</span>
          <span className="worker-stat-mini-value">{summary.totalPcs.toLocaleString('en-IN')}</span>
          <span className="worker-stat-mini-label">Saree Pcs</span>
        </div>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">💰</span>
          <span className="worker-stat-mini-value" style={{ color: '#4338ca' }}>
            ₹{summary.totalRs.toLocaleString('en-IN')}
          </span>
          <span className="worker-stat-mini-label">Total ₹</span>
        </div>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">⏳</span>
          <span className="worker-stat-mini-value" style={{ color: summary.bakiRs > 0 ? '#dc2626' : '#059669' }}>
            ₹{summary.bakiRs.toLocaleString('en-IN')}
          </span>
          <span className="worker-stat-mini-label">Baki ₹</span>
        </div>
      </div>

      {/* Add Saree Stock Form */}
      <div className="admin-toolbar" style={{ marginBottom: 0 }}>
        <div className="toolbar-header" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <div className="toolbar-left">
            <span>👗 Add Saree Stock & Rupees</span>
          </div>
          <button type="button" className="btn btn-success btn-sm" onClick={handleShareWhatsApp}>
            <MessageCircle size={14} /> Share
          </button>
        </div>

        <form onSubmit={handleAdd}>
          <div className="form-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Saree Design # *</label>
              <input
                type="text"
                className="form-control"
                value={form.designNumber}
                onChange={(e) => setForm(p => ({ ...p, designNumber: e.target.value }))}
                placeholder="e.g. D-504 / Patola"
                required
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Saree Type</label>
              <select
                className="form-control"
                value={form.sareeType}
                onChange={(e) => setForm(p => ({ ...p, sareeType: e.target.value }))}
              >
                {SAREE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Pcs / Stock</label>
              <input
                type="number"
                className="form-control"
                value={form.pieces}
                onChange={(e) => handlePcsOrRateChange('pieces', e.target.value)}
                placeholder="e.g. 50"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Rate per Saree (₹)</label>
              <input
                type="number"
                className="form-control"
                value={form.ratePerPiece}
                onChange={(e) => handlePcsOrRateChange('ratePerPiece', e.target.value)}
                placeholder="e.g. 450"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Total ₹</label>
              <input
                type="number"
                className="form-control"
                value={form.totalRupees}
                onChange={(e) => setForm(p => ({ ...p, totalRupees: e.target.value }))}
                placeholder="Auto or manual ₹"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Paid / Received ₹</label>
              <input
                type="number"
                className="form-control"
                value={form.receivedRupees}
                onChange={(e) => setForm(p => ({ ...p, receivedRupees: e.target.value }))}
                placeholder="e.g. 10000"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Party Name</label>
              <input
                type="text"
                className="form-control"
                value={form.partyName}
                onChange={(e) => setForm(p => ({ ...p, partyName: e.target.value }))}
                placeholder="e.g. Laxmi Saree"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Date</label>
              <input
                type="date"
                className="form-control"
                value={form.date}
                onChange={(e) => setForm(p => ({ ...p, date: e.target.value }))}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-accent btn-sm" style={{ marginTop: '0.85rem' }} disabled={submitting}>
            <PlusCircle size={15} /> {submitting ? 'Saving...' : 'Add Saree Stock'}
          </button>
        </form>
      </div>

      {/* Search */}
      <div className="search-wrapper" style={{ marginBottom: 0 }}>
        <Search size={18} className="search-icon-pos" />
        <input
          type="text"
          className="form-control search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search saree design #, type, or party..."
        />
      </div>

      {/* Saree Stock Cards */}
      {loading ? (
        <div className="loading"><div className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">👗</div>
          <div className="empty-state-text">No saree stock added yet</div>
          <div className="empty-state-sub">Add your first saree design & rupees entry above.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '0.85rem' }}>
          {filtered.map(item => {
            const baki = Math.max(0, (Number(item.totalRupees) || 0) - (Number(item.receivedRupees) || 0));
            return (
              <div key={item._id} className="entry-card" style={{ padding: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#0f172a' }}>
                      👗 #{item.designNumber}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>
                      {item.sareeType} {item.partyName ? `• ${item.partyName}` : ''} • {item.date}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleDelete(item._id)}
                    style={{ color: 'var(--danger)', borderColor: '#fecaca', padding: '4px 7px' }}
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.7rem', background: '#f8fafc', padding: '0.55rem 0.65rem', borderRadius: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleAdjustPieces(item, -1)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Minus size={13} />
                    </button>
                    <span style={{ fontWeight: 800, fontSize: '0.9rem', minWidth: '58px', textAlign: 'center' }}>
                      {item.pieces} Pcs
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleAdjustPieces(item, 1)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 800, color: '#4338ca' }}>
                      Total: ₹{(Number(item.totalRupees) || 0).toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontWeight: 700, color: baki > 0 ? '#dc2626' : '#059669' }}>
                      {baki > 0 ? `Baki: ₹${baki.toLocaleString('en-IN')}` : '✅ Full Paid'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SareeStockManager;
