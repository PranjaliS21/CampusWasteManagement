import React from 'react';
import {
  LayoutDashboard, ClipboardList, AlertCircle, Wrench, Users, Hammer,
  BarChart3, Bell, Settings, Shield, ShieldCheck, UserCheck, GraduationCap,
  Sparkles, LogOut, Package, ShoppingCart, History, DollarSign
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Sidebar = ({
  activePage, setActivePage, mobileMenu, setMobileMenu,
  openCount = 0, unreadCount = 0, onLogout,
  effectiveRole, isSuperAdmin = false, onSwitchInterface
}) => {
  const { user, role } = useAuth();
  const navRole = effectiveRole || role;

  const navigation = [
    { id: 'Overview', label: 'Overview', icon: LayoutDashboard, roles: ['admin', 'staff', 'student'] },
    { id: 'Super Admin Overview', label: 'Command Center', icon: ShieldCheck, roles: ['super_admin'] },
    { id: 'Report a Problem', label: 'Report a Problem', icon: AlertCircle, roles: ['student', 'admin'] },
    { id: 'Complaints', label: navRole === 'student' ? 'Complaint History' : 'Complaints', icon: ClipboardList, roles: ['admin', 'student'], badge: navRole === 'admin' ? openCount : undefined },
    { id: 'Maintenance Tasks', label: navRole === 'staff' ? 'My Assigned Tasks' : 'Maintenance Tasks', icon: Wrench, roles: ['admin', 'staff'] },
    { id: 'Spare Parts Inventory', label: 'Spare Parts Inventory', icon: Package, roles: ['admin', 'staff'] },
    { id: 'Purchase Requests', label: 'Purchase Requests', icon: ShoppingCart, roles: ['admin', 'staff'] },
    { id: 'Maintenance History', label: 'Maintenance History', icon: History, roles: ['staff'] },
    { id: 'Staff & Skills', label: 'Staff Management', icon: Users, roles: ['admin'] },
    { id: 'Repair & Replacement', label: 'Repair Ledger', icon: Hammer, roles: ['admin'] },
    { id: 'Financial Analysis', label: 'Financial Analysis', icon: DollarSign, roles: ['admin'] },
    { id: 'Analysis & Reports', label: 'Analytics & Reports', icon: BarChart3, roles: ['admin'] },
    { id: 'Notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'staff', 'student', 'super_admin'], badge: unreadCount },
    { id: 'Settings', label: 'Settings', icon: Settings, roles: ['admin', 'staff', 'student', 'super_admin'] },
  ];

  const filteredNav = navigation.filter(item => item.roles.includes(navRole));

  const roleMeta = {
    admin: { label: 'Campus Admin', icon: Shield, color: '#4f46e5' },
    staff: { label: 'Maintenance Staff', icon: UserCheck, color: '#0d9488' },
    student: { label: 'Campus Student', icon: GraduationCap, color: '#2563eb' },
    super_admin: { label: 'Super Admin', icon: ShieldCheck, color: '#7c3aed' }
  }[navRole] || { label: 'Campus User', icon: Shield, color: '#4f46e5' };

  const RoleIcon = roleMeta.icon;

  return (
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <div className="brand">
        <div className="brand-icon">
          <Sparkles size={22} />
        </div>
        <div>
          <h2>CampusCare</h2>
          <span>Waste &amp; Damage Management</span>
        </div>
      </div>

      <div className="role-switch-container">
        <div className="role-label">ACTIVE ROLE</div>
        <div className="role-chip">
          <RoleIcon size={14} color={roleMeta.color} />
          <span>{roleMeta.label}</span>
        </div>
        {isSuperAdmin && onSwitchInterface && (
          <div className="super-admin-switch-grid">
            <button
              className={`demo-role-card ${navRole === 'admin' ? 'active' : ''}`}
              onClick={() => onSwitchInterface('admin')}
              title="Switch to Admin Interface"
            >
              <Shield size={13} /> Admin
            </button>
            <button
              className={`demo-role-card ${navRole === 'staff' ? 'active' : ''}`}
              onClick={() => onSwitchInterface('staff')}
              title="Switch to Maintenance Staff Interface"
            >
              <UserCheck size={13} /> Staff
            </button>
            <button
              className={`demo-role-card ${navRole === 'student' ? 'active' : ''}`}
              onClick={() => onSwitchInterface('student')}
              title="Switch to Student Interface"
            >
              <GraduationCap size={13} /> Student
            </button>
            <button
              className={`demo-role-card ${navRole === 'super_admin' ? 'active' : ''}`}
              onClick={() => onSwitchInterface('super_admin')}
              title="Super Admin Command Center"
              style={{ gridColumn: '1 / -1' }}
            >
              <ShieldCheck size={13} /> Command Center
            </button>
          </div>
        )}
      </div>

      <div className="workspace-label">WORKSPACE MENU</div>
      <nav>
        {filteredNav.map(({ id, label, icon: Icon, badge }) => (
          <button
            key={id}
            className={`nav-item ${activePage === id ? 'active' : ''}`}
            onClick={() => {
              setActivePage(id);
              setMobileMenu(false);
            }}
          >
            <Icon size={18} />
            <span>{label}</span>
            {badge !== undefined && badge > 0 ? (
              <span className="nav-count">{badge}</span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button className="logout-sidebar-btn" onClick={onLogout} title="End your CampusCare session">
          <LogOut size={15} /> Logout
        </button>

        <div className="profile">
          <div className="avatar">
            {user?.name ? user.name.slice(0, 2).toUpperCase() : 'CC'}
          </div>
          <div className="profile-info">
            <strong>{user?.name || 'Campus User'}</strong>
            <span>{user?.department || roleMeta.label}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
