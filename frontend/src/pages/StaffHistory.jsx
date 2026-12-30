import React, { useState, useMemo } from 'react';
import { Search, Clock, CheckCircle2, DollarSign, Wrench } from 'lucide-react';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import PriorityBadge from '../components/PriorityBadge';

export const StaffHistory = ({ tasks = [], purchaseRequests = [] }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');

  const enriched = useMemo(() => {
    return tasks.map((t) => {
      const linkedPRs = purchaseRequests.filter((pr) => pr.complaint_id === t.complaint_id && pr.status === 'Received');
      const prCost = linkedPRs.reduce((sum, pr) => sum + Number(pr.actual_total_cost || 0), 0);
      const itemCost = (t.items || []).reduce((sum, i) => sum + Number(i.actual_cost || 0), 0);
      return {
        ...t,
        associated_cost: Math.round((itemCost + prCost) * 100) / 100,
        parts_summary: [
          ...(t.items || []).map((i) => `${i.item_name} (${i.quantity})`),
          ...linkedPRs.map((pr) => `${pr.part_name} (${pr.approved_quantity || pr.quantity_requested})`)
        ]
      };
    });
  }, [tasks, purchaseRequests]);

  const filtered = useMemo(() => {
    return enriched.filter((t) => {
      const hay = `${t.complaint_id} ${t.complaint_title} ${t.location_display || t.location} ${t.resolution_summary || ''}`.toLowerCase();
      if (search && !hay.includes(search.toLowerCase())) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.assigned_date || 0) - new Date(b.assigned_date || 0);
      if (sortBy === 'cost_desc') return b.associated_cost - a.associated_cost;
      return new Date(b.assigned_date || 0) - new Date(a.assigned_date || 0);
    });
  }, [enriched, search, statusFilter, categoryFilter, sortBy]);

  const completedCount = enriched.filter((t) => t.status === 'Resolved').length;
  const inProgressCount = enriched.filter((t) => t.status === 'In Progress').length;
  const totalHours = enriched.reduce((sum, t) => sum + Number(t.time_taken_hours || 0), 0);
  const totalCost = enriched.reduce((sum, t) => sum + t.associated_cost, 0);

  return (
    <div className="staff-history-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">MAINTENANCE LOGBOOK</span>
          <h1>My Maintenance History</h1>
          <p>Complete history of complaints assigned to you, resolutions, time taken, spare parts used, and associated costs.</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard title="Total Assigned" value={enriched.length} note="All time work orders" icon={Wrench} color="blue" />
        <StatCard title="Confirmed Completed" value={completedCount} note="Admin-verified resolutions" icon={CheckCircle2} color="green" />
        <StatCard title="Hours Logged" value={`${totalHours.toFixed(1)} hrs`} note={`${inProgressCount} currently active`} icon={Clock} color="purple" />
        <StatCard title="Associated Cost" value={`₹${totalCost.toLocaleString()}`} note="Parts & repair actuals" icon={DollarSign} color="orange" />
      </div>

      <div className="filter-toolbar panel">
        <div className="search-field">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search complaint ID, title, resolution..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-group">
          <label>Status:</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="All">All</option>
            <option value="Not Yet Started">Not Yet Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Pending">Pending</option>
            <option value="Awaiting Admin Verification">Awaiting Admin Verification</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
        <div className="filter-group">
          <label>Category:</label>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="All">All</option>
            <option value="Electrical">Electrical</option>
            <option value="Plumbing">Plumbing</option>
            <option value="Furniture">Furniture</option>
            <option value="Waste">Waste</option>
            <option value="Infrastructure">Infrastructure</option>
          </select>
        </div>
        <div className="filter-group">
          <label>Sort:</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="cost_desc">Highest Cost First</option>
          </select>
        </div>
      </div>

      <div className="panel">
        {filtered.length === 0 ? (
          <div className="empty-state"><p>No maintenance history records match your filters.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Complaint &amp; Order</th>
                  <th>Category / Location</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Resolution / Notes</th>
                  <th>Time Taken</th>
                  <th>Spare Parts Used</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.complaint_title}</strong>
                      <div className="complaint-id-tag">{t.complaint_id} · #{t.id}</div>
                    </td>
                    <td>
                      <div>{t.category}</div>
                      <small style={{ color: '#64748b' }}>{t.location_display || t.location}</small>
                    </td>
                    <td><PriorityBadge priority={t.complaint_priority} /></td>
                    <td><StatusBadge status={t.status} /></td>
                    <td style={{ maxWidth: 260, fontSize: 12.5 }}>
                      {t.resolution_summary || t.work_notes || t.pending_reason || '—'}
                    </td>
                    <td>{t.time_taken_hours != null ? `${t.time_taken_hours} hrs` : '—'}</td>
                    <td style={{ fontSize: 12 }}>
                      {t.parts_summary.length ? t.parts_summary.join(', ') : 'None'}
                    </td>
                    <td><strong>&#8377;{t.associated_cost.toLocaleString()}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default StaffHistory;
