import React from 'react';
import { ShieldCheck, Shield, Wrench, GraduationCap, LogOut, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DashboardSelection = () => {
  const { user, switchInterface, logout } = useAuth();

  const options = [
    {
      key: 'admin',
      label: 'Admin Interface',
      description: 'Verify genuine complaints, assign staff fairly, approve spare parts, view financials and analytics.',
      icon: Shield,
      color: '#4f46e5',
    },
    {
      key: 'staff',
      label: 'Maintenance Staff Interface',
      description: 'View assigned work orders, update task progress, check spare parts inventory, request purchases.',
      icon: Wrench,
      color: '#0d9488',
    },
    {
      key: 'student',
      label: 'Student Interface',
      description: 'Submit campus complaints, upload evidence, track verification and resolution notifications.',
      icon: GraduationCap,
      color: '#2563eb',
    },
    {
      key: 'super_admin',
      label: 'Super Admin Command Center',
      description: 'Full institutional visibility across Students, Admins, Staff, Inventory, Financials, and System Activity.',
      icon: ShieldCheck,
      color: '#7c3aed',
    },
  ];

  return (
    <div className="login-page-container">
      <div className="login-card panel" style={{ maxWidth: 760 }}>
        <div className="login-brand-header">
          <div className="login-brand-icon">
            <ShieldCheck size={28} />
          </div>
          <h2>Welcome, {user?.name}</h2>
          <p>Campus Waste &amp; Damage Management System — Super Admin Access</p>
        </div>

        <p className="field-hint" style={{ textAlign: 'center', marginBottom: 24 }}>
          You are signed in as <strong>Super Admin</strong>. Choose which interface to open.
          You can switch between all interfaces at any time without logging out.
        </p>

        <div className="super-admin-options">
          {options.map(({ key, label, description, icon: Icon, color }) => (
            <button
              key={key}
              type="button"
              className="super-admin-option"
              style={{ borderColor: color }}
              onClick={() => switchInterface(key)}
            >
              <div className="super-admin-option-icon" style={{ background: `${color}18`, color }}>
                <Icon size={24} />
              </div>
              <div className="super-admin-option-text">
                <strong>{label}</strong>
                <small>{description}</small>
              </div>
              <ArrowRight size={18} color={color} />
            </button>
          ))}
        </div>

        <div className="login-links-row" style={{ justifyContent: 'center', marginTop: 24 }}>
          <button type="button" className="link-button" onClick={logout}>
            <LogOut size={14} style={{ verticalAlign: '-2px' }} /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
};

export default DashboardSelection;
