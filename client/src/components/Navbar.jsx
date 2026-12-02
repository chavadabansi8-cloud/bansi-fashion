import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LogOut,
  Menu,
  X,
  Calendar,
  AlertCircle,
  FileText,
  TrendingUp,
  DollarSign,
  Cpu,
  Users,
  CheckCircle2,
  Package,
  Filter
} from 'lucide-react';
import bansiLogo from '../assets/bansi fasion logo.png';
import { isApkWebView } from '../utils/platform';

const Navbar = ({
  activeTab,
  onTabChange,
  entriesCount = 0,
  pendingCount = 0,
  workersCount = 0
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleSelectTab = (tab) => {
    if (onTabChange) {
      onTabChange(tab);
    }
    setMobileMenuOpen(false);
  };

  const isApk = isApkWebView();

  if (isApk && user?.role !== 'admin') {
    return (
      <nav className="navbar apk-app-bar">
        <div className="navbar-brand">
          <img
            src={bansiLogo}
            alt="Bansi Fashion Logo"
            className="navbar-logo apk-app-logo"
          />
          <div className="navbar-brand-block">
            <span className="navbar-brand-text apk-app-title">Bansi Fashion</span>
            <span className="apk-app-subtitle">
              <span className="live-status-dot" /> {`ID: ${user?.workerId || 'Worker'}`}
            </span>
          </div>
        </div>

        <div className="apk-header-actions">
          <div className="apk-user-pill" title={user?.name}>
            <span className="apk-user-avatar-sm">{getInitials(user?.name)}</span>
            <span className="apk-user-firstname">{(user?.name || 'Worker').split(' ')[0]}</span>
          </div>
          <button
            type="button"
            className="apk-logout-icon-btn"
            onClick={handleLogout}
            aria-label="Logout"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </nav>
    );
  }

  return (
    <>
      <nav className={`navbar ${isApk ? 'apk-app-bar' : ''}`}>
        {/* Brand with Logo */}
        <div className="navbar-brand">
          <img
            src={bansiLogo}
            alt="Bansi Fashion Logo"
            className={`navbar-logo ${isApk ? 'apk-app-logo' : ''}`}
          />
          <div className="navbar-brand-block">
            <span className={`navbar-brand-text ${isApk ? 'apk-app-title' : ''}`}>Bansi Fashion</span>
            {isApk ? (
              <span className="apk-app-subtitle">
                <span className="live-status-dot" /> Admin Studio
              </span>
            ) : (
              <span className="app-subtitle-tag">Industrial Work Portal</span>
            )}
          </div>
        </div>

        {/* Right Action Block (Desktop info + Mobile Hamburger Icon ≡) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: isApk ? '0.45rem' : '0.75rem' }}>
          {/* Desktop User Info */}
          <div className="navbar-user">
            {isApk ? (
              <div className="apk-user-pill apk-admin-pill" title={user?.name}>
                <span className="apk-user-avatar-sm apk-admin-avatar-sm">{getInitials(user?.name)}</span>
                <span className="apk-user-firstname" style={{ color: '#9f1239' }}>Admin</span>
              </div>
            ) : (
              <div className="navbar-user-avatar">
                {getInitials(user?.name)}
              </div>
            )}
            <div className="navbar-user-info desktop-only-info">
              <div className="navbar-user-name">{user?.name}</div>
              <div className="navbar-user-role">
                {user?.role === 'admin' ? 'Administrator' : `ID: ${user?.workerId}`}
              </div>
            </div>
            <span className={`badge ${user?.role === 'admin' ? 'badge-admin' : 'badge-worker'} desktop-only-badge`}>
              {user?.role === 'admin' ? '👑 Admin' : '👷 Worker'}
            </span>
            <button id="logout-btn" className="btn btn-ghost btn-sm desktop-only-logout" onClick={handleLogout}>
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>

          {isApk && (
            <button
              type="button"
              className="apk-logout-icon-btn"
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          )}

          {/* Mobile Hamburger Menu Icon Button (≡) — Website only (APK uses Story Circles & Bottom Nav) */}
          {!isApk && (
            <button
              type="button"
              className="mobile-hamburger-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={24} color="#0f172a" />
            </button>
          )}
        </div>
      </nav>

      {/* FULL-SCREEN / OVERLAY MOBILE MENU DRAWER (Natural Look Minimal Aesthetic) */}
      {mobileMenuOpen && (
        <div className="mobile-overlay-menu">
          {/* Top Close Button (✕) */}
          <div className="mobile-overlay-header">
            <button
              type="button"
              className="mobile-close-btn"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
            >
              <X size={26} color="#0f172a" />
            </button>
          </div>

          {/* Centered Navigation Links List */}
          <div className="mobile-overlay-content">
            {onTabChange && (
              <div className="mobile-menu-links">
                <button
                  className={`overlay-link-btn ${activeTab === 'today' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('today')}
                >
                  <Calendar size={20} /> By Date ({entriesCount})
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'reports' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('reports')}
                >
                  <FileText size={20} /> Commission & Reports
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'analytics' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('analytics')}
                >
                  <TrendingUp size={20} /> Analytics Dashboard
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'payslips' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('payslips')}
                >
                  <FileText size={20} /> Salary Slips (PDF)
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'filters' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('filters')}
                >
                  <Filter size={20} /> Date Filters
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'upad' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('upad')}
                >
                  <DollarSign size={20} /> Upad / Advance Tracker
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'stock' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('stock')}
                >
                  <Package size={20} /> Stock & Rupees
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'hisab' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('hisab')}
                >
                  <Calendar size={20} /> 1-Year Hisab
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'workers' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('workers')}
                >
                  <Users size={20} /> Registered Workers ({workersCount})
                </button>

                <button
                  className={`overlay-link-btn ${activeTab === 'all' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('all')}
                >
                  <CheckCircle2 size={20} /> All Entries
                </button>
              </div>
            )}

            {/* Logout Footer Option */}
            <div className="mobile-menu-footer">
              <button
                className="overlay-link-btn logout-link-btn"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
              >
                <LogOut size={20} /> Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
