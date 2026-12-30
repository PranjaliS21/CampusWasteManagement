import React, { useState } from 'react';
import {
  Users, CheckCircle, Clock, Hammer, Plus, Mail, Phone, Edit3, History, Power, AlertCircle
} from 'lucide-react';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import PriorityBadge from '../components/PriorityBadge';
import { useAuth } from '../context/AuthContext';
import { staffApi } from '../services/api';

export const Staff = ({ staff = [], onAddStaff, onRefreshStaff }) => {
  const { effectiveRole } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [newStaff, setNewStaff] = useState({
    name: '',
    email: '',
    phone: '',
    department: 'Electrical Works',
    specialization: 'Electrical',
    skills: ['Electrical'],
    availability: 'Available',
    initial_password: ''
  });

  const [editForm, setEditForm] = useState({});

  const availableStaff = staff.filter(s => s.availability === 'Available' && s.account_status !== 'disabled');
  const busyStaff = staff.filter(s => s.availability === 'Busy');
  const allSkillTags = ['Electrical', 'Plumbing', 'Carpentry', 'Cleaning', 'Waste Management', 'General Maintenance', 'Painting'];

  const toggleSkill = (skill, isEdit = false) => {
    if (isEdit) {
      const cur = editForm.skills || [];
      setEditForm({
        ...editForm,
        skills: cur.includes(skill) ? cur.filter(s => s !== skill) : [...cur, skill]
      });
    } else {
      setNewStaff({
        ...newStaff,
        skills: newStaff.skills.includes(skill)
          ? newStaff.skills.filter(s => s !== skill)
          : [...newStaff.skills, skill]
      });
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!newStaff.name.trim() || !newStaff.email.trim()) {
      setErrorMsg('Name and institutional email are required.');
      return;
    }
    try {
      await onAddStaff(newStaff);
      setShowAddModal(false);
      setSuccessMsg(`Maintenance staff account created for ${newStaff.name} (${newStaff.email}).`);
      setNewStaff({
        name: '', email: '', phone: '', department: 'Electrical Works',
        specialization: 'Electrical', skills: ['Electrical'], availability: 'Available', initial_password: ''
      });
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not create maintenance staff account.');
    }
  };

  const openEditModal = (s) => {
    setEditingStaff(s);
    setEditForm({
      name: s.name,
      phone: s.phone || '',
      department: s.department,
      specialization: s.specialization || '',
      availability: s.availability,
      account_status: s.account_status || 'active',
      skills: s.skills || []
    });
  };

  const handleUpdateStaff = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await staffApi.update(editingStaff.id, editForm);
      setEditingStaff(null);
      setSuccessMsg(`Updated staff profile for ${editForm.name}.`);
      if (onRefreshStaff) await onRefreshStaff();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to update staff.');
    }
  };

  const handleToggleAccountStatus = async (s) => {
    const nextStatus = s.account_status === 'disabled' ? 'active' : 'disabled';
    setErrorMsg('');
    try {
      await staffApi.update(s.id, { account_status: nextStatus });
      setSuccessMsg(`${s.name} account is now ${nextStatus}.`);
      if (onRefreshStaff) await onRefreshStaff();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not change account status.');
    }
  };

  const handleViewHistory = async (s) => {
    try {
      const res = await staffApi.getHistory(s.id);
      setHistoryData(res);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not load staff maintenance history.');
    }
  };

  return (
    <div className="staff-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKFORCE &amp; STAFF ACCOUNTS</span>
          <h1>Maintenance Staff Management</h1>
          <p>Create institutional maintenance staff accounts, assign specializations, monitor H/M/L workloads, and review history.</p>
        </div>
        {isAdmin && (
          <button className="primary-button" onClick={() => setShowAddModal(true)}>
            <Plus size={16} /> Add Maintenance Staff
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="login-error-banner" style={{ marginBottom: 12 }}>
          <AlertCircle size={15} /> <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="login-success-banner" style={{ marginBottom: 12 }}>
          <CheckCircle size={15} /> <span>{successMsg}</span>
        </div>
      )}

      <div className="stats-grid">
        <StatCard title="Total Staff" value={staff.length} note="Maintenance staff accounts" icon={Users} color="blue" />
        <StatCard title="Available Now" value={availableStaff.length} note="Active & ready for dispatch" icon={CheckCircle} color="green" />
        <StatCard title="Busy on Tasks" value={busyStaff.length} note="High active load" icon={Clock} color="orange" />
        <StatCard title="Skill Disciplines" value={allSkillTags.length} note="Trade specializations" icon={Hammer} color="purple" />
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Staff Roster, Workload &amp; Account Status</h2>
            <p>Admin can create or manage Maintenance Staff accounts (cannot create Super Admin)</p>
          </div>
        </div>

        <div className="staff-cards-grid">
          {staff.map((s, idx) => {
            const pb = s.priority_breakdown || { high: 0, moderate: 0, low: 0 };
            const isDisabled = s.account_status === 'disabled';
            return (
              <div className="staff-card-modern" key={s.id || idx} style={{ opacity: isDisabled ? 0.7 : 1 }}>
                <div className="staff-top">
                  <div className={`staff-avatar-lg color-${idx % 4}`}>
                    {s.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="staff-header-text">
                    <h3>{s.name}</h3>
                    <span className="staff-dept">{s.department} · {s.specialization || 'General'}</span>
                  </div>
                  <span className={`availability-pill ${isDisabled ? 'on-leave' : s.availability.toLowerCase().replace(/\s+/g, '-')}`}>
                    {isDisabled ? 'Deactivated' : s.availability}
                  </span>
                </div>

                <div className="staff-contacts">
                  <span><Mail size={13} /> {s.email}</span>
                  {s.phone && <span><Phone size={13} /> {s.phone}</span>}
                </div>

                <div className="skills-chips">
                  {s.skills?.map(sk => (
                    <span className="skill-chip" key={sk}>{sk}</span>
                  ))}
                </div>

                <div style={{ fontSize: 12, color: '#475569', display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>Active: <strong>{s.workload}</strong> (H:{pb.high} M:{pb.moderate} L:{pb.low})</span>
                  <span>Done: <strong>{s.completed_count ?? 0}</strong> · Pending: <strong>{s.pending_count ?? 0}</strong></span>
                </div>

                {isAdmin && (
                  <div className="staff-card-footer" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 10 }}>
                    <button type="button" className="secondary-button small-btn" onClick={() => openEditModal(s)}>
                      <Edit3 size={12} /> Edit
                    </button>
                    <button type="button" className="secondary-button small-btn" onClick={() => handleViewHistory(s)}>
                      <History size={12} /> History
                    </button>
                    <button
                      type="button"
                      className={isDisabled ? 'action-btn-green' : 'action-btn-red'}
                      onClick={() => handleToggleAccountStatus(s)}
                    >
                      <Power size={12} /> {isDisabled ? 'Activate' : 'Deactivate'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Staff Modal */}
      {showAddModal && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowAddModal(false); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">MAINTENANCE STAFF ACCOUNT</span>
                <h2>Create Maintenance Staff</h2>
              </div>
              <button className="close-button" onClick={() => setShowAddModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCreate}>
              <div className="form-group">
                <label>Full Name <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Chandra"
                  value={newStaff.name}
                  onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Institutional Email <span className="req">*</span></label>
                  <input
                    type="email"
                    required
                    placeholder="staff@sode-edu.in"
                    value={newStaff.email}
                    onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 98765 00000"
                    value={newStaff.phone}
                    onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Department</label>
                  <select
                    value={newStaff.department}
                    onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}
                  >
                    <option value="Electrical Works">Electrical Works</option>
                    <option value="Plumbing Services">Plumbing Services</option>
                    <option value="Carpentry & Civil">Carpentry &amp; Civil</option>
                    <option value="Campus Sanitation">Campus Sanitation</option>
                    <option value="General Maintenance">General Maintenance</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Primary Specialization</label>
                  <input
                    type="text"
                    placeholder="e.g. High-Voltage Wiring"
                    value={newStaff.specialization}
                    onChange={(e) => setNewStaff({ ...newStaff, specialization: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Initial Password <span className="opt-tag">(Optional — or staff can use Forgot Password)</span></label>
                <input
                  type="password"
                  placeholder="Min 8 chars with letter & number"
                  value={newStaff.initial_password}
                  onChange={(e) => setNewStaff({ ...newStaff, initial_password: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Trade Skills</label>
                <div className="skill-selector-grid">
                  {allSkillTags.map(st => (
                    <button
                      type="button"
                      key={st}
                      className={`skill-select-btn ${newStaff.skills.includes(st) ? 'selected' : ''}`}
                      onClick={() => toggleSkill(st, false)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button type="submit" className="primary-button full-width">
                  Create Staff Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingStaff(null); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">{editingStaff.email}</span>
                <h2>Edit Maintenance Staff</h2>
              </div>
              <button className="close-button" onClick={() => setEditingStaff(null)}>&times;</button>
            </div>
            <form onSubmit={handleUpdateStaff}>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Full Name</label>
                  <input type="text" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input type="text" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
                </div>
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Department</label>
                  <select value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}>
                    <option value="Electrical Works">Electrical Works</option>
                    <option value="Plumbing Services">Plumbing Services</option>
                    <option value="Carpentry & Civil">Carpentry &amp; Civil</option>
                    <option value="Campus Sanitation">Campus Sanitation</option>
                    <option value="General Maintenance">General Maintenance</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Specialization</label>
                  <input type="text" value={editForm.specialization} onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })} />
                </div>
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Availability</label>
                  <select value={editForm.availability} onChange={(e) => setEditForm({ ...editForm, availability: e.target.value })}>
                    <option value="Available">Available</option>
                    <option value="Busy">Busy</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Account Status</label>
                  <select value={editForm.account_status} onChange={(e) => setEditForm({ ...editForm, account_status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="disabled">Deactivated</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Skills</label>
                <div className="skill-selector-grid">
                  {allSkillTags.map(st => (
                    <button
                      type="button"
                      key={st}
                      className={`skill-select-btn ${(editForm.skills || []).includes(st) ? 'selected' : ''}`}
                      onClick={() => toggleSkill(st, true)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" className="primary-button full-width">Save Changes</button>
            </form>
          </div>
        </div>
      )}

      {/* Staff Performance & History Modal */}
      {historyData && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setHistoryData(null); }}>
          <div className="modal modal-lg">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">STAFF PERFORMANCE &amp; HISTORY</span>
                <h2>{historyData.staff.name} — {historyData.staff.department}</h2>
              </div>
              <button className="close-button" onClick={() => setHistoryData(null)}>&times;</button>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14, fontSize: 13 }}>
              <span>Assigned: <strong>{historyData.staff.total_assigned_count}</strong></span>
              <span>Completed: <strong>{historyData.staff.completed_count}</strong></span>
              <span>Active: <strong>{historyData.staff.workload}</strong></span>
              <span>Pending: <strong>{historyData.staff.pending_count}</strong></span>
              <span>Item Cost: <strong>&#8377;{Number(historyData.total_maintenance_cost || 0).toLocaleString()}</strong></span>
            </div>
            {historyData.tasks.length === 0 ? (
              <div className="empty-state"><p>No tasks assigned to this staff member yet.</p></div>
            ) : (
              <div className="table-scroll">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Complaint</th>
                      <th>Category</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Assigned</th>
                      <th>Completed</th>
                      <th>Resolution / Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyData.tasks.map((t) => (
                      <tr key={t.id}>
                        <td><strong>{t.complaint_id}</strong> — {t.complaint_title}</td>
                        <td>{t.category}</td>
                        <td><PriorityBadge priority={t.complaint_priority} /></td>
                        <td><StatusBadge status={t.status} /></td>
                        <td>{t.assigned_date}</td>
                        <td>{t.completion_date || '—'}</td>
                        <td>{t.resolution_summary || t.work_notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Staff;
