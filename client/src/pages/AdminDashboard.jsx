import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import WorkEntryCard from '../components/WorkEntryCard';
import CommissionReport from '../components/CommissionReport';
import PayslipGenerator from '../components/PayslipGenerator';
import AnalyticsCharts from '../components/AnalyticsCharts';
import AdvancePaymentModal from '../components/AdvancePaymentModal';
import StockManager from '../components/StockManager';
import YearlyHisab from '../components/YearlyHisab';
import ImageModal from '../components/ImageModal';
import {
  Calendar,
  Users,
  Clock,
  Zap,
  AlertCircle,
  Download,
  Printer,
  Search,
  DollarSign,
  PlusCircle,
  CheckCircle2,
  Filter,
  RefreshCw,
  Edit,
  Trash2,
  Phone,
  Cpu,
  FileText,
  X,
  Award,
  TrendingUp,
  UserCheck,
  Menu,
  ChevronDown,
  ChevronUp,
  Package,
  Layers,
  Megaphone
} from 'lucide-react';
import { calculateDesignBonus } from '../utils/bonusCalculator';
import { API } from '../config/api';
import { isApkWebView } from '../utils/platform';
import PullToRefresh from '../components/PullToRefresh';
import { playTapFeedback, playSuccessFeedback } from '../utils/feedback';

const getIstDateValue = (value = new Date()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value);
  } catch {
    return value.toISOString().split('T')[0];
  }
};

const getIstMonthValue = (value = new Date()) => getIstDateValue(value).slice(0, 7);

const AdminDashboard = () => {
  const { token } = useAuth();
  const [quickSelectedWorkerId, setQuickSelectedWorkerId] = useState('');

  // Full history of all entries across all months for complete admin analytics and reporting
  const [allEntries, setAllEntries] = useState(() => {
    try {
      const cached = localStorage.getItem('bf_admin_all_entries') || localStorage.getItem('bf_admin_entries');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [workers, setWorkers] = useState(() => {
    try {
      const cached = localStorage.getItem('bf_admin_workers');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [advances, setAdvances] = useState(() => {
    try {
      const cached = localStorage.getItem('bf_admin_advances');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  // Only set loading to true if there is NO cached data at all
  const [loading, setLoading] = useState(() => {
    try {
      const hasCachedWorkers = localStorage.getItem('bf_admin_workers');
      const hasCachedEntries = localStorage.getItem('bf_admin_all_entries') || localStorage.getItem('bf_admin_entries');
      return !(hasCachedWorkers || hasCachedEntries);
    } catch {
      return true;
    }
  });

  const [isSyncing, setIsSyncing] = useState(false);

  // Date & Month filter states
  const todayIso = getIstDateValue();
  const currentMonthIso = getIstMonthValue();

  const [filterMode, setFilterMode] = useState('month'); // 'today' | 'month' | 'date' | 'range' | 'all'
  const [selectedMonth, setSelectedMonth] = useState(currentMonthIso); // YYYY-MM
  const [selectedDate, setSelectedDate] = useState(todayIso); // YYYY-MM-DD
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [activeTab, setActiveTab] = useState('today');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedWorkerReport, setSelectedWorkerReport] = useState(null);
  const [reportMonth, setReportMonth] = useState(currentMonthIso);
  const [workerModalTab, setWorkerModalTab] = useState('overview');
  const [entriesViewMode, setEntriesViewMode] = useState('table');
  const [previewImage, setPreviewImage] = useState(null);
  const [editingEntry, setEditingEntry] = useState(null);
  const [editEntryForm, setEditEntryForm] = useState({
    date: '',
    shift: 'day',
    machineNumber: '',
    designNumber: '',
    designStitch: '',
    machineStitch: '',
    frame: '',
    workerCount: 1,
    extraPay: '',
    proofImage: '',
    proofImage2: ''
  });
  const [workerForm, setWorkerForm] = useState({
    name: '',
    workerId: '',
    phone: '',
    aadhaarNumber: '',
    machineNumber: '',
    salary: '',
    bonus: '',
    password: ''
  });

  useEffect(() => {
    if (selectedWorkerReport || showSalaryModal || editingEntry || previewImage) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [selectedWorkerReport, showSalaryModal, editingEntry, previewImage]);

  const saveCleanEntriesToCache = (entries) => {
    try {
      if (!Array.isArray(entries)) return;
      // Exclude heavy base64 strings so localStorage stays well below the 5MB browser quota
      const lightweight = entries.map(item => {
        if (!item) return item;
        const { proofImage, proofImage2, photo, image, ...rest } = item;
        return {
          ...rest,
          hasPhoto1: Boolean(proofImage || photo || image),
          hasPhoto2: Boolean(proofImage2)
        };
      });
      localStorage.setItem('bf_admin_all_entries', JSON.stringify(lightweight));
    } catch (err) {
      console.warn('Could not save entries to localStorage cache:', err);
    }
  };

  // Fetch ALL entries from server
  const fetchAllEntries = async (isSilent = false) => {
    if (!isSilent && allEntries.length === 0) {
      setLoading(true);
    }
    setIsSyncing(true);
    try {
      const res = await axios.get(`${API}/work/admin/all`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 30000
      });
      const data = res.data || [];
      setAllEntries(data);
      saveCleanEntriesToCache(data);
    } catch (err) {
      if (!isSilent) {
        toast.error('Failed to load work entries');
      }
    } finally {
      setLoading(false);
      setIsSyncing(false);
    }
  };

  const fetchWorkers = async (isSilent = false) => {
    try {
      const res = await axios.get(`${API}/auth/workers`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 25000
      });
      const data = res.data || [];
      setWorkers(data);
      try { localStorage.setItem('bf_admin_workers', JSON.stringify(data)); } catch { }
    } catch (err) {
      if (!isSilent) {
        toast.error('Failed to load worker details');
      }
    }
  };

  const fetchAdvances = async () => {
    try {
      const res = await axios.get(`${API}/advance/all`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 25000
      });
      const data = res.data || [];
      setAdvances(data);
      try { localStorage.setItem('bf_admin_advances', JSON.stringify(data)); } catch { }
    } catch {
      // silent fallback
    }
  };

  // Initial mount load: fetch all records in background
  useEffect(() => {
    let isMounted = true;

    const loadAllInitial = async () => {
      setIsSyncing(true);
      try {
        await Promise.allSettled([
          fetchAllEntries(true),
          fetchWorkers(true),
          fetchAdvances()
        ]);
      } finally {
        if (isMounted) {
          setLoading(false);
          setIsSyncing(false);
        }
      }
    };

    loadAllInitial();

    return () => {
      isMounted = false;
    };
  }, []);

  // Safe background auto-refresh every 45 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      fetchAllEntries(true);
      fetchWorkers(true);
      fetchAdvances();
    }, 45000);

    return () => clearInterval(timer);
  }, []);

  // Quick Month Navigation Handlers
  const handlePrevMonth = () => {
    const base = selectedMonth || currentMonthIso;
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    const prevMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(prevMonthStr);
    setFilterMode('month');
    toast.success(`Showing entries for: ${formatMonthName(prevMonthStr)}`);
  };

  const handleThisMonth = () => {
    setSelectedMonth(currentMonthIso);
    setFilterMode('month');
    toast.success(`Showing entries for: ${formatMonthName(currentMonthIso)}`);
  };

  const handleNextMonth = () => {
    const base = selectedMonth || currentMonthIso;
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m, 1);
    const nextMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(nextMonthStr);
    setFilterMode('month');
    toast.success(`Showing entries for: ${formatMonthName(nextMonthStr)}`);
  };

  const handlePrevDay = () => {
    const base = selectedDate || todayIso;
    const d = new Date(base + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    const prevDateStr = getIstDateValue(d);
    setSelectedDate(prevDateStr);
    setFilterMode('date');
  };

  const handleToday = () => {
    setSelectedDate(todayIso);
    setFilterMode('today');
  };

  const handleNextDay = () => {
    const base = selectedDate || todayIso;
    const d = new Date(base + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    const nextDateStr = getIstDateValue(d);
    setSelectedDate(nextDateStr);
    setFilterMode('date');
  };

  const formatMonthName = (mStr) => {
    if (!mStr) return 'All Months';
    try {
      const [y, m] = mStr.split('-').map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    } catch {
      return mStr;
    }
  };

  const formatDateReadable = (dStr) => {
    if (!dStr) return '';
    try {
      const d = new Date(dStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dStr;
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);

    if (tab === 'today') {
      setFilterMode('today');
      setSelectedDate(todayIso);
      setSelectedMonth(currentMonthIso);
    }
  };

  const handleStatusUpdate = async (entryId, status) => {
    try {
      await axios.put(`${API}/work/admin/status/${entryId}`, { status }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAllEntries(prev =>
        prev.map(e => (e._id === entryId || e.id === entryId) ? { ...e, status } : e)
      );
      toast.success(`Entry ${status === 'approved' ? 'Approved' : 'Rejected'}!`);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const handleDeleteEntry = async (entry) => {
    const id = entry._id || entry.id;
    if (!window.confirm(`Are you sure you want to delete this entry of ${entry.workerName} (${entry.date})?`)) {
      return;
    }
    try {
      await axios.delete(`${API}/work/admin/delete/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAllEntries(prev => prev.filter(e => (e._id || e.id) !== id));
      toast.success('Work entry deleted successfully');
    } catch {
      toast.error('Failed to delete work entry');
    }
  };

  const handleWorkerFormChange = (e) => {
    const { name, value } = e.target;
    let val = value;
    if (name === 'phone') val = value.replace(/\D/g, '').slice(0, 10);
    if (name === 'aadhaarNumber') val = value.replace(/\D/g, '').slice(0, 12);
    setWorkerForm(prev => ({
      ...prev,
      [name]: val
    }));
  };

  const handleWorkerSubmit = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...workerForm,
        salary: Number(workerForm.salary) || 0,
        bonus: Number(workerForm.bonus) || 0
      };

      if (!payload.workerId) {
        toast.error('Worker ID is required.');
        return;
      }

      if (payload.phone && !/^\d{10}$/.test(payload.phone)) {
        toast.error('Phone number must be exactly 10 digits.');
        return;
      }

      if (payload.aadhaarNumber && !/^\d{12}$/.test(payload.aadhaarNumber)) {
        toast.error('Aadhaar Card number must be exactly 12 digits.');
        return;
      }

      await axios.post(`${API}/auth/workers`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      toast.success('Worker details saved successfully!');
      setWorkerForm({
        name: '',
        workerId: '',
        phone: '',
        aadhaarNumber: '',
        machineNumber: '',
        salary: '',
        bonus: '',
        password: ''
      });
      setShowSalaryModal(false);
      fetchWorkers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save worker details');
    }
  };

  const handleEditWorkerClick = (worker) => {
    setWorkerForm({
      name: worker.name || '',
      workerId: worker.workerId || '',
      phone: worker.phone || '',
      aadhaarNumber: worker.aadhaarNumber || '',
      machineNumber: worker.machineNumber || '',
      salary: worker.salary !== undefined ? worker.salary : '',
      bonus: worker.bonus !== undefined ? worker.bonus : '',
      password: ''
    });
    setShowSalaryModal(true);
  };

  const handleDeleteWorker = async (worker) => {
    if (!worker) return;
    const wId = worker._id || worker.workerId;
    const wName = worker.name || worker.workerId;

    if (!window.confirm(`Are you sure you want to delete worker "${wName}" (${worker.workerId}) permanently? This action cannot be undone.`)) {
      return;
    }

    try {
      await axios.delete(`${API}/auth/workers/${wId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      toast.success(`Worker "${wName}" deleted successfully!`);
      setSelectedWorkerReport(null);
      fetchWorkers();
    } catch (err) {
      console.error('Delete worker error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete worker');
    }
  };

  const handleOpenEditEntry = async (entry) => {
    setEditingEntry(entry);
    let p1 = entry.proofImage || entry.photo || entry.image || '';
    let p2 = entry.proofImage2 || '';
    if (!p1 && !p2 && (entry.hasPhoto1 || entry.hasPhoto2)) {
      try {
        const res = await axios.get(`${API}/work/photo/${entry._id || entry.id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.data) {
          p1 = res.data.proofImage || '';
          p2 = res.data.proofImage2 || '';
          entry.proofImage = p1;
          entry.proofImage2 = p2;
        }
      } catch { }
    }
    setEditEntryForm({
      date: entry.date || '',
      shift: entry.shift || 'day',
      machineNumber: entry.machineNumber || '',
      designNumber: entry.designNumber || '',
      designStitch: entry.designStitch !== undefined ? entry.designStitch : '',
      machineStitch: entry.machineStitch !== undefined ? entry.machineStitch : '',
      frame: entry.frame || 1,
      workerCount: entry.workerCount || 1,
      extraPay: entry.extraPay || '',
      proofImage: p1,
      proofImage2: p2
    });
  };

  const handleEditEntryPhotoChange = (e, field = 'proofImage') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 700;
          const MAX_HEIGHT = 700;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = Math.round(width);
          canvas.height = Math.round(height);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          setEditEntryForm(prev => ({ ...prev, [field]: dataUrl }));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveEditEntry = async (e) => {
    e.preventDefault();
    if (!editingEntry) return;

    const toastId = toast.loading('Saving entry changes...');
    try {
      const payload = {
        date: editEntryForm.date,
        shift: editEntryForm.shift,
        machineNumber: editEntryForm.machineNumber,
        designNumber: editEntryForm.designNumber,
        designStitch: Number(editEntryForm.designStitch) || 0,
        machineStitch: Number(editEntryForm.machineStitch) || 0,
        frame: Number(editEntryForm.frame) || 1,
        workerCount: Number(editEntryForm.workerCount) || 1,
        extraPay: Number(editEntryForm.extraPay) || 0,
        proofImage: editEntryForm.proofImage,
        proofImage2: editEntryForm.proofImage2
      };

      const res = await axios.put(`${API}/work/admin/update/${editingEntry._id || editingEntry.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const updated = res.data.entry || { ...editingEntry, ...payload };

      setAllEntries(prev => prev.map(item => ((item._id || item.id) === (editingEntry._id || editingEntry.id) ? updated : item)));
      try {
        const cached = localStorage.getItem('bf_admin_all_entries');
        if (cached) {
          const list = JSON.parse(cached);
          const updatedList = list.map(item => ((item._id || item.id) === (editingEntry._id || editingEntry.id) ? updated : item));
          localStorage.setItem('bf_admin_all_entries', JSON.stringify(updatedList));
        }
      } catch { }
      toast.success('Work entry updated successfully!', { id: toastId });
      setEditingEntry(null);
    } catch (err) {
      console.error('Update entry error:', err);
      toast.error(err.response?.data?.message || 'Failed to update entry', { id: toastId });
    }
  };

  // Group entries by worker
  const workerMap = useMemo(() => new Map(workers.map(w => [w.workerId, w])), [workers]);

  const activeEntries = useMemo(() => {
    if (activeTab === 'pending') {
      return allEntries.filter(e => e.status === 'pending');
    }
    if (activeTab === 'all') {
      return allEntries;
    }

    // Tab 'today' / entries tab filtered by selected mode
    if (filterMode === 'today') {
      const today = getIstDateValue();
      return allEntries.filter(e => e.date === today);
    }
    if (filterMode === 'month') {
      return selectedMonth
        ? allEntries.filter(e => e.date && e.date.startsWith(selectedMonth))
        : allEntries;
    }
    if (filterMode === 'date') {
      return allEntries.filter(e => e.date === selectedDate);
    }
    if (filterMode === 'range') {
      return allEntries.filter(e => {
        if (startDate && e.date < startDate) return false;
        if (endDate && e.date > endDate) return false;
        return true;
      });
    }
    return allEntries;
  }, [allEntries, activeTab, filterMode, selectedMonth, selectedDate, startDate, endDate]);

  const filteredEntries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return activeEntries;
    return activeEntries.filter(e =>
      e.workerName?.toLowerCase().includes(term) ||
      e.workerId?.toLowerCase().includes(term) ||
      String(e.machineNumber || '').toLowerCase().includes(term) ||
      String(e.designNumber || '').toLowerCase().includes(term) ||
      String(e.description || '').toLowerCase().includes(term)
    );
  }, [activeEntries, searchTerm]);

  // Pagination for high performance with 200+ historical entries
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMode, searchTerm, selectedMonth, selectedDate, startDate, endDate, activeTab]);

  const totalPages = Math.ceil(filteredEntries.length / (pageSize === 'all' ? Infinity : Number(pageSize) || 25)) || 1;

  const paginatedEntries = useMemo(() => {
    if (pageSize === 'all') return filteredEntries;
    const size = Number(pageSize) || 25;
    const start = (currentPage - 1) * size;
    return filteredEntries.slice(start, start + size);
  }, [filteredEntries, currentPage, pageSize]);

  // On-demand photo preview for table rows / worker report modal
  const handleOpenPhotoPreview = async (entry, photoIndex, title) => {
    let src = photoIndex === 1 ? (entry.proofImage || entry.photo || entry.image) : entry.proofImage2;
    if (!src && (entry.hasPhoto1 || entry.hasPhoto2)) {
      const toastId = toast.loading('Loading photo...');
      try {
        const res = await axios.get(`${API}/work/photo/${entry._id || entry.id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.dismiss(toastId);
        if (res.data) {
          src = photoIndex === 1 ? res.data.proofImage : res.data.proofImage2;
          entry.proofImage = res.data.proofImage;
          entry.proofImage2 = res.data.proofImage2;
        }
      } catch (err) {
        toast.dismiss(toastId);
        toast.error('Failed to load photo');
        return;
      }
    }
    if (!src) {
      toast.error('No photo found for this entry');
      return;
    }
    setPreviewImage({
      src,
      title: `${title} - Design #${entry.designNumber || 'N/A'} Proof`,
      subtitle: `Worker: ${entry.workerName || selectedWorkerReport?.name || 'Worker'} • Date: ${entry.date || 'N/A'}`
    });
  };

  // Registered Workers Directory list with performance stats across ALL entries
  const registeredWorkersList = useMemo(() => {
    return workers
      .map(w => {
        const workerEntries = allEntries.filter(e => e.workerId === w.workerId);
        const totalEntries = workerEntries.length;
        const totalHours = workerEntries.reduce((sum, e) => sum + (e.hoursWorked || 0), 0);
        const totalExtraPay = workerEntries.reduce((sum, e) => sum + (e.extraPay || 0), 0);
        const totalDesignBonus = workerEntries.reduce((sum, e) => {
          return sum + calculateDesignBonus({
            designStitch: e.designStitch,
            machineStitch: e.machineStitch,
            frame: e.frame,
            workerCount: e.workerCount
          });
        }, 0);
        const workerAdvances = advances.filter(a => a.workerId === w.workerId);
        const totalUpad = workerAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
        const grossPay = (w.salary || 0) + (w.bonus || 0) + totalExtraPay + totalDesignBonus;
        const netSalary = grossPay - totalUpad;

        return {
          ...w,
          totalEntries,
          totalHours,
          totalExtraPay,
          totalDesignBonus,
          totalUpad,
          grossPay,
          netSalary,
          entries: workerEntries
        };
      })
      .filter(w => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return true;
        return (
          w.name?.toLowerCase().includes(term) ||
          w.workerId?.toLowerCase().includes(term) ||
          w.phone?.toLowerCase().includes(term) ||
          String(w.machineNumber || '').toLowerCase().includes(term)
        );
      });
  }, [workers, allEntries, advances, searchTerm]);

  // Calculate month-wise stats for selected worker report using allEntries
  const workerReportData = useMemo(() => {
    if (!selectedWorkerReport) return null;

    const workerEntries = allEntries.filter(e => e.workerId === selectedWorkerReport.workerId);
    const filteredByMonth = reportMonth
      ? workerEntries.filter(e => e.date && e.date.startsWith(reportMonth))
      : workerEntries;

    const totalEntriesCount = filteredByMonth.length;
    const totalHours = filteredByMonth.reduce((sum, e) => sum + (e.hoursWorked || 0), 0);
    const totalExtraPay = filteredByMonth.reduce((sum, e) => sum + (Number(e.extraPay) || 0), 0);
    const totalDesignBonus = filteredByMonth.reduce((sum, e) => {
      return sum + calculateDesignBonus({
        designStitch: e.designStitch,
        machineStitch: e.machineStitch,
        frame: e.frame,
        workerCount: e.workerCount
      });
    }, 0);

    const workerAdvances = advances.filter(a =>
      a.workerId === selectedWorkerReport.workerId &&
      (!reportMonth || (a.date && a.date.startsWith(reportMonth)))
    );
    const totalUpad = workerAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

    const bonusTotal = (Number(selectedWorkerReport.bonus) || 0) + totalDesignBonus + totalExtraPay;
    const grossPay = (Number(selectedWorkerReport.salary) || 0) + bonusTotal;
    const netSalary = grossPay - totalUpad;

    const dayShifts = filteredByMonth.filter(e => e.shift === 'day' || !e.shift).length;
    const nightShifts = filteredByMonth.filter(e => e.shift === 'night').length;
    const totalStitches = filteredByMonth.reduce((sum, e) => sum + (Number(e.designStitch || e.machineStitch || 0)), 0);

    return {
      entries: filteredByMonth,
      advances: workerAdvances,
      totalEntriesCount,
      totalHours,
      totalDesignBonus,
      totalExtraPay,
      bonusTotal,
      totalUpad,
      grossPay,
      netSalary,
      dayShifts,
      nightShifts,
      totalStitches
    };
  }, [selectedWorkerReport, allEntries, advances, reportMonth]);

  // Running Month (Current active calendar month) Bonus calculation
  const currentRunningMonth = getIstMonthValue(); // e.g. "2026-09"
  const runningMonthLabel = formatMonthName(currentRunningMonth); // e.g. "September 2026"

  const runningMonthEntries = useMemo(() => {
    return allEntries.filter(e => e.date && e.date.startsWith(currentRunningMonth));
  }, [allEntries, currentRunningMonth]);

  const runningMonthBonus = useMemo(() => {
    return runningMonthEntries.reduce((sum, e) => {
      const designBonus = calculateDesignBonus({
        designStitch: e.designStitch,
        machineStitch: e.machineStitch,
        frame: e.frame,
        workerCount: e.workerCount
      });
      return sum + designBonus + (Number(e.extraPay) || 0);
    }, 0);
  }, [runningMonthEntries]);

  // Overall Statistics calculated from active filtered entries
  const totalWorkersWorking = activeEntries.reduce((sum, e) => sum + (Number(e.workerCount) || 1), 0);
  const totalHours = activeEntries.reduce((sum, e) => sum + (e.hoursWorked || 0), 0);
  const totalExtraWork = activeEntries.filter(e => e.isExtraWork).length;
  const pendingCount = allEntries.filter(e => e.status === 'pending').length;
  const totalBonusEarned = activeEntries.reduce((sum, e) => {
    return sum + (Number(e.extraPay) || 0) + calculateDesignBonus({
      designStitch: e.designStitch,
      machineStitch: e.machineStitch,
      frame: e.frame,
      workerCount: e.workerCount
    });
  }, 0) + workers.reduce((sum, w) => sum + (Number(w.bonus) || 0), 0);

  // Export Entries CSV
  const handleExportCSV = () => {
    if (activeEntries.length === 0) {
      toast.error('No data available to export');
      return;
    }

    const headers = ['Date', 'Worker Name', 'Worker ID', 'Machine #', 'Design #', 'Design Stitch', 'Machine Stitch', 'Frame', 'Workers', 'Calculated Total', 'Overtime', 'Extra Pay', 'Status'];
    const rows = activeEntries.map(e => [
      e.date || '',
      `"${e.workerName || ''}"`,
      `"${e.workerId || ''}"`,
      `"${e.machineNumber || ''}"`,
      `"${e.designNumber || ''}"`,
      e.designStitch || 0,
      e.machineStitch || 0,
      e.frame || 1,
      e.workerCount || 1,
      e.calculatedTotal || 0,
      e.isExtraWork ? 'Yes' : 'No',
      e.extraPay || 0,
      e.status || 'pending'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bansi_Fashion_Work_Entries_${selectedMonth || selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Work entries report downloaded!');
  };

  // Export Registered Workers Summary CSV
  const handleExportWorkersCSV = () => {
    if (workers.length === 0) {
      toast.error('No registered workers to export');
      return;
    }

    const headers = ['Worker ID', 'Name', 'Phone', 'Machine #', 'Base Salary (₹)', 'Bonus / Upad (₹)', 'Net Est. Pay (₹)'];
    const rows = registeredWorkersList.map(w => [
      `"${w.workerId || ''}"`,
      `"${w.name || ''}"`,
      `"${w.phone || ''}"`,
      `"${w.machineNumber || ''}"`,
      w.salary || 0,
      w.bonus || 0,
      w.netSalary || 0
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bansi_Fashion_Workers_Directory.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Workers Directory CSV downloaded!');
  };

  const handleExportJSONBackup = () => {
    const backupData = {
      appName: 'Bansi Fashion Industrial ERP',
      exportedAt: new Date().toISOString(),
      workersCount: workers.length,
      entriesCount: allEntries.length,
      workers,
      entries: allEntries
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const link = document.createElement('a');
    link.setAttribute('href', dataStr);
    link.setAttribute('download', `Bansi_Fashion_Full_Backup_${todayIso}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Complete Database JSON Backup downloaded successfully!');
  };

  const handlePrint = () => {
    window.print();
  };

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  const handleOpenTodayEntries = () => {
    setActiveTab('today');
    const today = getIstDateValue();
    const todayCount = allEntries.filter(e => e.date === today).length;
    if (todayCount > 0) {
      setFilterMode('today');
      setSelectedDate(today);
      toast.success(`Showing ${todayCount} entries for today`);
    } else {
      setFilterMode('all');
      toast('Showing all historical entries (No entries recorded for today yet)', { icon: '📋' });
    }
    setTimeout(() => {
      const el = document.getElementById('entries-view-anchor') || document.querySelector('.desktop-tabs');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  return (
    <>
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        entriesCount={allEntries.length}
        pendingCount={pendingCount}
        workersCount={workers.length}
      />
      <PullToRefresh onRefresh={() => fetchAllEntries(false)}>
      <div className={`dashboard mobile-app-container ${isApkWebView() ? 'myntra-admin-shell' : ''}`}>
        {isApkWebView() && (
          <>
            {/* Myntra-Style Top Studio Banner */}
            <div className="myntra-admin-banner">
              <div>
                <div className="myntra-banner-tag">BANSI FASHION • STUDIO</div>
                <div className="myntra-banner-title">Admin Control Center</div>
                <div className="myntra-banner-sub">📅 {todayFormatted}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                <button
                  type="button"
                  className="myntra-sync-pill"
                  style={{ background: '#10b981', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)', padding: '0.42rem 0.7rem' }}
                  onClick={() => {
                    playTapFeedback();
                    const todayList = allEntries.filter(e => e.date === todayIso);
                    const totalTodayBonus = todayList.reduce((s, e) => s + calculateDesignBonus({
                      designStitch: e.designStitch,
                      machineStitch: e.machineStitch,
                      frame: e.frame,
                      workerCount: e.workerCount
                    }) + (Number(e.extraPay) || 0), 0);
                    const totalTodayStitch = todayList.reduce((s, e) => s + (Number(e.machineStitch) || 0), 0);
                    const summaryText = `🏭 *Bansi Fashion — Daily Factory Summary*\n📅 *Date:* ${todayFormatted}\n📋 *Today's Entries:* ${todayList.length}\n🧵 *Total Stitches:* ${totalTodayStitch.toLocaleString('en-IN')}\n🎁 *Today's Bonus:* ₹${Math.round(totalTodayBonus).toLocaleString('en-IN')}\n👷 *Active Workers:* ${new Set(todayList.map(e => e.workerId)).size}`;
                    window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank');
                  }}
                  title="Share Today's Summary on WhatsApp"
                >
                  <span>📲</span>
                </button>
                <button
                  type="button"
                  className="myntra-sync-pill"
                  onClick={() => {
                    playTapFeedback();
                    fetchAllEntries(false);
                  }}
                  title="Sync latest data"
                >
                  <RefreshCw size={14} className={isSyncing ? 'spin' : ''} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            {/* Live Machine Status Strip (M-1 to M-4 Today — shown on main Entries/Filters view) */}
            {['today', 'all', 'filters'].includes(activeTab) && (
            <div className="myntra-machine-strip">
              {['1', '2', '3', '4'].map(mNo => {
                const mEntries = allEntries.filter(
                  e => e.date === todayIso && String(e.machineNumber || '1') === mNo
                );
                const totalStitches = mEntries.reduce((s, e) => s + (Number(e.machineStitch) || 0), 0);
                const activeWorker = mEntries[0]?.workerName?.split(' ')[0] || 'Idle';
                const isRunning = mEntries.length > 0;
                const isSelected = searchTerm === mNo;
                return (
                  <div
                    key={mNo}
                    className={`myntra-machine-card ${isRunning ? 'running' : ''}`}
                    style={isSelected ? { borderColor: '#ff3f6c', boxShadow: '0 0 0 2px rgba(255,63,108,0.22)' } : undefined}
                    onClick={() => {
                      playTapFeedback();
                      setSearchTerm(prev => (prev === mNo ? '' : mNo));
                      handleTabChange('today');
                    }}
                  >
                    <div className="myntra-machine-top">
                      <span>⚙️ M-{mNo}</span>
                      <span className={`myntra-machine-dot ${isRunning ? 'on' : ''}`} />
                    </div>
                    <div className="myntra-machine-worker">{activeWorker}</div>
                    <div className="myntra-machine-stitch">
                      {totalStitches > 0 ? `${Math.round(totalStitches / 1000)}k st` : `${mEntries.length} shift`}
                    </div>
                  </div>
                );
              })}
            </div>
            )}

            {/* Myntra-Style Circular/Squircle Category Story Strip */}
            <div className="myntra-story-strip">
              {[
                { id: 'all', label: 'Entries', icon: '📋', count: allEntries.length },
                { id: 'filters', label: 'Filters', icon: '🗓️' },
                { id: 'reports', label: 'Reports', icon: '📊' },
                { id: 'analytics', label: 'Analytics', icon: '📈' },
                { id: 'payslips', label: 'Salary', icon: '🧾' },
                { id: 'upad', label: 'Upad', icon: '💰' },
                { id: 'stock', label: 'Stock', icon: '📦' },
                { id: 'hisab', label: '1-Yr Hisab', icon: '📅' },
                { id: 'workers', label: 'Workers', icon: '👷', count: workers.length }
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className={`myntra-story-item ${activeTab === cat.id || (cat.id === 'all' && activeTab === 'today') ? 'active' : ''}`}
                  onClick={() => {
                    playTapFeedback();
                    handleTabChange(cat.id);
                  }}
                >
                  <div className="myntra-story-ring">
                    <span className="myntra-story-emoji">{cat.icon}</span>
                    {cat.count !== undefined && (
                      <span className="myntra-story-badge">{cat.count}</span>
                    )}
                  </div>
                  <span className="myntra-story-label">{cat.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Header with Title and Actions */}
        {!isApkWebView() && (
          <div className="page-header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem', marginBottom: '1.25rem', paddingBottom: '0.5rem', width: '100%' }}>
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, lineHeight: 1.2, color: '#0f172a' }}>
              <span style={{ color: 'var(--primary)' }}>Bansi Fashion</span> Admin Portal
            </h1>
            <p className="page-subtitle" style={{ margin: 0, marginTop: '0.25rem', color: 'var(--text-muted)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
              <Calendar size={15} color="var(--primary)" /> {todayFormatted}
            </p>
          </div>
        )}

        {/* Stats Grid (Full on Website; focused on main Entries view in APK) */}
        {(!isApkWebView() || ['today', 'all', 'filters'].includes(activeTab)) && (
        <div className="stats-grid">
          <div
            className="stat-card stat-card-1"
            style={{ cursor: 'pointer' }}
            onClick={() => handleTabChange('workers')}
            title="Click to view all registered workers details"
          >
            <div className="stat-icon"><Users size={24} /></div>
            <div className="stat-content">
              <div className="stat-value">{workers.length}</div>
              <div className="stat-label">Registered Workers</div>
            </div>
          </div>

          <div
            className="stat-card stat-card-2"
            title={`Click to view active workers in ${runningMonthLabel}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setSelectedMonth(currentRunningMonth);
              setFilterMode('month');
              setActiveTab('today');
              setTimeout(() => {
                const el = document.getElementById('entries-view-anchor') || document.querySelector('.desktop-tabs');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 100);
            }}
          >
            <div className="stat-icon"><UserCheck size={24} /></div>
            <div className="stat-content">
              <div className="stat-value">{new Set(runningMonthEntries.map(entry => entry.workerId).filter(Boolean)).size}</div>
              <div className="stat-label">Active Workers ({runningMonthLabel.split(' ')[0]})</div>
            </div>
          </div>

          <div
            className="stat-card stat-card-3"
            title={`Click to view ${runningMonthLabel} entries`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setSelectedMonth(currentRunningMonth);
              setFilterMode('month');
              setActiveTab('today');
              setTimeout(() => {
                const el = document.getElementById('entries-view-anchor') || document.querySelector('.desktop-tabs');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 100);
            }}
          >
            <div className="stat-icon"><FileText size={24} /></div>
            <div className="stat-content">
              <div className="stat-value">{runningMonthEntries.length}</div>
              <div className="stat-label">{runningMonthLabel} Entries</div>
            </div>
          </div>

          <div
            className="stat-card stat-card-4"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setSelectedMonth(currentRunningMonth);
              setFilterMode('month');
              setActiveTab('today');
              setTimeout(() => {
                const el = document.getElementById('entries-view-anchor') || document.querySelector('.desktop-tabs');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 100);
            }}
            title={`Click to view ${runningMonthLabel} entries & bonus`}
          >
            <div className="stat-icon"><DollarSign size={24} /></div>
            <div className="stat-content">
              <div className="stat-value">₹{Math.round(runningMonthBonus).toLocaleString('en-IN')}</div>
              <div className="stat-label">{runningMonthLabel} Bonus</div>
            </div>
          </div>
        </div>
        )}

        <div id="entries-view-anchor" style={{ scrollMarginTop: '1rem' }} />

        {/* Rich Month & Date Filter Toolbar (Shown only in Date Filters tab, like Salary Slips) */}
        {activeTab === 'filters' && (
          <div className="admin-toolbar" style={{ background: '#ffffff', borderRadius: '12px', padding: '1rem', border: '1.5px solid var(--border)', marginBottom: '1rem', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <div className="toolbar-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div className="toolbar-left" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                <Filter size={18} color="var(--primary)" />
                <span>Production & Date Filters</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => fetchAllEntries(false)}
                  title="Refresh all entries from server"
                  style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
                >
                  <RefreshCw size={13} className={isSyncing ? 'spin' : ''} /> Sync
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleExportCSV}
                  title="Export current view to CSV"
                  style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>
            </div>

            {/* Filter Mode Selector Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              <button
                type="button"
                onClick={() => setFilterMode('month')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid',
                  borderColor: filterMode === 'month' ? 'var(--primary)' : 'var(--border)',
                  background: filterMode === 'month' ? 'var(--primary)' : '#f8fafc',
                  color: filterMode === 'month' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                🗓️ By Month
              </button>
              <button
                type="button"
                onClick={() => { setFilterMode('today'); setSelectedDate(todayIso); }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid',
                  borderColor: filterMode === 'today' ? 'var(--primary)' : 'var(--border)',
                  background: filterMode === 'today' ? 'var(--primary)' : '#f8fafc',
                  color: filterMode === 'today' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                📅 Today
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('date')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid',
                  borderColor: filterMode === 'date' ? 'var(--primary)' : 'var(--border)',
                  background: filterMode === 'date' ? 'var(--primary)' : '#f8fafc',
                  color: filterMode === 'date' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                📆 By Date
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('range')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid',
                  borderColor: filterMode === 'range' ? 'var(--primary)' : 'var(--border)',
                  background: filterMode === 'range' ? 'var(--primary)' : '#f8fafc',
                  color: filterMode === 'range' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                📊 Date Range
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid',
                  borderColor: filterMode === 'all' ? 'var(--primary)' : 'var(--border)',
                  background: filterMode === 'all' ? 'var(--primary)' : '#f8fafc',
                  color: filterMode === 'all' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                📋 All Time
              </button>
            </div>

            {/* CONTROLS PER MODE */}
            {filterMode === 'month' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', background: '#f1f5f9', padding: '0.65rem 0.85rem', borderRadius: '10px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Select Month :
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handlePrevMonth}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                  title="View previous month entries"
                >
                  ◀ Prev Month
                </button>
                <input
                  type="month"
                  className="form-control"
                  style={{ width: '150px', padding: '0.3rem 0.5rem', fontWeight: 700, fontSize: '0.85rem', background: '#ffffff', borderColor: '#cbd5e1' }}
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setFilterMode('month');
                  }}
                  aria-label="Select month"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleThisMonth}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                >
                  This Month
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleNextMonth}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                >
                  Next Month ▶
                </button>
                <span className="badge badge-approved" style={{ marginLeft: 'auto', background: '#e0e7ff', color: '#4338ca', fontWeight: 800, fontSize: '0.78rem' }}>
                  🗓️ {formatMonthName(selectedMonth)} : {activeEntries.length} Entries
                </span>
              </div>
            )}

            {filterMode === 'date' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', background: '#f1f5f9', padding: '0.65rem 0.85rem', borderRadius: '10px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Select Date :
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handlePrevDay}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                >
                  ◀ Yesterday
                </button>
                <input
                  type="date"
                  className="form-control"
                  style={{ width: '150px', padding: '0.3rem 0.5rem', fontWeight: 700, fontSize: '0.85rem', background: '#ffffff', borderColor: '#cbd5e1' }}
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setFilterMode('date');
                  }}
                  aria-label="Select date"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleToday}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                >
                  Today
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleNextDay}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', background: '#ffffff', borderColor: '#cbd5e1', fontWeight: 700 }}
                >
                  Next Day ▶
                </button>
                <span className="badge badge-approved" style={{ marginLeft: 'auto', background: '#e0e7ff', color: '#4338ca', fontWeight: 800, fontSize: '0.78rem' }}>
                  📅 {formatDateReadable(selectedDate)} : {activeEntries.length} Entries
                </span>
              </div>
            )}

            {filterMode === 'range' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', background: '#f1f5f9', padding: '0.65rem 0.85rem', borderRadius: '10px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>Date Range :</span>
                <input
                  type="date"
                  className="form-control range-input"
                  style={{ minWidth: '130px', flex: 1, background: '#ffffff' }}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  aria-label="Start date"
                />
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>to</span>
                <input
                  type="date"
                  className="form-control range-input"
                  style={{ minWidth: '130px', flex: 1, background: '#ffffff' }}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="End date"
                />
                <span className="badge badge-approved" style={{ marginLeft: 'auto', background: '#e0e7ff', color: '#4338ca', fontWeight: 800, fontSize: '0.78rem' }}>
                  📊 Range Total: {activeEntries.length} Entries
                </span>
              </div>
            )}

            {filterMode === 'today' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ecfdf5', padding: '0.65rem 0.85rem', borderRadius: '10px', border: '1px solid #a7f3d0', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} color="#059669" />
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#065f46' }}>
                    Showing Today's Shift Entries ({todayFormatted})
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handlePrevMonth}
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem', background: '#ffffff' }}
                  >
                    🗓️ Switch to Month View
                  </button>
                </div>
              </div>
            )}

            {filterMode === 'all' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '0.65rem 0.85rem', borderRadius: '10px', border: '1px solid #cbd5e1', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  📋 Showing All Historical Work Entries ({allEntries.length} Total Records)
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setFilterMode('month')}
                  style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem', background: '#ffffff' }}
                >
                  🗓️ Filter by Month
                </button>
              </div>
            )}
          </div>
        )}

        {/* Search Bar */}
        {['today', 'filters', 'range', 'all', 'pending', 'workers'].includes(activeTab) && (
          <div className="search-wrapper">
            <Search size={18} className="search-icon-pos" />
            <input
              type="text"
              className="form-control search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={activeTab === 'workers' ? "Search workers by name, worker ID, phone, machine #..." : "Search by worker name, worker ID, machine # or design #..."}
            />
          </div>
        )}

        {/* Desktop Navigation Tabs (Website only — APK uses Myntra Story Circles & Bottom Nav) */}
        {!isApkWebView() && (
          <div className="tabs desktop-tabs">
          <button
            id="tab-admin-today"
            className={`tab ${activeTab === 'today' ? 'active' : ''}`}
            onClick={() => handleTabChange('today')}
          >
            <Calendar size={15} /> Shift Entries ({activeEntries.length})
          </button>
          <button
            id="tab-admin-reports"
            className={`tab ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => handleTabChange('reports')}
          >
            <FileText size={15} /> Commission & Reports
          </button>
          <button
            id="tab-admin-analytics"
            className={`tab ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => handleTabChange('analytics')}
          >
            <TrendingUp size={15} /> Analytics Dashboard
          </button>
          <button
            id="tab-admin-payslips"
            className={`tab ${activeTab === 'payslips' ? 'active' : ''}`}
            onClick={() => handleTabChange('payslips')}
          >
            <FileText size={15} /> Salary Slips (PDF)
          </button>
          <button
            id="tab-admin-filters"
            className={`tab ${activeTab === 'filters' ? 'active' : ''}`}
            onClick={() => handleTabChange('filters')}
          >
            <Filter size={15} /> Date Filters
          </button>
          <button
            id="tab-admin-upad"
            className={`tab ${activeTab === 'upad' ? 'active' : ''}`}
            onClick={() => handleTabChange('upad')}
          >
            <DollarSign size={15} /> Upad / Advance Tracker
          </button>
          <button
            id="tab-admin-stock"
            className={`tab ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => handleTabChange('stock')}
          >
            <Package size={15} /> Stock & Rupees
          </button>
          <button
            id="tab-admin-hisab"
            className={`tab ${activeTab === 'hisab' ? 'active' : ''}`}
            onClick={() => handleTabChange('hisab')}
          >
            <Calendar size={15} /> 1-Year Hisab
          </button>
          <button
            id="tab-admin-workers"
            className={`tab ${activeTab === 'workers' ? 'active' : ''}`}
            onClick={() => handleTabChange('workers')}
          >
            <Users size={15} /> Registered Workers ({workers.length})
          </button>
          <button
            id="tab-admin-all"
            className={`tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => handleTabChange('all')}
          >
            <CheckCircle2 size={15} /> All Entries ({allEntries.length})
          </button>
          </div>
        )}

        {/* ENTERPRISE VIEWS */}
        {activeTab === 'reports' ? (
          <CommissionReport entries={allEntries} workers={workers} />
        ) : activeTab === 'analytics' ? (
          <AnalyticsCharts entries={allEntries} workers={workers} />
        ) : activeTab === 'payslips' ? (
          <PayslipGenerator workers={workers} entries={allEntries} advances={advances} initialWorkerId={quickSelectedWorkerId} />
        ) : activeTab === 'upad' ? (
          <AdvancePaymentModal workers={workers} onAdvancesChange={fetchAdvances} initialWorkerId={quickSelectedWorkerId} />
        ) : activeTab === 'stock' ? (
          <StockManager />
        ) : activeTab === 'hisab' ? (
          <YearlyHisab entries={allEntries} workers={workers} advances={advances} />
        ) : activeTab === 'workers' ? (
          registeredWorkersList.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">👷</div>
              <div className="empty-state-text">No registered workers found</div>
              <div className="empty-state-sub">Workers will appear here automatically after they register.</div>
            </div>
          ) : (
            <div className="registered-workers-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '1rem' }}>
              {registeredWorkersList.map(worker => (
                <div key={worker.workerId} className="worker-group-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    {/* Worker Header: Name on top, Edit/Delete below */}
                    <div style={{ marginBottom: '1rem' }}>
                      <div className="worker-info-block" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.65rem' }}>
                        <div className="entry-avatar">
                          {worker.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'W'}
                        </div>
                        <div>
                          <div className="worker-name" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                            {worker.name}
                          </div>
                          <div className="worker-id-tag">
                            ID: {worker.workerId}
                          </div>
                        </div>
                      </div>

                      {/* Edit and Delete Buttons underneath Name */}
                      <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleEditWorkerClick(worker)}
                          title="Edit Worker Details"
                          style={{ flex: 1, justifyContent: 'center', fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
                        >
                          <Edit size={14} /> Edit
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleDeleteWorker(worker)}
                          title="Delete Worker Permanently"
                          style={{ flex: 1, justifyContent: 'center', color: 'var(--danger)', borderColor: '#fecaca', fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </div>

                    <div className="worker-summary-strip" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.65rem', overflow: 'hidden' }}>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label"><Phone size={11} /> Phone</span>
                        <span className="summary-value" style={{ fontSize: '0.85rem', wordBreak: 'break-word' }}>
                          {worker.phone ? (
                            <a href={`tel:${worker.phone}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                              📞 {worker.phone}
                            </a>
                          ) : 'Not Provided'}
                        </span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label">🪪 Aadhaar No.</span>
                        <span className="summary-value" style={{ fontSize: '0.85rem', wordBreak: 'break-word' }}>{worker.aadhaarNumber || 'Not Provided'}</span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label">🔑 Password</span>
                        <span className="summary-value" style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 700, wordBreak: 'break-all' }}>
                          {worker.plainPassword ? worker.plainPassword : (worker.password ? '••••••••' : 'N/A')}
                        </span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label"><Cpu size={11} /> Machine #</span>
                        <span className="summary-value" style={{ fontSize: '0.85rem', wordBreak: 'break-word' }}>{worker.machineNumber || 'Unassigned'}</span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label">Base Salary</span>
                        <span className="summary-value">₹{worker.salary || 0}</span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label">Total Upad</span>
                        <span className="summary-value" style={{ color: (worker.totalUpad || 0) > 0 ? 'var(--danger)' : 'var(--text-secondary)', fontWeight: 700 }}>
                          {(worker.totalUpad || 0) > 0 ? `-₹${worker.totalUpad.toLocaleString()}` : '₹0'}
                        </span>
                      </div>
                      <div className="summary-item" style={{ minWidth: 0 }}>
                        <span className="summary-label">Net Est. Pay</span>
                        <span className="summary-value" style={{ color: worker.netSalary < 0 ? 'var(--danger, #dc2626)' : 'var(--success)', fontWeight: 800 }}>
                          {worker.netSalary < 0
                            ? `-₹${Math.abs(Math.round(worker.netSalary)).toLocaleString('en-IN')}`
                            : `₹${Math.round(worker.netSalary).toLocaleString('en-IN')}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 1-Tap Quick Actions for Admin (Call, WhatsApp, Upad, Salary) */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.4rem', marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: '1px dashed var(--border)' }}>
                    <a
                      href={worker.phone ? `tel:${worker.phone}` : undefined}
                      onClick={(e) => {
                        if (!worker.phone) {
                          e.preventDefault();
                          toast.error('Phone number not added');
                        } else {
                          playTapFeedback();
                        }
                      }}
                      style={{ textDecoration: 'none', textAlign: 'center', background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '0.38rem 0.25rem', fontSize: '0.72rem', fontWeight: 800 }}
                    >
                      📞 Call
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const phone = String(worker.phone || '').replace(/\D/g, '');
                        if (!phone) {
                          toast.error('Phone number not added');
                          return;
                        }
                        playTapFeedback();
                        window.open(`https://wa.me/${phone.length === 10 ? `91${phone}` : phone}`, '_blank');
                      }}
                      style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '0.38rem 0.25rem', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      💬 Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTapFeedback();
                        setQuickSelectedWorkerId(worker.workerId);
                        handleTabChange('upad');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      style={{ background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3', borderRadius: '8px', padding: '0.38rem 0.25rem', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      💰 Upad
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTapFeedback();
                        setQuickSelectedWorkerId(worker.workerId);
                        handleTabChange('payslips');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '0.38rem 0.25rem', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      🧾 Salary
                    </button>
                  </div>

                  <div style={{ paddingTop: '0.75rem', marginTop: '0.65rem', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      <FileText size={13} style={{ verticalAlign: 'middle' }} /> {worker.totalEntries} Work Entries
                    </span>
                    <button
                      className="btn btn-accent btn-sm"
                      onClick={() => setSelectedWorkerReport(worker)}
                    >
                      <TrendingUp size={14} /> View Report
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          /* WORK ENTRIES LIST VIEW */
          (allEntries.length === 0 && loading) ? (
            <div className="loading" style={{ minHeight: '220px' }}>
              <div className="spinner" />
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 600, marginTop: '0.5rem' }}>
                ⚡ Loading live entries...
              </div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📭</div>
              <div className="empty-state-text">No work entries found</div>
              <div className="empty-state-sub">No entries match your selected date or search filter.</div>
            </div>
          ) : (
            <div className="entries-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {paginatedEntries.map(entry => (
                <WorkEntryCard
                  key={entry._id || entry.id}
                  entry={entry}
                  isAdmin={true}
                  onStatusUpdate={handleStatusUpdate}
                />
              ))}

              {filteredEntries.length > (pageSize === 'all' ? Infinity : Number(pageSize)) && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1.25rem', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.75rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Showing <strong>{Math.min((currentPage - 1) * Number(pageSize) + 1, filteredEntries.length)}</strong> - <strong>{Math.min(currentPage * Number(pageSize), filteredEntries.length)}</strong> of <strong>{filteredEntries.length}</strong> entries
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <select
                      className="form-control"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(e.target.value === 'all' ? 'all' : Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      style={{ width: 'auto', padding: '0.3rem 0.6rem', fontSize: '0.8rem', fontWeight: 700 }}
                      aria-label="Entries per page"
                    >
                      <option value={25}>25 per page</option>
                      <option value={50}>50 per page</option>
                      <option value={100}>100 per page</option>
                      <option value="all">Show All ({filteredEntries.length})</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      style={{ fontWeight: 700, opacity: currentPage === 1 ? 0.5 : 1 }}
                    >
                      ◀ Prev
                    </button>
                    <span style={{ fontSize: '0.82rem', fontWeight: 800, padding: '0 0.35rem', color: 'var(--primary)' }}>
                      Page {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage >= totalPages}
                      style={{ fontWeight: 700, opacity: currentPage >= totalPages ? 0.5 : 1 }}
                    >
                      Next ▶
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* DETAILED WORKER PERFORMANCE MODAL / ENTERPRISE SUITE */}
      {selectedWorkerReport && workerReportData && (
        <div className="modal-overlay" onClick={() => setSelectedWorkerReport(null)}>
          <div className="modal-content" style={{ maxWidth: '700px' }} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="modal-header" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.45rem', marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
                  <div className="entry-avatar" style={{ flexShrink: 0, width: '42px', height: '42px', fontSize: '1rem', background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)', color: '#fff', fontWeight: 800 }}>
                    {selectedWorkerReport.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'W'}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h2 className="modal-title" style={{ fontSize: '1.15rem', margin: 0, fontWeight: 800, lineHeight: 1.25, wordBreak: 'break-word' }}>
                      {selectedWorkerReport.name}
                    </h2>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: '2px' }}>
                      Machine: <strong style={{ color: 'var(--text-primary)' }}>{selectedWorkerReport.machineNumber || 'Unassigned'}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteWorker(selectedWorkerReport)}
                    title="Delete Worker Permanently"
                    style={{ fontSize: '0.75rem', padding: '0.3rem 0.55rem' }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                  <button
                    className="modal-close"
                    onClick={() => setSelectedWorkerReport(null)}
                    aria-label="Close modal"
                    style={{ width: '32px', height: '32px' }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Worker Quick Chips */}
              <div className="worker-meta-row" style={{ marginTop: '0.1rem' }}>
                <span className="meta-badge-item">ID: <strong>{selectedWorkerReport.workerId}</strong></span>
                <span className="meta-badge-item">Phone: <strong>{selectedWorkerReport.phone || 'N/A'}</strong></span>
                <span className="meta-badge-item">Aadhaar: <strong>{selectedWorkerReport.aadhaarNumber || 'N/A'}</strong></span>
                <span className="meta-badge-item">Pass: <strong style={{ color: 'var(--primary)' }}>{selectedWorkerReport.plainPassword || (selectedWorkerReport.password ? '••••••••' : 'N/A')}</strong></span>
              </div>
            </div>

            {/* Enterprise Tab Navigation */}
            <div className="modal-tabs">
              <button
                type="button"
                className={`modal-tab-btn ${workerModalTab === 'overview' ? 'active' : ''}`}
                onClick={() => setWorkerModalTab('overview')}
              >
                <TrendingUp size={14} /> Overview
              </button>
              <button
                type="button"
                className={`modal-tab-btn ${workerModalTab === 'entries' ? 'active' : ''}`}
                onClick={() => setWorkerModalTab('entries')}
              >
                <FileText size={14} /> Entries ({workerReportData.entries.length})
              </button>
            </div>

            {/* Month Selector Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '10px', marginBottom: '0.85rem', border: '1px solid var(--border)', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                <Calendar size={15} color="var(--primary)" />
                <span>Report Month :</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <input
                  type="month"
                  className="form-control"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  style={{ width: '140px', padding: '0.25rem 0.5rem', fontWeight: 700, background: '#ffffff', borderColor: '#cbd5e1', fontSize: '0.82rem' }}
                />
                {reportMonth && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setReportMonth('')}
                    style={{ fontSize: '0.72rem', padding: '0.25rem 0.45rem' }}
                    title="Show all months history"
                  >
                    All Months
                  </button>
                )}
              </div>
            </div>

            {/* TAB 1: OVERVIEW */}
            {workerModalTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2.5rem' }}>
                <div className="perf-metrics-grid">
                  <div className="perf-metric-card card-salary">
                    <span className="perf-metric-label" style={{ color: 'var(--text-muted)' }}>Base Salary</span>
                    <div className="perf-metric-value" style={{ color: 'var(--text-primary)' }}>₹{(selectedWorkerReport.salary || 0).toLocaleString('en-IN')}</div>
                  </div>
                  <div className="perf-metric-card card-bonus">
                    <span className="perf-metric-label" style={{ color: '#4338ca' }}>Bonus / Overtime</span>
                    <div className="perf-metric-value" style={{ color: '#4f46e5' }}>+₹{workerReportData.bonusTotal.toLocaleString('en-IN')}</div>
                  </div>
                  <div className="perf-metric-card" style={{ background: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: '10px', padding: '0.75rem 0.5rem' }}>
                    <span className="perf-metric-label" style={{ color: '#dc2626', fontWeight: 700 }}>Month Upad</span>
                    <div className="perf-metric-value" style={{ color: '#b91c1c', fontWeight: 800 }}>-₹{workerReportData.totalUpad.toLocaleString('en-IN')}</div>
                  </div>
                  <div
                    className="perf-metric-card"
                    style={{
                      background: workerReportData.netSalary < 0 ? '#fef2f2' : '#ecfdf5',
                      border: `1.5px solid ${workerReportData.netSalary < 0 ? '#fecaca' : '#a7f3d0'}`,
                      borderRadius: '10px',
                      padding: '0.75rem 0.5rem'
                    }}
                  >
                    <span className="perf-metric-label" style={{ color: workerReportData.netSalary < 0 ? '#dc2626' : '#047857', fontWeight: 700 }}>
                      Net Pay Est.
                    </span>
                    <div className="perf-metric-value" style={{ color: workerReportData.netSalary < 0 ? '#b91c1c' : '#059669', fontWeight: 800 }}>
                      {workerReportData.netSalary < 0
                        ? `-₹${Math.abs(Math.round(workerReportData.netSalary)).toLocaleString('en-IN')}`
                        : `₹${Math.round(workerReportData.netSalary).toLocaleString('en-IN')}`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                  <div className="enterprise-quick-metric">
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Shifts Completed</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '2px' }}>
                        {workerReportData.entries.length} <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>({workerReportData.totalHours.toFixed(1)} Hrs)</span>
                      </div>
                    </div>
                    <span className="badge" style={{ background: '#eef2ff', color: '#4338ca', fontSize: '0.72rem', padding: '3px 7px' }}>
                      ☀️ {workerReportData.dayShifts}D / 🌙 {workerReportData.nightShifts}N
                    </span>
                  </div>

                  <div className="enterprise-quick-metric">
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Design Bonus Earned</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#059669', marginTop: '2px' }}>
                        ₹{workerReportData.totalDesignBonus.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <span className="badge" style={{ background: '#ecfdf5', color: '#059669', fontSize: '0.72rem', padding: '3px 7px' }}>
                      🎁 Design Incentives
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ENTRIES (TABLE & CARD VIEW) */}
            {workerModalTab === 'entries' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingBottom: '2.5rem' }}>
                {/* View Mode & Count Toolbar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.2rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                    📋 Showing {workerReportData.entries.length} Shift Entries
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', background: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '2px' }}>
                    <button
                      type="button"
                      onClick={() => setEntriesViewMode('table')}
                      style={{
                        border: 'none',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: entriesViewMode === 'table' ? '#ffffff' : 'transparent',
                        color: entriesViewMode === 'table' ? 'var(--primary)' : 'var(--text-muted)',
                        boxShadow: entriesViewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                      }}
                    >
                      📊 Table View
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntriesViewMode('cards')}
                      style={{
                        border: 'none',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: entriesViewMode === 'cards' ? '#ffffff' : 'transparent',
                        color: entriesViewMode === 'cards' ? 'var(--primary)' : 'var(--text-muted)',
                        boxShadow: entriesViewMode === 'cards' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                      }}
                    >
                      🗂️ Cards View
                    </button>
                  </div>
                </div>

                {workerReportData.entries.length === 0 ? (
                  <div className="empty-state" style={{ padding: '1.5rem 0' }}>
                    <div className="empty-state-text">No work entries found for this period</div>
                    <div className="empty-state-sub" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Work entries will appear here automatically when submitted.
                    </div>
                  </div>
                ) : entriesViewMode === 'table' ? (
                  <div className="modal-entries-table-wrapper">
                    <table className="modal-entries-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Shift</th>
                          <th>Machine</th>
                          <th>Design #</th>
                          <th>Workers</th>
                          <th>Design Stitch</th>
                          <th>Machine Stitch</th>
                          <th>Bonus</th>
                          <th>Proof Photo</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workerReportData.entries.map(entry => {
                          const entryBonus = calculateDesignBonus({
                            designStitch: entry.designStitch,
                            machineStitch: entry.machineStitch,
                            frame: entry.frame,
                            workerCount: entry.workerCount
                          }) + (Number(entry.extraPay) || 0);
                          const photo = entry.proofImage || entry.photo || entry.image || '';

                          return (
                            <tr key={entry._id || entry.id}>
                              <td style={{ fontWeight: 700 }}>{entry.date || 'N/A'}</td>
                              <td>
                                <span
                                  className="badge"
                                  style={{
                                    background: entry.shift === 'night' ? '#eef2ff' : '#fef3c7',
                                    color: entry.shift === 'night' ? '#4338ca' : '#b45309',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    padding: '2px 6px'
                                  }}
                                >
                                  {entry.shift === 'night' ? '🌙 Night' : '☀️ Day'}
                                </span>
                              </td>
                              <td style={{ fontWeight: 700 }}>
                                M-{entry.machineNumber || selectedWorkerReport.machineNumber || '1'}
                              </td>
                              <td style={{ fontWeight: 800, color: 'var(--primary)' }}>
                                #{entry.designNumber || '-'}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span
                                  className="badge"
                                  style={{
                                    background: (entry.workerCount || 1) > 1 ? '#e0e7ff' : '#f1f5f9',
                                    color: (entry.workerCount || 1) > 1 ? '#4338ca' : '#475569',
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    padding: '2px 6px'
                                  }}
                                  title={(entry.workerCount || 1) > 1 ? '2 Workers (Shared Shift)' : '1 Worker (Single)'}
                                >
                                  {(entry.workerCount || 1) > 1 ? '👥 2' : '👤 1'}
                                </span>
                              </td>
                              <td style={{ fontWeight: 700 }}>
                                {(Number(entry.designStitch) || 0).toLocaleString('en-IN')}
                              </td>
                              <td style={{ fontWeight: 700 }}>
                                {(Number(entry.machineStitch) || 0).toLocaleString('en-IN')}
                              </td>
                              <td>
                                {entryBonus > 0 ? (
                                  <span style={{ color: '#059669', fontWeight: 800 }}>
                                    +₹{entryBonus.toLocaleString('en-IN')}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>₹0</span>
                                )}
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                                  {(photo || entry.hasPhoto1) ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPhotoPreview(entry, 1, 'Photo 1')}
                                      style={{
                                        border: '1px solid #c7d2fe',
                                        background: '#eef2ff',
                                        color: '#4338ca',
                                        borderRadius: '6px',
                                        padding: '2px 6px',
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '2px',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title="View Photo 1 (Design Proof)"
                                    >
                                      📸 Photo 1
                                    </button>
                                  ) : null}

                                  {(entry.proofImage2 || entry.hasPhoto2) ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPhotoPreview(entry, 2, 'Photo 2')}
                                      style={{
                                        border: '1px solid #a7f3d0',
                                        background: '#ecfdf5',
                                        color: '#047857',
                                        borderRadius: '6px',
                                        padding: '2px 6px',
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '2px',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title="View Photo 2 (Meter Reading Proof)"
                                    >
                                      📸 Photo 2
                                    </button>
                                  ) : null}

                                  {!photo && !entry.proofImage2 && !entry.hasPhoto1 && !entry.hasPhoto2 && (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>No photo</span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditEntry(entry)}
                                  style={{
                                    border: '1px solid #c7d2fe',
                                    background: '#f8fafc',
                                    color: 'var(--primary)',
                                    borderRadius: '6px',
                                    padding: '2px 8px',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                  title="Edit Entry Details"
                                >
                                  <Edit size={12} /> Edit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#f8fafc', borderTop: '2px solid var(--border)', fontWeight: 800 }}>
                          <td colSpan={7} style={{ padding: '0.75rem 0.85rem', fontWeight: 800, color: 'var(--text-primary)', textAlign: 'right' }}>
                            🎁 TOTAL BONUS :
                          </td>
                          <td style={{ padding: '0.75rem 0.85rem', color: '#059669', fontSize: '1.05rem', fontWeight: 800 }}>
                            +₹{workerReportData.totalDesignBonus.toLocaleString('en-IN')}
                          </td>
                          <td style={{ padding: '0.75rem 0.85rem' }}></td>
                          <td style={{ padding: '0.75rem 0.85rem' }}></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {workerReportData.entries.map(entry => (
                      <WorkEntryCard key={entry._id || entry.id} entry={entry} isAdmin={true} onStatusUpdate={handleStatusUpdate} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT WORKER MODAL */}
      {showSalaryModal && (
        <div className="modal-overlay" onClick={() => setShowSalaryModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">💰 Add / Update Worker Details</h2>
              <button
                className="modal-close"
                onClick={() => setShowSalaryModal(false)}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleWorkerSubmit} className="worker-form-grid">
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">👤 Worker Full Name</label>
                <input
                  type="text"
                  name="name"
                  className="form-control"
                  value={workerForm.name}
                  onChange={handleWorkerFormChange}
                  placeholder="Worker full name"
                  required
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">🪪 Worker ID</label>
                <input
                  type="text"
                  name="workerId"
                  className="form-control"
                  value={workerForm.workerId}
                  onChange={handleWorkerFormChange}
                  placeholder="e.g. WORKER001"
                  autoCapitalize="characters"
                  required
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">📞 Phone Number</label>
                <input
                  type="tel"
                  name="phone"
                  className="form-control"
                  value={workerForm.phone}
                  onChange={handleWorkerFormChange}
                  placeholder="10-digit phone number"
                  maxLength={10}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">🪪 Aadhaar Card Number</label>
                <input
                  type="text"
                  name="aadhaarNumber"
                  className="form-control"
                  value={workerForm.aadhaarNumber}
                  onChange={handleWorkerFormChange}
                  placeholder="12-digit Aadhaar Card number"
                  maxLength={12}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">🤖 Machine Number (Default)</label>
                <select
                  name="machineNumber"
                  className="form-control"
                  value={workerForm.machineNumber || ''}
                  onChange={handleWorkerFormChange}
                >
                  <option value="">Unassigned</option>
                  <option value="1">Machine 1</option>
                  <option value="2">Machine 2</option>
                  <option value="3">Machine 3</option>
                  <option value="4">Machine 4</option>
                  {workerForm.machineNumber && !['', '1', '2', '3', '4'].includes(String(workerForm.machineNumber)) && (
                    <option value={workerForm.machineNumber}>Machine {workerForm.machineNumber}</option>
                  )}
                </select>
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">💵 Base Salary (₹)</label>
                <input
                  type="number"
                  name="salary"
                  className="form-control"
                  value={workerForm.salary}
                  onChange={handleWorkerFormChange}
                  placeholder="0"
                  min="0"
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">🎁 Bonus / Upad (₹)</label>
                <input
                  type="number"
                  name="bonus"
                  className="form-control"
                  value={workerForm.bonus}
                  onChange={handleWorkerFormChange}
                  placeholder="0"
                  min="0"
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">🔒 Set / Reset Password</label>
                <input
                  type="password"
                  name="password"
                  className="form-control"
                  value={workerForm.password}
                  onChange={handleWorkerFormChange}
                  placeholder="Leave empty to keep existing password"
                />
              </div>
              <div className="worker-form-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowSalaryModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  <PlusCircle size={15} /> Save Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT WORK ENTRY MODAL FOR ADMIN */}
      {editingEntry && (
        <div className="modal-overlay" onClick={() => setEditingEntry(null)}>
          <div className="modal-content" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                  ✏️ Edit Shift Entry
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Worker: <strong>{editingEntry.workerName || selectedWorkerReport?.name}</strong> • ID: <strong>{editingEntry.workerId}</strong>
                </div>
              </div>
              <button className="modal-close" onClick={() => setEditingEntry(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditEntry} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginTop: '0.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                {/* Date */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>📅 Date </label>
                  <input
                    type="date"
                    className="form-control"
                    value={editEntryForm.date}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, date: e.target.value }))}
                    required
                  />
                </div>

                {/* Shift */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>☀️ Shift </label>
                  <select
                    className="form-control"
                    value={editEntryForm.shift}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, shift: e.target.value }))}
                  >
                    <option value="day">☀️ Day Shift</option>
                    <option value="night">🌙 Night Shift</option>
                  </select>
                </div>

                {/* Machine */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>🤖 Machine Number</label>
                  <select
                    className="form-control"
                    value={editEntryForm.machineNumber || '1'}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, machineNumber: e.target.value }))}
                  >
                    <option value="1">Machine 1</option>
                    <option value="2">Machine 2</option>
                    <option value="3">Machine 3</option>
                    <option value="4">Machine 4</option>
                    {editEntryForm.machineNumber && !['1', '2', '3', '4'].includes(String(editEntryForm.machineNumber)) && (
                      <option value={editEntryForm.machineNumber}>Machine {editEntryForm.machineNumber}</option>
                    )}
                  </select>
                </div>

                {/* Design # */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>🏷️ Design Number</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editEntryForm.designNumber}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, designNumber: e.target.value }))}
                    placeholder="e.g. 1024"
                  />
                </div>

                {/* Design Stitch */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>🧵 Design Stitch</label>
                  <input
                    type="number"
                    className="form-control"
                    value={editEntryForm.designStitch}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, designStitch: e.target.value }))}
                    placeholder="0"
                  />
                </div>

                {/* Machine Stitch */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>⚙️ Machine Stitch / Meter</label>
                  <input
                    type="number"
                    className="form-control"
                    value={editEntryForm.machineStitch}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, machineStitch: e.target.value }))}
                    placeholder="0"
                  />
                </div>

                {/* Frame */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>🖼️ Frame Count</label>
                  <input
                    type="number"
                    className="form-control"
                    value={editEntryForm.frame}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, frame: e.target.value }))}
                    min="1"
                  />
                </div>

                {/* Workers on Machine (1 or 2) */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>👥 Workers on Machine</label>
                  <select
                    className="form-control"
                    value={editEntryForm.workerCount || 1}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, workerCount: Number(e.target.value) || 1 }))}
                  >
                    <option value="1">👤 1 Worker</option>
                    <option value="2">👥 2 Workers </option>
                  </select>
                </div>

                {/* Extra Bonus / Pay */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>🎁 Extra Bonus / Pay (₹)</label>
                  <input
                    type="number"
                    className="form-control"
                    value={editEntryForm.extraPay}
                    onChange={(e) => setEditEntryForm(prev => ({ ...prev, extraPay: e.target.value }))}
                    placeholder="0"
                  />
                </div>
              </div>

              {/* Photo 1: Design Proof */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>📸 Photo 1: Design / Stitch Proof</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept="image/*"
                    className="form-control"
                    onChange={(e) => handleEditEntryPhotoChange(e, 'proofImage')}
                    style={{ flex: 1, minWidth: '200px', fontSize: '0.8rem' }}
                  />
                  {editEntryForm.proofImage && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <img
                        src={editEntryForm.proofImage}
                        alt="Photo 1 preview"
                        style={{ width: '42px', height: '42px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border)' }}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditEntryForm(prev => ({ ...prev, proofImage: '' }))}
                        style={{ fontSize: '0.75rem', color: '#dc2626' }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Photo 2: Machine Meter / Stitch Proof */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>📸 Photo 2: Machine Meter / Reading Proof</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept="image/*"
                    className="form-control"
                    onChange={(e) => handleEditEntryPhotoChange(e, 'proofImage2')}
                    style={{ flex: 1, minWidth: '200px', fontSize: '0.8rem' }}
                  />
                  {editEntryForm.proofImage2 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <img
                        src={editEntryForm.proofImage2}
                        alt="Photo 2 preview"
                        style={{ width: '42px', height: '42px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border)' }}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditEntryForm(prev => ({ ...prev, proofImage2: '' }))}
                        style={{ fontSize: '0.75rem', color: '#dc2626' }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditingEntry(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  <CheckCircle2 size={14} /> Update Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMAGE PREVIEW MODAL */}
      {previewImage && (
        <ImageModal
          isOpen={!!previewImage}
          onClose={() => setPreviewImage(null)}
          imageSrc={previewImage.src}
          title={previewImage.title}
          subtitle={previewImage.subtitle}
        />
      )}
      </PullToRefresh>

      {/* MEESHO / AMAZON STYLE ADMIN BOTTOM NAVIGATION (APK ONLY) */}
      {isApkWebView() && (
        <nav className="apk-bottom-nav apk-admin-bottom-nav" aria-label="Admin Bottom Navigation">
          <button
            type="button"
            className={`apk-nav-item ${activeTab === 'all' || activeTab === 'today' ? 'active' : ''}`}
            onClick={() => {
              playTapFeedback();
              handleTabChange('all');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <Calendar size={20} />
            <span>Entries</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => {
              playTapFeedback();
              handleTabChange('reports');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <FileText size={20} />
            <span>Reports</span>
          </button>

          <button
            type="button"
            className={`apk-nav-fab ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => {
              playTapFeedback();
              handleTabChange('analytics');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Analytics"
          >
            <div className="apk-fab-circle">
              <TrendingUp size={22} color="#ffffff" />
            </div>
            <span>Analytics</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${activeTab === 'upad' ? 'active' : ''}`}
            onClick={() => {
              playTapFeedback();
              handleTabChange('upad');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <DollarSign size={20} />
            <span>Upad</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${activeTab === 'workers' ? 'active' : ''}`}
            onClick={() => {
              playTapFeedback();
              handleTabChange('workers');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <Users size={20} />
            <span>Workers</span>
          </button>
        </nav>
      )}
    </>
  );
};

export default AdminDashboard;
