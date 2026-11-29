import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import WorkEntryForm from '../components/WorkEntryForm';
import WorkEntryCard from '../components/WorkEntryCard';
import ImageModal from '../components/ImageModal';
import { calculateDesignBonus } from '../utils/bonusCalculator';
import { Calendar, History, Megaphone, Home, PlusCircle, User, RefreshCw, LogOut, ChevronRight, Sparkles } from 'lucide-react';
import { API } from '../config/api';
import { isApkWebView } from '../utils/platform';
import PullToRefresh from '../components/PullToRefresh';
import { getOfflineQueue, syncOfflineQueue } from '../utils/offlineQueue';

const getIstMonthValue = (value = new Date()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value).slice(0, 7);
  } catch {
    return value.toISOString().slice(0, 7);
  }
};

/** Returns a friendly IST date string, e.g. "Monday, 2 November 2026" */
const getIstFriendlyDate = () => {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
};

/** Returns time-based greeting */
const getGreeting = () => {
  try {
    const hour = Number(
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        hour12: false
      }).format(new Date())
    );
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  } catch {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  }
};

const WorkerDashboard = () => {
  const { token, user, logout } = useAuth();
  const isApk = isApkWebView();
  const [apkTab, setApkTab] = useState('home'); // 'home' | 'today' | 'add' | 'history' | 'account'
  const [todayEntries, setTodayEntries] = useState(() => {
    try {
      const cached = localStorage.getItem('bf_worker_today');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [historyEntries, setHistoryEntries] = useState(() => {
    try {
      const cached = localStorage.getItem('bf_worker_history');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(() => {
    try {
      const hasToday = localStorage.getItem('bf_worker_today');
      const hasHistory = localStorage.getItem('bf_worker_history');
      return !hasToday && !hasHistory;
    } catch {
      return true;
    }
  });
  const [serverWaking, setServerWaking] = useState(false);
  const [frameTarget, setFrameTarget] = useState(() => {
    const saved = Number(localStorage.getItem('bf_frame_target'));
    return saved > 0 ? saved : 100;
  });
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(() => String(frameTarget));
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlineCount, setOfflineCount] = useState(() => getOfflineQueue().length);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [fullHistoryLoaded, setFullHistoryLoaded] = useState(false);
  const [loadingFullHistory, setLoadingFullHistory] = useState(false);
  const [activeTab, setActiveTab] = useState('today');
  const [entriesViewMode, setEntriesViewMode] = useState('table');
  const [reportMonth, setReportMonth] = useState(getIstMonthValue());
  const [previewImage, setPreviewImage] = useState(null);

  const saveCleanEntriesToCache = (key, entries) => {
    try {
      if (!Array.isArray(entries)) return;
      // Keep max 200 recent entries in localStorage so 6-year history never exceeds storage quota
      const toCache = entries.length > 200 ? entries.slice(0, 200) : entries;
      const lightweight = toCache.map(item => {
        if (!item) return item;
        const { proofImage, proofImage2, photo, image, ...rest } = item;
        return {
          ...rest,
          hasPhoto1: Boolean(proofImage || photo || image),
          hasPhoto2: Boolean(proofImage2)
        };
      });
      localStorage.setItem(key, JSON.stringify(lightweight));
    } catch (err) {
      console.warn('Could not save entries to worker cache:', err);
    }
  };

  const fetchTodayEntries = async () => {
    try {
      const res = await axios.get(`${API}/work/my/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = res.data || [];
      setTodayEntries(data);
      saveCleanEntriesToCache('bf_worker_today', data);
    } catch {
      if (todayEntries.length === 0) toast.error('Failed to load today\'s entries');
    }
  };

  const fetchHistory = async (limit = 150) => {
    if (limit === 'all') setLoadingFullHistory(true);
    try {
      const res = await axios.get(`${API}/work/my/history?limit=${limit}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = res.data || [];
      setHistoryEntries(data);
      saveCleanEntriesToCache('bf_worker_history', data);
      if (limit === 'all') setFullHistoryLoaded(true);
    } catch {
      if (historyEntries.length === 0) toast.error('Failed to load history');
    } finally {
      if (limit === 'all') setLoadingFullHistory(false);
    }
  };

  const runOfflineSync = async (silent = false) => {
    const queued = getOfflineQueue();
    setOfflineCount(queued.length);
    if (queued.length === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

    setSyncingOffline(true);
    try {
      const { syncedEntries, remainingCount } = await syncOfflineQueue(token);
      setOfflineCount(remainingCount);
      if (syncedEntries.length > 0) {
        const tempIds = new Set(syncedEntries.map(s => s.tempId));
        const realEntries = syncedEntries.map(s => s.entry);
        setTodayEntries(prev => {
          const filtered = prev.filter(e => !tempIds.has(e._id || e.id || e.tempId));
          const updated = [...realEntries, ...filtered];
          saveCleanEntriesToCache('bf_worker_today', updated);
          return updated;
        });
        setHistoryEntries(prev => {
          const filtered = prev.filter(e => !tempIds.has(e._id || e.id || e.tempId));
          const updated = [...realEntries, ...filtered];
          saveCleanEntriesToCache('bf_worker_history', updated);
          return updated;
        });
        toast.success(`✅ ${syncedEntries.length} offline ${syncedEntries.length === 1 ? 'entry' : 'entries'} auto-synced!`);
      } else if (!silent && remainingCount > 0) {
        toast.error('Server unreachable — offline entries will retry automatically.');
      }
    } finally {
      setSyncingOffline(false);
    }
  };

  const handlePullRefresh = async () => {
    await runOfflineSync(true);
    await Promise.all([
      fetchTodayEntries(),
      fetchHistory(fullHistoryLoaded ? 'all' : 150)
    ]);
    toast.success('Refreshed!');
  };

  useEffect(() => {
    let isMounted = true;
    const wakeTimer = setTimeout(() => {
      if (isMounted) setServerWaking(true);
    }, 2500);

    const handleOnline = () => {
      setIsOnline(true);
      runOfflineSync(true);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const init = async () => {
      try {
        await runOfflineSync(true);
        await fetchTodayEntries();
      } finally {
        clearTimeout(wakeTimer);
        if (isMounted) {
          setLoading(false);
          setServerWaking(false);
        }
      }
      fetchHistory(150);
    };
    init();

    return () => {
      isMounted = false;
      clearTimeout(wakeTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleEntryAdded = (newEntry) => {
    if (newEntry?.isOfflinePending) {
      setOfflineCount(getOfflineQueue().length);
    }
    setTodayEntries(prev => {
      const updated = [newEntry, ...prev.filter(e => (e._id || e.id) !== (newEntry._id || newEntry.id))];
      saveCleanEntriesToCache('bf_worker_today', updated);
      return updated;
    });
    setHistoryEntries(prev => {
      const updated = [newEntry, ...prev.filter(e => (e._id || e.id) !== (newEntry._id || newEntry.id))];
      saveCleanEntriesToCache('bf_worker_history', updated);
      return updated;
    });
  };

  // Filter history entries by selected month
  const filteredHistory = useMemo(() => {
    if (!reportMonth) return historyEntries;
    return historyEntries.filter(e => e.date && e.date.startsWith(reportMonth));
  }, [historyEntries, reportMonth]);

  // Calculate total bonus for filtered history entries
  const totalHistoryBonus = useMemo(() => {
    return filteredHistory.reduce((sum, e) => {
      return sum + calculateDesignBonus({
        designStitch: e.designStitch,
        machineStitch: e.machineStitch,
        frame: e.frame,
        workerCount: e.workerCount
      }) + (Number(e.extraPay) || 0);
    }, 0);
  }, [filteredHistory]);

  // Quick stats — this month bonus
  const currentMonthBonus = useMemo(() => {
    const thisMonth = getIstMonthValue();
    return historyEntries
      .filter(e => e.date && e.date.startsWith(thisMonth))
      .reduce((sum, e) => {
        return sum + calculateDesignBonus({
          designStitch: e.designStitch,
          machineStitch: e.machineStitch,
          frame: e.frame,
          workerCount: e.workerCount
        }) + (Number(e.extraPay) || 0);
      }, 0);
  }, [historyEntries]);

  // Quick stats — this month frames & today frames
  const currentMonthFrames = useMemo(() => {
    const thisMonth = getIstMonthValue();
    return historyEntries
      .filter(e => e.date && e.date.startsWith(thisMonth))
      .reduce((sum, e) => sum + (Number(e.frame) || 0), 0);
  }, [historyEntries]);

  const todayFrames = useMemo(() => {
    return todayEntries.reduce((sum, e) => sum + (Number(e.frame) || 0), 0);
  }, [todayEntries]);

  const workerName = user?.name || user?.username || 'Worker';
  const machineNo = user?.machineNumber || '—';

  const handleApkTabChange = (nextTab) => {
    setApkTab(nextTab);
    if (nextTab === 'history' && !fullHistoryLoaded && !loadingFullHistory) {
      fetchHistory('all');
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (isApk) {
    return (
      <>
        <Navbar />
        <PullToRefresh onRefresh={handlePullRefresh}>
        <div className="dashboard mobile-app-container apk-shell-container">
          {(!isOnline || offlineCount > 0) && (
            <div
              className="server-waking-banner"
              style={{
                background: !isOnline ? '#fef2f2' : '#eef2ff',
                borderColor: !isOnline ? '#fecaca' : '#c7d2fe',
                color: !isOnline ? '#991b1b' : '#312e81',
                justifyContent: 'space-between'
              }}
            >
              <span>
                {!isOnline
                  ? `📴 Offline Mode — ${offlineCount} pending ${offlineCount === 1 ? 'entry' : 'entries'} saved locally`
                  : `🔄 ${offlineCount} offline ${offlineCount === 1 ? 'entry' : 'entries'} ready to sync`}
              </span>
              {isOnline && offlineCount > 0 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={syncingOffline}
                  onClick={() => runOfflineSync(false)}
                  style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem' }}
                >
                  {syncingOffline ? 'Syncing...' : 'Sync Now'}
                </button>
              )}
            </div>
          )}
          {serverWaking && (
            <div className="server-waking-banner">
              <div className="server-waking-spinner" />
              <span>⚡ Server is starting up… first load may take a few seconds.</span>
            </div>
          )}

          {apkTab === 'home' && (
            <div className="apk-page-fade">
              {/* Meesho/Amazon Style Hero Banner */}
              <div className="worker-hero-banner apk-hero-banner">
                <div className="worker-hero-greeting">
                  {getGreeting()}, {workerName}! <span className="wave">👋</span>
                </div>
                <div className="worker-hero-date">📅 {getIstFriendlyDate()}</div>
                <div className="apk-hero-cta-row">
                  <button
                    type="button"
                    className="apk-hero-cta-btn"
                    onClick={() => handleApkTabChange('add')}
                  >
                    <PlusCircle size={16} />
                    <span>Add Today's Work</span>
                  </button>
                  <button
                    type="button"
                    className="apk-hero-refresh-btn"
                    onClick={() => {
                      fetchTodayEntries();
                      fetchHistory(fullHistoryLoaded ? 'all' : 150);
                      toast.success('Synced latest entries!');
                    }}
                    aria-label="Refresh"
                  >
                    <RefreshCw size={16} />
                  </button>
                </div>
              </div>

              {/* 3 Quick Stats */}
              <div className="worker-quick-stats">
                <div className="worker-stat-mini" onClick={() => handleApkTabChange('today')}>
                  <span className="worker-stat-mini-icon">📋</span>
                  <span className="worker-stat-mini-value">{todayEntries.length}</span>
                  <span className="worker-stat-mini-label">Today</span>
                </div>
                <div className="worker-stat-mini" onClick={() => handleApkTabChange('history')}>
                  <span className="worker-stat-mini-icon">💰</span>
                  <span className="worker-stat-mini-value" style={{ color: '#059669' }}>
                    ₹{currentMonthBonus.toLocaleString('en-IN')}
                  </span>
                  <span className="worker-stat-mini-label">Month Bonus</span>
                </div>
                <div className="worker-stat-mini" onClick={() => handleApkTabChange('history')}>
                  <span className="worker-stat-mini-icon">📊</span>
                  <span className="worker-stat-mini-value">{historyEntries.length}</span>
                  <span className="worker-stat-mini-label">Shifts</span>
                </div>
              </div>

              {/* Monthly Frame Target Progress Bar (Editable) */}
              {(() => {
                const target = frameTarget > 0 ? frameTarget : 100;
                const pct = Math.min(100, Math.round((currentMonthFrames / target) * 100));
                return (
                  <div className="apk-target-card">
                    <div className="apk-target-top">
                      <span>🎯 Frame Target (Today: {todayFrames})</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <strong>{currentMonthFrames.toLocaleString('en-IN')} / {target} ({pct}%)</strong>
                        <button
                          type="button"
                          onClick={() => {
                            setTargetInput(String(target));
                            setEditingTarget(prev => !prev);
                          }}
                          style={{
                            border: '1px solid #cbd5e1',
                            background: '#f8fafc',
                            color: '#4338ca',
                            borderRadius: '6px',
                            padding: '2px 7px',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                        >
                          {editingTarget ? 'Close' : '✏️ Set'}
                        </button>
                      </div>
                    </div>
                    <div className="apk-target-track">
                      <div className="apk-target-fill" style={{ width: `${pct}%` }} />
                    </div>
                    {editingTarget && (
                      <div style={{ marginTop: '0.6rem', paddingTop: '0.55rem', borderTop: '1px dashed #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="1"
                            className="form-control"
                            value={targetInput}
                            onChange={(e) => setTargetInput(e.target.value)}
                            placeholder="Enter frame target"
                            style={{ height: '36px', fontSize: '0.84rem', fontWeight: 700 }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              const val = Math.max(1, parseInt(targetInput, 10) || 100);
                              setFrameTarget(val);
                              localStorage.setItem('bf_frame_target', String(val));
                              setEditingTarget(false);
                              toast.success(`🎯 Frame target set to ${val}!`);
                            }}
                            style={{ height: '36px', padding: '0 0.85rem' }}
                          >
                            Save
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {[50, 100, 150, 200, 300, 500].map(preset => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setFrameTarget(preset);
                                setTargetInput(String(preset));
                                localStorage.setItem('bf_frame_target', String(preset));
                                setEditingTarget(false);
                                toast.success(`🎯 Frame target set to ${preset}!`);
                              }}
                              style={{
                                border: '1px solid #c7d2fe',
                                background: target === preset ? '#4338ca' : '#eef2ff',
                                color: target === preset ? '#ffffff' : '#4338ca',
                                borderRadius: '999px',
                                padding: '2px 9px',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                cursor: 'pointer'
                              }}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Meesho/Amazon Style Quick Action Tiles */}
              <div className="apk-section-heading">
                <span>Quick Actions</span>
                <Sparkles size={15} color="#7c3aed" />
              </div>
              <div className="apk-quick-grid">
                <button type="button" className="apk-action-tile tile-purple" onClick={() => handleApkTabChange('add')}>
                  <span className="apk-tile-icon">➕</span>
                  <span className="apk-tile-title">New Entry</span>
                  <span className="apk-tile-sub">Submit stitch & photo</span>
                </button>
                <button type="button" className="apk-action-tile tile-teal" onClick={() => handleApkTabChange('today')}>
                  <span className="apk-tile-icon">📅</span>
                  <span className="apk-tile-title">Today's Work</span>
                  <span className="apk-tile-sub">{todayEntries.length} entries saved</span>
                </button>
                <button type="button" className="apk-action-tile tile-amber" onClick={() => handleApkTabChange('history')}>
                  <span className="apk-tile-icon">📚</span>
                  <span className="apk-tile-title">6-Year History</span>
                  <span className="apk-tile-sub">All months & bonus</span>
                </button>
                <button type="button" className="apk-action-tile tile-pink" onClick={() => handleApkTabChange('account')}>
                  <span className="apk-tile-icon">👷</span>
                  <span className="apk-tile-title">My Account</span>
                  <span className="apk-tile-sub">ID: {user?.workerId || '-'}</span>
                </button>
              </div>

              {/* Recent Today Preview */}
              <div className="apk-section-heading" style={{ marginTop: '1rem' }}>
                <span>Today's Entries ({todayEntries.length})</span>
                <button type="button" className="apk-see-all-link" onClick={() => handleApkTabChange('today')}>
                  See All <ChevronRight size={14} />
                </button>
              </div>
              {todayEntries.length === 0 ? (
                <div className="empty-state apk-empty-card">
                  <div className="empty-state-icon">📭</div>
                  <div className="empty-state-text">No entries recorded today</div>
                  <div className="empty-state-sub">Tap "New Entry" to submit your daily stitch work.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {todayEntries.slice(0, 3).map(entry => (
                    <WorkEntryCard key={entry._id || entry.id} entry={entry} />
                  ))}
                </div>
              )}
            </div>
          )}

          {apkTab === 'add' && (
            <div className="apk-page-fade">
              <WorkEntryForm
                onEntryAdded={(newEntry) => {
                  handleEntryAdded(newEntry);
                  setApkTab('today');
                }}
              />
            </div>
          )}

          {apkTab === 'today' && (
            <div className="apk-page-fade">
              <div className="apk-section-heading">
                <span>📅 Today's Work ({todayEntries.length})</span>
                <button type="button" className="apk-see-all-link" onClick={() => handleApkTabChange('add')}>
                  + Add New
                </button>
              </div>
              {todayEntries.length === 0 ? (
                <div className="empty-state apk-empty-card">
                  <div className="empty-state-icon">📭</div>
                  <div className="empty-state-text">No entries recorded for today</div>
                  <div className="empty-state-sub">Tap "+ Add" below to submit your daily work entry.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {todayEntries.map(entry => (
                    <WorkEntryCard key={entry._id || entry.id} entry={entry} />
                  ))}
                </div>
              )}
            </div>
          )}

          {apkTab === 'history' && (
            <div className="apk-page-fade" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="apk-history-filter-card">
                <div className="apk-filter-row">
                  <span style={{ fontWeight: 800, fontSize: '0.85rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={15} color="var(--primary)" /> Month Filter
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <input
                      type="month"
                      className="form-control"
                      value={reportMonth}
                      onChange={(e) => setReportMonth(e.target.value)}
                      style={{ width: '138px', padding: '0.3rem 0.45rem', fontWeight: 700, fontSize: '0.82rem' }}
                    />
                    {reportMonth && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setReportMonth('')}
                        style={{ fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}
                      >
                        All
                      </button>
                    )}
                  </div>
                </div>
                <div className="apk-history-bonus-strip">
                  <span>Showing <strong>{filteredHistory.length}</strong> shifts{loadingFullHistory ? ' (Loading all...)' : ''}</span>
                  <span className="apk-bonus-pill">🎁 Bonus: ₹{totalHistoryBonus.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="empty-state apk-empty-card">
                  <div className="empty-state-icon">📚</div>
                  <div className="empty-state-text">No entries found for this period</div>
                  <div className="empty-state-sub">Tap "All" to view up to 6+ years of your work history.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {filteredHistory.map(entry => (
                    <WorkEntryCard key={entry._id || entry.id} entry={entry} />
                  ))}
                </div>
              )}
            </div>
          )}

          {apkTab === 'account' && (
            <div className="apk-page-fade">
              <div className="apk-account-card">
                <div className="apk-account-avatar">
                  {workerName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                </div>
                <div className="apk-account-name">{workerName}</div>
                <div className="apk-account-id">Worker ID: {user?.workerId || 'N/A'}</div>
                {machineNo !== '—' && (
                  <div className="apk-account-machine">Machine #{machineNo}</div>
                )}
              </div>

              <div className="apk-account-stats-box">
                <div className="apk-account-stat-row">
                  <span>This Month Bonus</span>
                  <strong style={{ color: '#059669' }}>₹{currentMonthBonus.toLocaleString('en-IN')}</strong>
                </div>
                <div className="apk-account-stat-row">
                  <span>Today's Entries</span>
                  <strong>{todayEntries.length}</strong>
                </div>
                <div className="apk-account-stat-row">
                  <span>Total Recorded Shifts</span>
                  <strong>{historyEntries.length}</strong>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-block touch-btn"
                style={{ marginBottom: '0.75rem' }}
                onClick={() => {
                  fetchTodayEntries();
                  fetchHistory('all');
                  toast.success('All data synced!');
                }}
              >
                <RefreshCw size={17} /> Sync All Entries
              </button>

              <button
                type="button"
                className="btn btn-danger btn-block touch-btn"
                onClick={logout}
              >
                <LogOut size={17} /> Logout
              </button>
            </div>
          )}

          {previewImage && (
            <ImageModal
              isOpen={!!previewImage}
              onClose={() => setPreviewImage(null)}
              imageSrc={previewImage.src}
              title={previewImage.title}
              subtitle={previewImage.subtitle}
            />
          )}
        </div>
        </PullToRefresh>

        {/* MEESHO / AMAZON STYLE BOTTOM NAVIGATION BAR (APK ONLY) */}
        <nav className="apk-bottom-nav" aria-label="Bottom Navigation">
          <button
            type="button"
            className={`apk-nav-item ${apkTab === 'home' ? 'active' : ''}`}
            onClick={() => handleApkTabChange('home')}
          >
            <Home size={20} />
            <span>Home</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${apkTab === 'today' ? 'active' : ''}`}
            onClick={() => handleApkTabChange('today')}
          >
            <Calendar size={20} />
            <span>Today</span>
          </button>

          <button
            type="button"
            className={`apk-nav-fab ${apkTab === 'add' ? 'active' : ''}`}
            onClick={() => handleApkTabChange('add')}
            aria-label="Add Entry"
          >
            <div className="apk-fab-circle">
              <PlusCircle size={24} color="#ffffff" />
            </div>
            <span>Add</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${apkTab === 'history' ? 'active' : ''}`}
            onClick={() => handleApkTabChange('history')}
          >
            <History size={20} />
            <span>History</span>
          </button>

          <button
            type="button"
            className={`apk-nav-item ${apkTab === 'account' ? 'active' : ''}`}
            onClick={() => handleApkTabChange('account')}
          >
            <User size={20} />
            <span>You</span>
          </button>
        </nav>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="dashboard mobile-app-container">

        {/* ── SERVER WAKING BANNER ── */}
        {serverWaking && (
          <div className="server-waking-banner">
            <div className="server-waking-spinner" />
            <span>⚡ Server is starting up… first load may take a few seconds.</span>
          </div>
        )}

        {/* ── FACTORY NOTICE ANNOUNCEMENT BANNER ── */}
        {notices.length > 0 && (
          <div
            className="alert"
            style={{
              background: notices[0].priority === 'urgent' ? 'var(--danger-bg)' : 'var(--primary-soft)',
              border: `1.5px solid ${notices[0].priority === 'urgent' ? '#fecaca' : '#c7d2fe'}`,
              borderRadius: 'var(--radius-lg)',
              padding: '1rem 1.25rem',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem'
            }}
          >
            <Megaphone size={20} color={notices[0].priority === 'urgent' ? 'var(--danger)' : 'var(--primary)'} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: notices[0].priority === 'urgent' ? 'var(--danger)' : 'var(--primary-dark)' }}>
                📢 {notices[0].title}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {notices[0].message}
              </div>
            </div>
          </div>
        )}

        {/* ── HERO WELCOME BANNER ── */}
        <div className="worker-hero-banner">
          <div className="worker-hero-greeting">
            {getGreeting()}, {workerName}! <span className="wave">👋</span>
          </div>
          <div className="worker-hero-date">📅 {getIstFriendlyDate()}</div>
        </div>

        {/* ── QUICK STATS STRIP ── */}
        <div className="worker-quick-stats">
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">📋</span>
            <span className="worker-stat-mini-value">{todayEntries.length}</span>
            <span className="worker-stat-mini-label">Today's Entries</span>
          </div>
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">💰</span>
            <span className="worker-stat-mini-value" style={{ color: '#059669' }}>
              ₹{currentMonthBonus.toLocaleString('en-IN')}
            </span>
            <span className="worker-stat-mini-label">Month Bonus</span>
          </div>
          <div className="worker-stat-mini">
            <span className="worker-stat-mini-icon">📊</span>
            <span className="worker-stat-mini-value">{historyEntries.length}</span>
            <span className="worker-stat-mini-label">Total Shifts</span>
          </div>
        </div>

        {/* ── Work Entry Form — Primary view ── */}
        <WorkEntryForm onEntryAdded={handleEntryAdded} />

        {/* ── Tabs ── */}
        <div className="tabs">
          <button
            id="tab-today"
            className={`tab ${activeTab === 'today' ? 'active' : ''}`}
            onClick={() => setActiveTab('today')}
          >
            <Calendar size={15} /> Today's Work ({todayEntries.length})
          </button>
          <button
            id="tab-history"
            className={`tab ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('history');
              if (!fullHistoryLoaded && !loadingFullHistory) {
                fetchHistory('all');
              }
            }}
          >
            <History size={15} /> Work History ({historyEntries.length}{loadingFullHistory ? '...' : ''})
          </button>
        </div>

        {/* ── Entries Content ── */}
        <div className="entries-list">
          {activeTab === 'today' ? (
            todayEntries.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">📭</div>
                  <div className="empty-state-text">No entries recorded for today</div>
                  <div className="empty-state-sub">Use the form above to add your daily work entry.</div>
                </div>
              ) : (
                todayEntries.map(entry => (
                  <WorkEntryCard key={entry._id || entry.id} entry={entry} />
                ))
              )
            ) : (
              /* WORK HISTORY TAB (WITH TABLE / CARD TOGGLE & NO EDIT BUTTON) */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2.5rem' }}>
                {/* Month Selector Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1px solid var(--border)', flexWrap: 'wrap', gap: '0.4rem' }}>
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
                        type="button"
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

                {/* View Mode & Count Toolbar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                    📋 Showing {filteredHistory.length} Shift Entries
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

                {filteredHistory.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">📚</div>
                    <div className="empty-state-text">No work entries found for this period</div>
                    <div className="empty-state-sub">Your shift records will automatically appear here.</div>
                  </div>
                ) : entriesViewMode === 'table' ? (
                  /* WORKER READ-ONLY LEDGER TABLE (NO EDIT BUTTON) */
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
                        </tr>
                      </thead>
                      <tbody>
                        {filteredHistory.map(entry => {
                          const entryBonus = calculateDesignBonus({
                            designStitch: entry.designStitch,
                            machineStitch: entry.machineStitch,
                            frame: entry.frame,
                            workerCount: entry.workerCount
                          }) + (Number(entry.extraPay) || 0);
                          const photo1 = entry.proofImage || entry.photo || entry.image || '';
                          const photo2 = entry.proofImage2 || '';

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
                                M-{entry.machineNumber || '1'}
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
                                  {photo1 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewImage({
                                          src: photo1,
                                          title: `Photo 1 - Design #${entry.designNumber || 'N/A'} Proof`,
                                          subtitle: `Date: ${entry.date || 'N/A'} • Machine #${entry.machineNumber || '1'}`
                                        })
                                      }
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

                                  {photo2 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewImage({
                                          src: photo2,
                                          title: `Photo 2 - Machine Reading Proof`,
                                          subtitle: `Date: ${entry.date || 'N/A'} • Machine #${entry.machineNumber || '1'}`
                                        })
                                      }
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

                                  {!photo1 && !photo2 && (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>No photo</span>
                                  )}
                                </div>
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
                            +₹{totalHistoryBonus.toLocaleString('en-IN')}
                          </td>
                          <td style={{ padding: '0.75rem 0.85rem' }}></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  /* WORKER CARDS VIEW */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {filteredHistory.map(entry => (
                      <WorkEntryCard key={entry._id || entry.id} entry={entry} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

        {/* IMAGE PREVIEW MODAL FOR WORKER */}
        {previewImage && (
          <ImageModal
            isOpen={!!previewImage}
            onClose={() => setPreviewImage(null)}
            imageSrc={previewImage.src}
            title={previewImage.title}
            subtitle={previewImage.subtitle}
          />
        )}
      </div>
    </>
  );
};

export default WorkerDashboard;
