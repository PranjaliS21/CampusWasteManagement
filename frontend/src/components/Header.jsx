import React from 'react';
import { Menu, Bell, Search, ShieldCheck, Database, Wifi, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Header = ({
  activePage,
  mobileMenu,
  setMobileMenu,
  searchTerm,
  setSearchTerm,
  unreadCount = 0,
  onOpenNotifications,
  isLiveDatabase = false,
  onLogout
}) => {
  const { user, role } = useAuth();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="mobile-toggle"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Toggle navigation menu"
        >
          <Menu size={22} />
        </button>

        <div className="breadcrumb">
          <span>CampusCare</span>
          <span className="separator">/</span>
          <strong>{activePage}</strong>
        </div>
      </div>

      <div className="topbar-center">
        {["Complaints", "Maintenance Tasks", "Repair & Replacement"].includes(activePage) && (
          <div className="header-search">
            <Search size={16} />
            <input
              type="text"
              placeholder={`Search ${activePage.toLowerCase()}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="topbar-right">
        <div className={`db-status-pill ${isLiveDatabase ? 'live' : 'demo'}`} title={isLiveDatabase ? "Connected to backend database" : "Backend not connected"}>
          {isLiveDatabase ? <Database size={13} /> : <Wifi size={13} />}
          <span>{isLiveDatabase ? 'Database Live' : 'Offline'}</span>
        </div>

        <div className="role-tag-header">
          <ShieldCheck size={14} />
          <span>{role.toUpperCase()}</span>
        </div>

        <button
          className="icon-button notification-btn"
          aria-label="Notifications"
          onClick={onOpenNotifications}
        >
          <Bell size={19} />
          {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
        </button>

        <div className="user-profile-menu">
          <div className="avatar top-avatar">
            {user?.name ? user.name.slice(0, 2).toUpperCase() : "CC"}
          </div>
          <div className="header-user-text">
            <strong>{user?.name || "Campus User"}</strong>
            <span>{user?.email || ""}</span>
          </div>
          <button
            className="icon-button logout-btn"
            onClick={onLogout}
            title="Log out of CampusCare"
            aria-label="Log out"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;

