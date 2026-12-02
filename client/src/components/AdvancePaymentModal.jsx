import { useState, useEffect } from 'react';
import axios from 'axios';
import { DollarSign, PlusCircle, Trash2, MessageCircle, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API } from '../config/api';
import { savePdfBlob, sharePdfBlob } from '../utils/pdfHelper';
import bansiLogo from '../assets/bansi fasion logo.png';

const getIstDateValue = (value = new Date()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value);
  } catch {
    return value.toISOString().split('T')[0];
  }
};

const AdvancePaymentModal = ({ workers = [], onAdvancesChange = null, initialWorkerId = '' }) => {
  const { token } = useAuth();
  const [selectedWorkerId, setSelectedWorkerId] = useState(initialWorkerId || workers[0]?.workerId || '');
  const [advances, setAdvances] = useState([]);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    amount: '',
    note: '',
    date: getIstDateValue()
  });

  const fetchAdvances = async () => {
    try {
      const res = await axios.get(`${API}/advance/all`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAdvances(res.data || []);
      if (onAdvancesChange) onAdvancesChange();
    } catch {
      // fallback local data if offline
    }
  };

  useEffect(() => {
    fetchAdvances();
  }, []);

  useEffect(() => {
    if (initialWorkerId) {
      setSelectedWorkerId(initialWorkerId);
    } else if (workers.length > 0 && !selectedWorkerId) {
      setSelectedWorkerId(workers[0].workerId);
    }
  }, [workers, initialWorkerId]);

  const handleAddAdvance = async (e) => {
    e.preventDefault();
    const amountNum = Number(form.amount);
    if (!selectedWorkerId || amountNum <= 0) {
      toast.error('Please select worker and enter a valid amount.');
      return;
    }

    const workerObj = workers.find(w => w.workerId === selectedWorkerId);
    setLoading(true);

    try {
      const payload = {
        workerId: selectedWorkerId,
        workerName: workerObj?.name || selectedWorkerId,
        date: form.date,
        amount: amountNum,
        note: form.note || 'Advance Upad'
      };

      const res = await axios.post(`${API}/advance/add`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setAdvances(prev => [res.data.advance, ...prev]);
      setForm({ amount: '', note: '', date: getIstDateValue() });
      if (onAdvancesChange) onAdvancesChange();
      toast.success(`₹${amountNum} Advance (Upad) recorded for ${workerObj?.name || selectedWorkerId}!`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record advance');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAdvance = async (id) => {
    try {
      await axios.delete(`${API}/advance/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAdvances(prev => prev.filter(item => item._id !== id && item.id !== id));
      if (onAdvancesChange) onAdvancesChange();
      toast.success('Advance record removed.');
    } catch {
      toast.error('Failed to delete advance record');
    }
  };

  const selectedWorkerObj = workers.find(w => w.workerId === selectedWorkerId);
  const currentWorkerAdvances = advances.filter(a => a.workerId === selectedWorkerId);
  const totalWorkerUpad = currentWorkerAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  // Today's advances
  const todayStr = getIstDateValue();
  const todayWorkerAdvances = currentWorkerAdvances.filter(a => a.date === todayStr);
  const todayWorkerUpad = todayWorkerAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const formatDate = (dStr) => {
    if (!dStr) return new Date().toLocaleDateString('en-IN');
    const parts = dStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dStr;
  };

  const generateUpadPdfBlob = async (specificAdvance = null) => {
    if (!selectedWorkerObj) return null;

    const rowsToPrint = specificAdvance ? [specificAdvance] : currentWorkerAdvances;
    const totalShown = rowsToPrint.reduce((s, a) => s + (Number(a.amount) || 0), 0);
    const cleanName = (selectedWorkerObj.name || 'Worker').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = specificAdvance
      ? `Upad_Receipt_${cleanName}_${specificAdvance.date || todayStr}.pdf`
      : `Upad_Statement_${cleanName}_${todayStr}.pdf`;

    const wrapper = document.createElement('div');
    wrapper.style.position = 'fixed';
    wrapper.style.left = '-9999px';
    wrapper.style.top = '0';
    wrapper.style.width = '720px';
    wrapper.style.background = '#ffffff';
    wrapper.style.padding = '28px';
    wrapper.style.fontFamily = 'Arial, sans-serif';
    wrapper.style.color = '#0f172a';

    const rowsHtml = rowsToPrint.length === 0
      ? `<tr><td colspan="4" style="padding:14px;text-align:center;color:#64748b;">No Upad records found.</td></tr>`
      : rowsToPrint.map((a, idx) => `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:10px 8px;font-size:13px;">${idx + 1}</td>
            <td style="padding:10px 8px;font-size:13px;font-weight:600;">${formatDate(a.date)}</td>
            <td style="padding:10px 8px;font-size:13px;color:#334155;">${String(a.note || 'Advance Upad').replace(/</g, '&lt;')}</td>
            <td style="padding:10px 8px;font-size:13px;font-weight:700;text-align:right;color:#dc2626;">₹${(Number(a.amount) || 0).toLocaleString('en-IN')}</td>
          </tr>
        `).join('');

    wrapper.innerHTML = `
      <div style="border:1.5px solid #e2e8f0;border-radius:12px;padding:24px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="${bansiLogo}" style="width:48px;height:48px;border-radius:10px;object-fit:contain;border:1px solid #e2e8f0;" />
            <div>
              <div style="font-size:20px;font-weight:800;color:#0f172a;">BANSI FASHION</div>
              <div style="font-size:12px;color:#475569;">Surat • Support: +91 7574049710</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:15px;font-weight:800;color:#dc2626;">UPAD / ADVANCE BILL</div>
            <div style="font-size:11px;color:#64748b;">Date: ${formatDate(todayStr)}</div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin-bottom:16px;font-size:13px;">
          <div>
            <div><strong>Worker Name:</strong> ${String(selectedWorkerObj.name || 'N/A').replace(/</g, '&lt;')}</div>
            <div style="margin-top:4px;"><strong>Worker ID:</strong> ${String(selectedWorkerObj.workerId || 'N/A').replace(/</g, '&lt;')}</div>
          </div>
          <div style="text-align:right;">
            <div><strong>Phone:</strong> ${String(selectedWorkerObj.phone || 'N/A').replace(/</g, '&lt;')}</div>
            <div style="margin-top:4px;"><strong>Total Balance:</strong> <span style="color:#dc2626;font-weight:800;">₹${totalWorkerUpad.toLocaleString('en-IN')}</span></div>
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;text-align:left;">
              <th style="padding:10px 8px;font-size:12px;">#</th>
              <th style="padding:10px 8px;font-size:12px;">Date</th>
              <th style="padding:10px 8px;font-size:12px;">Note / Description</th>
              <th style="padding:10px 8px;font-size:12px;text-align:right;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr style="background:#fef2f2;border-top:2px solid #fecaca;">
              <td colspan="3" style="padding:12px 8px;font-size:14px;font-weight:800;text-align:right;color:#991b1b;">
                ${specificAdvance ? 'Receipt Amount :' : 'Total Advance (Upad) :'}
              </td>
              <td style="padding:12px 8px;font-size:16px;font-weight:800;text-align:right;color:#dc2626;">
                ₹${totalShown.toLocaleString('en-IN')}
              </td>
            </tr>
          </tfoot>
        </table>

        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px;font-size:12px;color:#64748b;">
          <div>Worker Signature: ____________________</div>
          <div>Authorized Signatory (Bansi Fashion)</div>
        </div>
      </div>
    `;

    document.body.appendChild(wrapper);
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      const opt = {
        margin: [0.3, 0.3, 0.3, 0.3],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff', windowWidth: 820 },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
      };
      const pdfBlob = await html2pdf().set(opt).from(wrapper).output('blob');
      return { pdfBlob, filename };
    } finally {
      document.body.removeChild(wrapper);
    }
  };

  const handleDownloadUpadPDF = async (specificAdvance = null) => {
    if (!selectedWorkerObj) return;
    const toastId = toast.loading('Generating Upad Bill PDF...');
    try {
      const data = await generateUpadPdfBlob(specificAdvance);
      if (data?.pdfBlob) {
        await savePdfBlob(data.pdfBlob, data.filename);
        toast.success('Upad Bill PDF downloaded!', { id: toastId });
      } else {
        toast.error('Failed to generate PDF', { id: toastId });
      }
    } catch (err) {
      console.error('Upad PDF download error:', err);
      toast.error('Failed to generate Upad PDF', { id: toastId });
    }
  };

  const handleSendWhatsAppUpad = async (specificAdvance = null) => {
    if (!selectedWorkerObj) return;
    const phone = selectedWorkerObj.phone?.replace(/\D/g, '');
    const todayFormatted = new Date().toLocaleDateString('en-IN');

    let text = `*BANSI FASHION - Advance (Upad) Bill*\n\n` +
      `👤 Worker: ${selectedWorkerObj.name}\n`;

    if (specificAdvance) {
      text += `💵 Upad Amount: ₹${(Number(specificAdvance.amount) || 0).toLocaleString('en-IN')}\n` +
        `📅 Upad Date: ${formatDate(specificAdvance.date)}\n` +
        `🛑 Total Advance Balance: ₹${totalWorkerUpad.toLocaleString('en-IN')}\n\n`;
    } else {
      text += `💵 Today's Upad: ₹${todayWorkerUpad.toLocaleString('en-IN')}\n` +
        `🛑 Total Advance Balance: ₹${totalWorkerUpad.toLocaleString('en-IN')}\n` +
        `📅 Date: ${todayFormatted}\n\n`;
    }

    text += `📄 Attached Upad Bill PDF.\nSupport: +91 7574049710`;

    const toastId = toast.loading('Generating Upad Bill PDF...');
    try {
      const data = await generateUpadPdfBlob(specificAdvance);
      if (data?.pdfBlob) {
        toast.dismiss(toastId);
        await sharePdfBlob({
          pdfBlob: data.pdfBlob,
          filename: data.filename,
          title: `Upad Bill - ${selectedWorkerObj.name}`,
          text,
          fallbackPhone: phone
        });
        toast.success('Upad Bill PDF ready to send!');
        return;
      }
    } catch (err) {
      console.error('Upad PDF share error:', err);
    }

    toast.dismiss(toastId);
    const encodedText = encodeURIComponent(text);
    const targetUrl = phone && phone.length === 10
      ? `https://wa.me/91${phone}?text=${encodedText}`
      : `https://wa.me/?text=${encodedText}`;
    window.open(targetUrl, '_blank');
  };

  return (
    <div className="upad-container">
      <div className="admin-toolbar" style={{ marginBottom: '1.5rem' }}>
        <div className="toolbar-header" style={{ flexDirection: 'column', gap: '0.4rem', alignItems: 'center', textAlign: 'center' }}>
          <div className="toolbar-left" style={{ justifyContent: 'center', fontSize: '1.05rem' }}>
            <DollarSign size={20} color="var(--primary)" />
            <span>Worker Advance (Upad) & Loan Tracker</span>
          </div>
          <span className="badge badge-admin" style={{ fontSize: '0.72rem' }}>Financial Module</span>
        </div>

        <form onSubmit={handleAddAdvance} style={{ marginTop: '1rem' }}>
          <div className="form-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Worker :</label>
              <select
                className="form-control"
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                required
              >
                {workers.map(w => (
                  <option key={w.workerId} value={w.workerId}>
                    {w.name} (ID: {w.workerId})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Advance Amount (₹) :</label>
              <input
                type="number"
                className="form-control"
                value={form.amount}
                onChange={(e) => setForm(prev => ({ ...prev, amount: e.target.value }))}
                placeholder="e.g. 2000"
                min="1"
                required
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Date :</label>
              <input
                type="date"
                className="form-control"
                value={form.date}
                onChange={(e) => setForm(prev => ({ ...prev, date: e.target.value }))}
                required
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Note / Remark :</label>
              <input
                type="text"
                className="form-control"
                value={form.note}
                onChange={(e) => setForm(prev => ({ ...prev, note: e.target.value }))}
                placeholder="e.g. Festival Advance"
              />
            </div>
          </div>

          <button type="submit" className="btn btn-accent btn-sm" style={{ marginTop: '1rem' }} disabled={loading}>
            <PlusCircle size={15} /> Record Advance
          </button>
        </form>
      </div>

      {/* Upad Summary Header */}
      <div className="upad-summary-box">
        <div>
          <h4 style={{ fontSize: '1rem', fontWeight: 800 }}>Total Advance (Upad) Outstanding</h4>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Selected Worker: <strong>{selectedWorkerObj?.name || 'N/A'}</strong> (Phone: {selectedWorkerObj?.phone || 'N/A'})
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          {todayWorkerUpad > 0 && (
            <div style={{ textAlign: 'right', paddingRight: '0.5rem', borderRight: '1px solid rgba(0,0,0,0.1)' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Today's Upad:</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#d97706' }}>
                ₹{todayWorkerUpad.toLocaleString('en-IN')}
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Balance:</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--danger)' }}>
              ₹{totalWorkerUpad.toLocaleString('en-IN')}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleDownloadUpadPDF()}
            title="Download Upad Bill PDF"
          >
            <Download size={15} /> Upad PDF
          </button>
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={() => handleSendWhatsAppUpad()}
            title="Send Upad Bill PDF to Worker's WhatsApp"
          >
            <MessageCircle size={15} /> Send PDF
          </button>
        </div>
      </div>

      {/* Upad History Table */}
      <div className="report-table-card">
        <h3 className="report-title" style={{ fontSize: '1.1rem', textAlign: 'left', marginBottom: '1rem' }}>
          Advance (Upad) History Records
        </h3>

        <div className="table-responsive">
          <table className="report-data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Worker Name</th>
                <th>Worker ID</th>
                <th>Note / Remark</th>
                <th>Amount (₹)</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {currentWorkerAdvances.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-table-cell">No advance records found for this worker.</td>
                </tr>
              ) : (
                currentWorkerAdvances.map(item => (
                  <tr key={item._id || item.id}>
                    <td>{formatDate(item.date)}</td>
                    <td><strong>{item.workerName}</strong></td>
                    <td><span className="worker-id-tag">{item.workerId}</span></td>
                    <td>{item.note}</td>
                    <td style={{ color: 'var(--danger)', fontWeight: 800 }}>₹{item.amount.toLocaleString('en-IN')}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleDownloadUpadPDF(item)}
                          style={{ color: '#4338ca', borderColor: '#c7d2fe' }}
                          title="Download Upad PDF Receipt"
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleSendWhatsAppUpad(item)}
                          style={{ color: '#16a34a', borderColor: '#bbf7d0' }}
                          title="Send Upad PDF on WhatsApp"
                        >
                          <MessageCircle size={14} />
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleDeleteAdvance(item._id || item.id)}
                          style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                          title="Delete Record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdvancePaymentModal;
