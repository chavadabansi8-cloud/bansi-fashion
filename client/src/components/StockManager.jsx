import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Package, PlusCircle, Trash2, Search, Minus, Plus, MessageCircle } from 'lucide-react';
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

const CATEGORIES = ['Thread / Dori', 'Jari', 'Fabric / Kapad', 'Sequence / Moti', 'Machine Parts', 'Other'];
const UNITS = ['Pcs', 'Cone', 'Kg', 'Meter', 'Box'];

const StockManager = () => {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    itemName: '',
    category: 'Thread / Dori',
    quantity: '',
    unit: 'Cone',
    ratePerUnit: '',
    totalRupees: '',
    paidRupees: '',
    supplier: '',
    date: getIstDateValue(),
    note: ''
  });

  const fetchStock = async () => {
    try {
      const res = await axios.get(`${API}/stock/all`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(res.data || []);
    } catch {
      toast.error('Failed to load stock');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
  }, []);

  const handleQtyOrRateChange = (field, val) => {
    setForm(prev => {
      const next = { ...prev, [field]: val };
      const q = Number(field === 'quantity' ? val : next.quantity) || 0;
      const r = Number(field === 'ratePerUnit' ? val : next.ratePerUnit) || 0;
      if (q > 0 && r > 0) {
        next.totalRupees = String(Math.round(q * r));
      }
      return next;
    });
  };

  const handleAddStock = async (e) => {
    e.preventDefault();
    if (!form.itemName.trim()) {
      toast.error('Please enter item name');
      return;
    }

    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/stock/add`, {
        ...form,
        quantity: Number(form.quantity) || 0,
        ratePerUnit: Number(form.ratePerUnit) || 0,
        totalRupees: Number(form.totalRupees) || 0,
        paidRupees: Number(form.paidRupees) || 0
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.item) {
        setItems(prev => [res.data.item, ...prev]);
      }
      playSuccessFeedback();
      toast.success('📦 Stock added successfully!');
      setForm({
        itemName: '',
        category: 'Thread / Dori',
        quantity: '',
        unit: 'Cone',
        ratePerUnit: '',
        totalRupees: '',
        paidRupees: '',
        supplier: '',
        date: getIstDateValue(),
        note: ''
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add stock');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustQty = async (item, delta) => {
    const nextQty = Math.max(0, (Number(item.quantity) || 0) + delta);
    playTapFeedback();
    try {
      const res = await axios.put(`${API}/stock/${item._id}`, { quantity: nextQty }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(prev => prev.map(i => (i._id === item._id ? res.data.item : i)));
    } catch {
      toast.error('Failed to update quantity');
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`${API}/stock/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItems(prev => prev.filter(i => i._id !== id));
      toast.success('Stock item deleted');
    } catch {
      toast.error('Failed to delete item');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      (i.itemName || '').toLowerCase().includes(q) ||
      (i.category || '').toLowerCase().includes(q) ||
      (i.supplier || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  const summary = useMemo(() => {
    const totalCost = items.reduce((s, i) => s + (Number(i.totalRupees) || 0), 0);
    const totalPaid = items.reduce((s, i) => s + (Number(i.paidRupees) || 0), 0);
    const totalPending = Math.max(0, totalCost - totalPaid);
    const totalQty = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    return { totalCost, totalPaid, totalPending, totalQty };
  }, [items]);

  const handleShareSummary = () => {
    const text = `📦 *Bansi Fashion — Stock & Hisab*\n` +
      `📋 *Total Items:* ${items.length} (${summary.totalQty} units)\n` +
      `💰 *Total Stock Value:* ₹${summary.totalCost.toLocaleString('en-IN')}\n` +
      `✅ *Total Paid:* ₹${summary.totalPaid.toLocaleString('en-IN')}\n` +
      `⏳ *Pending (Baki):* ₹${summary.totalPending.toLocaleString('en-IN')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Summary Strip */}
      <div className="worker-quick-stats" style={{ marginBottom: 0 }}>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">📦</span>
          <span className="worker-stat-mini-value">{items.length}</span>
          <span className="worker-stat-mini-label">Stock Items</span>
        </div>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">💰</span>
          <span className="worker-stat-mini-value" style={{ color: '#4338ca' }}>
            ₹{summary.totalCost.toLocaleString('en-IN')}
          </span>
          <span className="worker-stat-mini-label">Total Stock ₹</span>
        </div>
        <div className="worker-stat-mini">
          <span className="worker-stat-mini-icon">⏳</span>
          <span className="worker-stat-mini-value" style={{ color: summary.totalPending > 0 ? '#dc2626' : '#059669' }}>
            ₹{summary.totalPending.toLocaleString('en-IN')}
          </span>
          <span className="worker-stat-mini-label">Baki (Pending)</span>
        </div>
      </div>

      {/* Add Stock Form */}
      <div className="admin-toolbar" style={{ marginBottom: 0 }}>
        <div className="toolbar-header" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <div className="toolbar-left">
            <Package size={18} color="var(--primary)" />
            <span>Add Stock & Rupees (ખરીદી / સ્ટોક)</span>
          </div>
          <button type="button" className="btn btn-success btn-sm" onClick={handleShareSummary}>
            <MessageCircle size={14} /> Share
          </button>
        </div>

        <form onSubmit={handleAddStock}>
          <div className="form-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Item Name *</label>
              <input
                type="text"
                className="form-control"
                value={form.itemName}
                onChange={(e) => setForm(prev => ({ ...prev, itemName: e.target.value }))}
                placeholder="e.g. Gold Jari / Thread"
                required
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Category</label>
              <select
                className="form-control"
                value={form.category}
                onChange={(e) => setForm(prev => ({ ...prev, category: e.target.value }))}
              >
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Quantity</label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <input
                  type="number"
                  className="form-control"
                  value={form.quantity}
                  onChange={(e) => handleQtyOrRateChange('quantity', e.target.value)}
                  placeholder="e.g. 50"
                  min="0"
                />
                <select
                  className="form-control"
                  value={form.unit}
                  onChange={(e) => setForm(prev => ({ ...prev, unit: e.target.value }))}
                  style={{ width: '95px' }}
                >
                  {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Rate per Unit (₹)</label>
              <input
                type="number"
                className="form-control"
                value={form.ratePerUnit}
                onChange={(e) => handleQtyOrRateChange('ratePerUnit', e.target.value)}
                placeholder="e.g. 120"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Total Rupees (₹)</label>
              <input
                type="number"
                className="form-control"
                value={form.totalRupees}
                onChange={(e) => setForm(prev => ({ ...prev, totalRupees: e.target.value }))}
                placeholder="Auto or manual ₹"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Paid Rupees (₹)</label>
              <input
                type="number"
                className="form-control"
                value={form.paidRupees}
                onChange={(e) => setForm(prev => ({ ...prev, paidRupees: e.target.value }))}
                placeholder="e.g. 3000"
                min="0"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Party / Supplier</label>
              <input
                type="text"
                className="form-control"
                value={form.supplier}
                onChange={(e) => setForm(prev => ({ ...prev, supplier: e.target.value }))}
                placeholder="e.g. Patel Traders"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Date</label>
              <input
                type="date"
                className="form-control"
                value={form.date}
                onChange={(e) => setForm(prev => ({ ...prev, date: e.target.value }))}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-accent btn-sm" style={{ marginTop: '0.9rem' }} disabled={submitting}>
            <PlusCircle size={15} /> {submitting ? 'Saving...' : 'Add Stock'}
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
          placeholder="Search stock item, category, or party..."
        />
      </div>

      {/* Stock List Cards */}
      {loading ? (
        <div className="loading"><div className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <div className="empty-state-text">No stock items added yet</div>
          <div className="empty-state-sub">Add your first stock & rupees entry above.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '0.85rem' }}>
          {filtered.map(item => {
            const baki = Math.max(0, (Number(item.totalRupees) || 0) - (Number(item.paidRupees) || 0));
            return (
              <div key={item._id} className="entry-card" style={{ padding: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#0f172a' }}>{item.itemName}</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>
                      {item.category} {item.supplier ? `• ${item.supplier}` : ''} • {item.date}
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleAdjustQty(item, -1)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Minus size={13} />
                    </button>
                    <span style={{ fontWeight: 800, fontSize: '0.92rem', minWidth: '58px', textAlign: 'center' }}>
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleAdjustQty(item, 1)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 800, color: '#4338ca' }}>Total: ₹{(Number(item.totalRupees) || 0).toLocaleString('en-IN')}</div>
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

export default StockManager;
