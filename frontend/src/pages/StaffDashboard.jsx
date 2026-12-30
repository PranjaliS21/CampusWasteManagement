import React from 'react';
import {
  Wrench, Clock, PlayCircle, CheckCircle2, PauseCircle, Package, ShoppingCart, History, ArrowRight
} from 'lucide-react';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import PriorityBadge from '../components/PriorityBadge';
import { useAuth } from '../context/AuthContext';

export const StaffDashboard = ({
  tasks = [],
  purchaseRequests = [],
  onNavigate,
}) => {
  const { user } = useAuth();

  const notStarted = tasks.filter(t => ['Assigned', 'Not Yet Started'].includes(t.status)).length;
  const inProgress = tasks.filter(t => t.status === 'In Progress').length;
  const pending = tasks.filter(t => t.status === 'Pending').length;
  const completed = tasks.filter(t => ['Awaiting Admin Verification', 'Resolved'].includes(t.status)).length;
  const activeList = tasks.filter(t => !['Resolved', 'Cancelled'].includes(t.status));

  return (
    <div className="dashboard-page">
      <div className="welcome-banner">
        <div className="banner-text">
          <span className="banner-tag">MAINTENANCE WORKBENCH</span>
          <h2>Welcome, {user?.name || 'Maintenance Staff'}!</h2>
          <p>
            Manage your assigned campus maintenance complaints, update repair progress, check spare parts inventory, and track purchase requests.
          </p>
        </div>
        <div className="banner-actions" style={{ display: 'flex', gap: 10 }}>
          <button className="primary-button light-button" onClick={() => onNavigate('Maintenance Tasks')}>
            <Wrench size={16} /> My Assigned Tasks
          </button>
          <button className="secondary-button" onClick={() => onNavigate('Purchase Requests')}>
            <ShoppingCart size={16} /> Request Spare Parts
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Not Yet Started"
          value={notStarted}
          note="Assigned & awaiting start"
          icon={Clock}
          color="blue"
          onClick={() => onNavigate('Maintenance Tasks')}
        />
        <StatCard
          title="In Progress"
          value={inProgress}
          note="Active repair work"
          icon={PlayCircle}
          color="purple"
          onClick={() => onNavigate('Maintenance Tasks')}
        />
        <StatCard
          title="Pending"
          value={pending}
          note="Waiting on parts / access"
          icon={PauseCircle}
          color="orange"
          onClick={() => onNavigate('Maintenance Tasks')}
        />
        <StatCard
          title="Completed / Verification"
          value={completed}
          note="Awaiting Admin check or resolved"
          icon={CheckCircle2}
          color="green"
          onClick={() => onNavigate('Maintenance History')}
        />
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>My Active Assigned Complaints ({activeList.length})</h2>
            <p>Only complaints assigned specifically to you are shown here</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Maintenance Tasks')}>
            Update Work Orders <ArrowRight size={14} />
          </button>
        </div>

        {activeList.length === 0 ? (
          <div className="empty-state">
            <p>No active complaints are currently assigned to you.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Complaint &amp; Order</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Priority</th>
                  <th>Task Status</th>
                  <th>Assigned Date</th>
                </tr>
              </thead>
              <tbody>
                {activeList.slice(0, 6).map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="complaint-title-cell">
                        <strong>{t.complaint_title}</strong>
                        <span className="complaint-id-tag">{t.complaint_id} · Order #{t.id}</span>
                      </div>
                    </td>
                    <td>{t.category}</td>
                    <td>{t.location_display || t.location}</td>
                    <td><PriorityBadge priority={t.complaint_priority} /></td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{t.assigned_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <div className="panel" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('Spare Parts Inventory')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <Package size={20} color="#2563eb" />
            <strong>Spare Parts Inventory</strong>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>Check real-time stock availability, low-stock alerts, and unit costs.</p>
        </div>
        <div className="panel" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('Purchase Requests')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <ShoppingCart size={20} color="#0d9488" />
            <strong>Purchase Requests ({purchaseRequests.length})</strong>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>Request spare parts for assigned complaints and track Admin approvals.</p>
        </div>
        <div className="panel" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('Maintenance History')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <History size={20} color="#7c3aed" />
            <strong>My Maintenance History</strong>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>Review completed work, time taken, spare parts used, and costs.</p>
        </div>
      </div>
    </div>
  );
};

export default StaffDashboard;
