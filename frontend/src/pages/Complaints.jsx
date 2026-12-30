import React, { useState, useMemo } from 'react';
import { Search, Plus, RotateCcw, Calendar, MapPin, User, Eye } from 'lucide-react';
import ComplaintTable from '../components/ComplaintTable';
import StatusBadge from '../components/StatusBadge';
import PriorityBadge from '../components/PriorityBadge';
import { LOCATION_FILTER_OPTIONS, LOCATION_SORT_OPTIONS, CUSTOM_LOCATION, locationDisplay } from '../constants/locations';
import { useAuth } from '../context/AuthContext';

export const Complaints = ({
  complaints = [],
  onOpenReportModal,
  onSelectComplaint,
  onUpdatePriority,
  onUpdateStatus
}) => {
  const { effectiveRole } = useAuth();
  const isStudentView = effectiveRole === 'student';
  const isAdminView = effectiveRole === 'admin';

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedPriority, setSelectedPriority] = useState('All');
  const [selectedLocation, setSelectedLocation] = useState('All Locations');
  const [sortBy, setSortBy] = useState('newest');

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      const displayLoc = locationDisplay(c);
      const matchSearch = [c.id, c.title, displayLoc, c.description, c.user_name || '', c.assigned_staff || '']
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchCategory = selectedCategory === 'All' || c.category === selectedCategory;
      const matchStatus = selectedStatus === 'All' || c.status === selectedStatus;
      const matchPriority = selectedPriority === 'All' || c.priority === selectedPriority;
      const matchLocation =
        selectedLocation === 'All Locations' ||
        (selectedLocation === CUSTOM_LOCATION
          ? c.location === CUSTOM_LOCATION
          : c.location === selectedLocation);

      return matchSearch && matchCategory && matchStatus && matchPriority && matchLocation;
    }).sort((a, b) => {
      if (sortBy === 'location_asc' || sortBy === 'location_desc') {
        const cmp = locationDisplay(a).localeCompare(locationDisplay(b), undefined, { sensitivity: 'base' });
        return sortBy === 'location_asc' ? cmp : -cmp;
      }
      if (sortBy === 'newest') return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      if (sortBy === 'oldest') return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      if (sortBy === 'priority_desc' || sortBy === 'priority_asc') {
        const order = { Critical: 4, High: 3, Moderate: 2, Medium: 2, Low: 1 };
        const cmp = (order[a.priority] || 0) - (order[b.priority] || 0);
        return sortBy === 'priority_desc' ? -cmp : cmp;
      }
      return 0;
    });
  }, [complaints, search, selectedCategory, selectedStatus, selectedPriority, selectedLocation, sortBy]);

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('All');
    setSelectedStatus('All');
    setSelectedPriority('All');
    setSelectedLocation('All Locations');
    setSortBy('newest');
  };

  return (
    <div className="complaints-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{isStudentView ? 'PERSONAL COMPLAINT HISTORY' : 'COMPLAINT MANAGEMENT'}</span>
          <h1>{isStudentView ? 'My Complaint History' : 'Campus Complaints Register'}</h1>
          <p>
            {isStudentView
              ? 'View your submitted complaints, Admin verification status, assigned staff, and resolution timeline.'
              : 'Verify genuine complaints, assign priority, dispatch balanced maintenance staff, and confirm resolutions.'}
          </p>
        </div>
        {(isStudentView || isAdminView) && (
          <button className="primary-button" onClick={onOpenReportModal}>
            <Plus size={16} /> Submit New Complaint
          </button>
        )}
      </div>

      {isAdminView && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {[
            { label: 'All', val: 'All' },
            { label: `Pending Verification (${complaints.filter(c => ['Submitted', 'Under Review'].includes(c.status)).length})`, val: 'Submitted' },
            { label: `Accepted / Ready to Assign (${complaints.filter(c => c.status === 'Approved').length})`, val: 'Approved' },
            { label: `Awaiting Resolution Verification (${complaints.filter(c => c.status === 'Awaiting Admin Verification').length})`, val: 'Awaiting Admin Verification' },
            { label: `Resolved (${complaints.filter(c => c.status === 'Resolved').length})`, val: 'Resolved' },
            { label: `Rejected (${complaints.filter(c => c.status === 'Rejected').length})`, val: 'Rejected' },
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              className={selectedStatus === tab.val ? 'primary-button small-btn' : 'secondary-button small-btn'}
              onClick={() => setSelectedStatus(tab.val)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="filter-toolbar panel">
        <div className="search-field">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search by ID, title, building..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label>Category:</label>
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
            <option value="All">All Categories</option>
            <option value="Waste">Waste</option>
            <option value="Furniture">Furniture</option>
            <option value="Electrical">Electrical</option>
            <option value="Plumbing">Plumbing</option>
            <option value="Infrastructure">Infrastructure</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Status:</label>
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
            <option value="All">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Approved">Accepted as Genuine</option>
            <option value="Assigned">Assigned</option>
            <option value="Not Yet Started">Not Yet Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Pending">Pending</option>
            <option value="Awaiting Admin Verification">Awaiting Admin Verification</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {!isStudentView && (
          <div className="filter-group">
            <label>Priority:</label>
            <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)}>
              <option value="All">All Priorities</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
        )}

        <div className="filter-group">
          <label>Location:</label>
          <select value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)}>
            {LOCATION_FILTER_OPTIONS.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Sort:</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            {LOCATION_SORT_OPTIONS.filter(o => o.value.startsWith('location') || o.value.startsWith('priority')).map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <button className="reset-filter-btn" onClick={resetFilters} title="Reset all filters">
          <RotateCcw size={14} /> Clear Filters
        </button>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>{isStudentView ? `My Complaints (${filteredComplaints.length})` : `Registered Complaints (${filteredComplaints.length})`}</h2>
            <p>{isStudentView ? 'Click View Timeline on any complaint to see full verification and resolution history' : 'Click View to verify genuine status, assign staff, or confirm resolution'}</p>
          </div>
        </div>

        {isStudentView ? (
          filteredComplaints.length === 0 ? (
            <div className="empty-state"><p>No complaints match your filter selection.</p></div>
          ) : (
            <div className="table-scroll">
              <table className="cc-table">
                <thead>
                  <tr>
                    <th>Complaint ID &amp; Title</th>
                    <th>Location</th>
                    <th>Submission Date</th>
                    <th>Verification Status</th>
                    <th>Assigned Staff</th>
                    <th>Current Progress</th>
                    <th>Resolution &amp; Completion</th>
                    <th>Timeline</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="complaint-title-cell">
                          <strong>{c.title}</strong>
                          <span className="complaint-id-tag">{c.id}</span>
                        </div>
                      </td>
                      <td>
                        <span className="location-cell">
                          <MapPin size={13} />
                          <span>{locationDisplay(c)}</span>
                        </span>
                      </td>
                      <td>
                        <span className="date-cell"><Calendar size={13} /> {c.date}</span>
                      </td>
                      <td>
                        <StatusBadge status={c.verification_status || 'Submitted'} />
                        {c.status === 'Rejected' && c.rejection_reason && (
                          <div style={{ fontSize: 11, color: '#dc2626', marginTop: 4 }}>
                            {c.rejection_reason}
                          </div>
                        )}
                      </td>
                      <td>
                        {c.assigned_staff ? (
                          <span className="user-cell"><User size={13} /> {c.assigned_staff}</span>
                        ) : (
                          <span style={{ color: '#64748b', fontSize: 12 }}>—</span>
                        )}
                      </td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>
                        {c.status === 'Resolved' ? (
                          <div style={{ fontSize: 12 }}>
                            <div>{c.resolution_summary || 'Resolved'}</div>
                            {c.resolved_at && (
                              <small style={{ color: '#059669' }}>
                                Completed: {new Date(c.resolved_at).toLocaleDateString()}
                              </small>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#64748b', fontSize: 12 }}>In progress</span>
                        )}
                      </td>
                      <td>
                        <button className="view-action-btn" onClick={() => onSelectComplaint(c)}>
                          <Eye size={14} /> View Timeline
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <ComplaintTable
            complaints={filteredComplaints}
            onSelectComplaint={onSelectComplaint}
            onUpdatePriority={onUpdatePriority}
            onUpdateStatus={onUpdateStatus}
          />
        )}
      </div>
    </div>
  );
};

export default Complaints;
