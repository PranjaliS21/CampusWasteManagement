import React from 'react';
import { MapPin, Calendar, User, Eye } from 'lucide-react';
import PriorityBadge from './PriorityBadge';
import StatusBadge from './StatusBadge';
import { useAuth } from '../context/AuthContext';
import { locationDisplay } from '../constants/locations';

export const ComplaintTable = ({
  complaints = [],
  onSelectComplaint,
  onUpdatePriority,
  onUpdateStatus,
  emptyMessage = "No complaints found matching the criteria."
}) => {
  const { effectiveRole } = useAuth();
  const isAdmin = effectiveRole === 'admin';
  const isStaff = effectiveRole === 'staff';

  if (!complaints.length) {
    return (
      <div className="empty-state">
        <p>{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table className="cc-table">
        <thead>
          <tr>
            <th>Complaint ID & Title</th>
            <th>Category</th>
            <th>Location</th>
            <th>Reported By</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Reported Date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {complaints.map((c) => (
            <tr key={c.id}>
              <td>
                <div className="complaint-title-cell">
                  <strong>{c.title}</strong>
                  <span className="complaint-id-tag">{c.id}</span>
                </div>
              </td>
              <td>
                <span className="category-tag">{c.category}</span>
              </td>
              <td>
                <span className="location-cell">
                  <MapPin size={13} />
                  <span>{locationDisplay(c)}</span>
                  {c.is_manual_address && (
                    <span className="manual-address-pill" title="Manually Entered Campus Address">
                      Manual
                    </span>
                  )}
                </span>
              </td>
              <td>
                <span className="user-cell">
                  <User size={13} />
                  <span>{c.user_name || "Campus User"}</span>
                </span>
              </td>
              <td>
                {isAdmin ? (
                  <select
                    className={`priority-select priority-${(c.priority || 'moderate').toLowerCase() === 'moderate' ? 'medium' : (c.priority || 'medium').toLowerCase()}`}
                    value={c.priority}
                    onChange={(e) => onUpdatePriority && onUpdatePriority(c.id, e.target.value)}
                    aria-label={`Change priority for ${c.id}`}
                  >
                    <option value="Low">Low</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                ) : (
                  <PriorityBadge priority={c.priority} />
                )}
              </td>
              <td>
                {isAdmin || isStaff ? (
                  <select
                    className="status-select"
                    value={c.status}
                    onChange={(e) => onUpdateStatus && onUpdateStatus(c.id, e.target.value)}
                    aria-label={`Change status for ${c.id}`}
                  >
                    <option value="Submitted">Submitted</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Approved">Approved</option>
                    <option value="Assigned">Assigned</option>
                    <option value="Not Yet Started">Not Yet Started</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Pending">Pending</option>
                    <option value="Awaiting Admin Verification">Awaiting Admin Verification</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                ) : (
                  <StatusBadge status={c.status} />
                )}
              </td>
              <td>
                <span className="date-cell">
                  <Calendar size={13} />
                  <span>{c.date || (c.created_at ? new Date(c.created_at).toLocaleDateString() : 'Recent')}</span>
                </span>
              </td>
              <td>
                <button
                  className="view-action-btn"
                  onClick={() => onSelectComplaint && onSelectComplaint(c)}
                  title="View complete history & details"
                >
                  <Eye size={14} /> View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ComplaintTable;

