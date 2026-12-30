import React, { useEffect, useState } from 'react';
import {
  ShieldCheck, Users, ClipboardList, Package, ShoppingCart, Activity,
  Shield, Wrench, GraduationCap, DollarSign
} from 'lucide-react';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { authApi, analyticsApi, inventoryApi, purchaseRequestsApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const SuperAdminOverview = ({ complaints = [], staff = [], analyticsData = {} }) => {
  const { switchInterface } = useAuth();
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [activity, setActivity] = useState({ complaint_events: [], inventory_events: [], purchase_events: [] });
  const [inventorySummary, setInventorySummary] = useState({});
  const [prList, setPrList] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  const loadSuperAdminData = async () => {
    try {
      const [uRes, actRes, invRes, prRes] = await Promise.all([
        authApi.listUsers(roleFilter),
        analyticsApi.getActivity(),
        inventoryApi.list(),
        purchaseRequestsApi.list()
      ]);
      setUsers(uRes.users || []);
      setActivity(actRes || {});
      setInventorySummary(invRes.summary || {});
      setPrList(prRes.purchase_requests || []);
    } catch (err) {
      console.error('Failed to load Super Admin overview:', err);
    }
  };

  useEffect(() => {
    loadSuperAdminData();
  }, [roleFilter]);

  const handleToggleUserStatus = async (u) => {
    const next = u.account_status === 'active' ? 'disabled' : 'active';
    await authApi.updateUserStatus(u.id, next);
    setStatusMsg(`Updated ${u.email} to ${next}.`);
    await loadSuperAdminData();
  };

  const handleChangeRole = async (u, nextRole) => {
    await authApi.updateUserRole(u.id, nextRole);
    setStatusMsg(`Updated ${u.email} role to ${nextRole}.`);
    await loadSuperAdminData();
  };

  return (
    <div className="super-admin-overview-page">
      <div className="welcome-banner">
        <div className="banner-text">
          <span className="banner-tag">SUPER ADMIN COMMAND CENTER</span>
          <h2>Institutional Oversight &amp; Role Governance</h2>
          <p>
            Complete visibility across Students, Admins, Maintenance Staff, Complaints, Inventory, Purchase Requests, Financials, and System Activity.
          </p>
        </div>
        <div className="banner-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="primary-button light-button" onClick={() => switchInterface('admin')}>
            <Shield size={15} /> Open Admin View
          </button>
          <button className="secondary-button" onClick={() => switchInterface('staff')}>
            <Wrench size={15} /> Open Staff View
          </button>
          <button className="secondary-button" onClick={() => switchInterface('student')}>
            <GraduationCap size={15} /> Open Student View
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="login-success-banner" style={{ marginBottom: 12 }}>
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="stats-grid">
        <StatCard title="Registered Accounts" value={users.length} note="Students, Staff, Admins" icon={Users} color="blue" />
        <StatCard title="Total Complaints" value={complaints.length} note="Across institution" icon={ClipboardList} color="purple" />
        <StatCard title="Maintenance Staff" value={staff.length} note="Active technical roster" icon={Wrench} color="orange" />
        <StatCard title="Inventory Items" value={inventorySummary.total_parts ?? 0} note={`Value: ₹${Number(inventorySummary.total_inventory_value || 0).toLocaleString()}`} icon={Package} color="green" />
        <StatCard title="Purchase Requests" value={prList.length} note="Total procurement records" icon={ShoppingCart} color="blue" />
        <StatCard title="Actual Expenditure" value={`₹${Number(analyticsData.total_maintenance_expenditure || 0).toLocaleString()}`} note="Verified maintenance spend" icon={DollarSign} color="green" />
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>All System Accounts ({users.length})</h2>
            <p>Only Super Admin can manage privileged account roles and system-wide account status</p>
          </div>
          <div className="filter-group">
            <label>Filter Role:</label>
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="all">All Roles</option>
              <option value="student">Students</option>
              <option value="staff">Maintenance Staff</option>
              <option value="admin">Admins</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table className="cc-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Auth Provider</th>
                <th>Department</th>
                <th>Status</th>
                <th>Super Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td>{u.email}</td>
                  <td><span className="category-tag">{u.role}</span></td>
                  <td>{u.auth_provider || 'local'}</td>
                  <td>{u.department || '—'}</td>
                  <td><StatusBadge status={u.account_status === 'active' ? 'Approved' : 'Rejected'} /></td>
                  <td>
                    {u.role === 'super_admin' ? (
                      <span style={{ fontSize: 12, color: '#64748b' }}>Protected Super Admin</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <select
                          value={u.role}
                          onChange={(e) => handleChangeRole(u, e.target.value)}
                          aria-label={`Role for ${u.email}`}
                        >
                          <option value="student">student</option>
                          <option value="staff">staff</option>
                          <option value="admin">admin</option>
                        </select>
                        <button
                          type="button"
                          className={u.account_status === 'active' ? 'action-btn-red' : 'action-btn-green'}
                          onClick={() => handleToggleUserStatus(u)}
                        >
                          {u.account_status === 'active' ? 'Disable' : 'Activate'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2><Activity size={16} style={{ verticalAlign: '-2px' }} /> Recent System Activity Audit Log</h2>
            <p>Latest complaint lifecycle actions and inventory audit events</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="cc-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Reference</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Remarks</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {(activity.complaint_events || []).slice(0, 12).map((ev) => (
                <tr key={`c-${ev.id}`}>
                  <td><span className="category-tag">Complaint</span></td>
                  <td><strong>{ev.complaint_id}</strong></td>
                  <td>{ev.action}{ev.new_status ? ` → ${ev.new_status}` : ''}</td>
                  <td>{ev.changed_by_name}</td>
                  <td>{ev.remarks || '—'}</td>
                  <td>{ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}</td>
                </tr>
              ))}
              {(activity.inventory_events || []).slice(0, 8).map((ev) => (
                <tr key={`i-${ev.id}`}>
                  <td><span className="category-tag">Inventory</span></td>
                  <td><strong>{ev.part_code}</strong></td>
                  <td>{ev.transaction_type} ({ev.quantity_change >= 0 ? `+${ev.quantity_change}` : ev.quantity_change})</td>
                  <td>{ev.performed_by}</td>
                  <td>{ev.remarks || '—'}</td>
                  <td>{ev.created_at ? new Date(ev.created_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default SuperAdminOverview;
