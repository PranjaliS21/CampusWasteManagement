import React from 'react';
import {
  ClipboardList, CheckCircle2, Clock, XCircle, Plus, ArrowRight, Bell, ShieldCheck
} from 'lucide-react';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { locationDisplay } from '../constants/locations';

export const StudentDashboard = ({
  complaints = [],
  notifications = [],
  onOpenReportModal,
  onNavigate,
  onSelectComplaint,
}) => {
  const { user } = useAuth();

  // Strictly personal student counts — NO institutional analytics
  const myTotal = complaints.length;
  const underVerification = complaints.filter(c => ['Submitted', 'Under Review'].includes(c.status)).length;
  const activeAccepted = complaints.filter(c => ['Approved', 'Assigned', 'Not Yet Started', 'In Progress', 'Pending', 'Awaiting Admin Verification'].includes(c.status)).length;
  const resolvedCount = complaints.filter(c => c.status === 'Resolved').length;
  const rejectedCount = complaints.filter(c => c.status === 'Rejected').length;
  const unreadNotifs = notifications.filter(n => !n.is_read);

  return (
    <div className="dashboard-page">
      <div className="welcome-banner">
        <div className="banner-text">
          <span className="banner-tag">STUDENT GRIEVANCE PORTAL</span>
          <h2>Welcome, {user?.name || 'Student'}!</h2>
          <p>
            Report campus maintenance or waste issues, track genuine complaint verification, and follow resolution progress.
          </p>
        </div>
        <div className="banner-actions">
          <button className="primary-button light-button" onClick={onOpenReportModal}>
            <Plus size={16} /> Report a Campus Problem
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          title="My Complaints"
          value={myTotal}
          note="Submitted by your account"
          icon={ClipboardList}
          color="blue"
          onClick={() => onNavigate('Complaints')}
        />
        <StatCard
          title="Under Verification"
          value={underVerification}
          note="Awaiting Admin check"
          icon={Clock}
          color="orange"
          onClick={() => onNavigate('Complaints')}
        />
        <StatCard
          title="Accepted & Active"
          value={activeAccepted}
          note="Verified & in maintenance"
          icon={ShieldCheck}
          color="purple"
          onClick={() => onNavigate('Complaints')}
        />
        <StatCard
          title="Resolved"
          value={resolvedCount}
          note="Confirmed completed"
          icon={CheckCircle2}
          color="green"
          onClick={() => onNavigate('Complaints')}
        />
        {rejectedCount > 0 && (
          <StatCard
            title="Rejected"
            value={rejectedCount}
            note="View rejection reasons"
            icon={XCircle}
            color="red"
            onClick={() => onNavigate('Complaints')}
          />
        )}
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>My Recent Complaints &amp; Verification Status</h2>
            <p>Track whether your complaints have been verified as genuine, assigned, or resolved</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Complaints')}>
            Full Complaint History <ArrowRight size={14} />
          </button>
        </div>

        {complaints.length === 0 ? (
          <div className="empty-state">
            <p>You haven&apos;t reported any campus issues yet. Click &ldquo;Report a Campus Problem&rdquo; to submit your first complaint.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Complaint ID &amp; Title</th>
                  <th>Location</th>
                  <th>Submitted</th>
                  <th>Verification Status</th>
                  <th>Current Progress</th>
                  <th>Assigned Staff</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {complaints.slice(0, 5).map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="complaint-title-cell">
                        <strong>{c.title}</strong>
                        <span className="complaint-id-tag">{c.id}</span>
                      </div>
                    </td>
                    <td>{locationDisplay(c)}</td>
                    <td>{c.date}</td>
                    <td>
                      <StatusBadge status={c.verification_status || 'Submitted'} />
                      {c.status === 'Rejected' && c.rejection_reason && (
                        <div style={{ fontSize: 11, color: '#dc2626', marginTop: 4 }}>
                          Reason: {c.rejection_reason}
                        </div>
                      )}
                    </td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>{c.assigned_staff || 'Pending Assignment'}</td>
                    <td>
                      <button className="view-action-btn" onClick={() => onSelectComplaint(c)}>
                        Track Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Recent Resolution &amp; Status Notifications</h2>
            <p>Updates on verification, technician assignment, and final resolution</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Notifications')}>
            <Bell size={14} /> All Notifications ({unreadNotifs.length} unread)
          </button>
        </div>
        {notifications.length === 0 ? (
          <div className="empty-state"><p>No notifications yet.</p></div>
        ) : (
          <div className="notifications-list-panel">
            {notifications.slice(0, 4).map((n) => (
              <div className={`notification-item ${n.is_read ? 'read' : 'unread'}`} key={n.id}>
                <div className="notif-content-col">
                  <div className="notif-title-row">
                    <h4>{n.title}</h4>
                    <span className="notif-time">{n.created_at}</span>
                  </div>
                  <p className="notif-msg">{n.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default StudentDashboard;
