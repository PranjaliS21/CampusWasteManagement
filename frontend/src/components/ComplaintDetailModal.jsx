import React, { useEffect, useState } from 'react';
import {
  MapPin, Calendar, User, ShieldAlert, CheckCircle, XCircle, Sparkles, Wrench, RotateCcw, Clock, FileText
} from 'lucide-react';
import PriorityBadge from './PriorityBadge';
import StatusBadge from './StatusBadge';
import { useAuth } from '../context/AuthContext';
import { locationDisplay } from '../constants/locations';
import { complaintsApi, staffApi, resolveUploadUrl } from '../services/api';

export const ComplaintDetailModal = ({
  complaint,
  onClose,
  onReviewComplaint,
  onVerifyResolution,
  onUpdatePriority,
  onAssignStaff,
  onAutoAssign,
  availableStaff = []
}) => {
  const { effectiveRole } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [detail, setDetail] = useState(complaint);
  const [history, setHistory] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [adminRemark, setAdminRemark] = useState('');
  const [selectedPriority, setSelectedPriority] = useState(complaint?.priority || 'Moderate');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (!complaint?.id) return;
    setDetail(complaint);
    setSelectedPriority(complaint.priority || 'Moderate');
    setModalError('');
    complaintsApi.getById(complaint.id)
      .then((res) => {
        if (res?.complaint) {
          setDetail(res.complaint);
          setHistory(res.complaint.history || []);
        }
      })
      .catch(() => {});

    if (isAdmin) {
      staffApi.getRecommendations(complaint.category, complaint.priority)
        .then((res) => setRecommendations(res.recommendations || []))
        .catch(() => {});
    }
  }, [complaint?.id, complaint?.status, complaint?.priority, isAdmin]);

  if (!detail) return null;

  const isAcceptedForDispatch = ['Approved', 'Assigned', 'Not Yet Started', 'In Progress', 'Pending'].includes(detail.status);

  const handleReview = async (action) => {
    if (action === 'Reject' && !adminRemark.trim()) {
      setModalError('Please enter a rejection reason in the remark box before rejecting.');
      return;
    }
    setModalError('');
    setBusy(true);
    try {
      await onReviewComplaint(detail.id, action, adminRemark.trim(), selectedPriority);
      setAdminRemark('');
      const refreshed = await complaintsApi.getById(detail.id);
      if (refreshed?.complaint) {
        setDetail(refreshed.complaint);
        setHistory(refreshed.complaint.history || []);
      }
    } catch (err) {
      setModalError(err.response?.data?.error || 'Review action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePriorityChange = async () => {
    setModalError('');
    setBusy(true);
    try {
      await onUpdatePriority(detail.id, selectedPriority, adminRemark.trim() || 'Priority updated by Admin.');
      setAdminRemark('');
      const refreshed = await complaintsApi.getById(detail.id);
      if (refreshed?.complaint) {
        setDetail(refreshed.complaint);
        setHistory(refreshed.complaint.history || []);
      }
    } catch (err) {
      setModalError(err.response?.data?.error || 'Failed to update priority.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualAssign = async () => {
    if (!selectedStaffId) return;
    setModalError('');
    setBusy(true);
    try {
      await onAssignStaff(detail.id, selectedStaffId, adminRemark.trim());
      setSelectedStaffId('');
      setAdminRemark('');
      const refreshed = await complaintsApi.getById(detail.id);
      if (refreshed?.complaint) {
        setDetail(refreshed.complaint);
        setHistory(refreshed.complaint.history || []);
      }
    } catch (err) {
      setModalError(err.response?.data?.error || 'Assignment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoAssignClick = async () => {
    setModalError('');
    setBusy(true);
    try {
      await onAutoAssign(detail.id);
      const refreshed = await complaintsApi.getById(detail.id);
      if (refreshed?.complaint) {
        setDetail(refreshed.complaint);
        setHistory(refreshed.complaint.history || []);
      }
    } catch (err) {
      setModalError(err.response?.data?.error || 'Auto-assignment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolutionDecision = async (action) => {
    if (action === 'Reopen' && !adminRemark.trim()) {
      setModalError('Remarks are mandatory when rejecting resolution and reopening a complaint.');
      return;
    }
    setModalError('');
    setBusy(true);
    try {
      await onVerifyResolution(detail.id, action, adminRemark.trim());
      setAdminRemark('');
      const refreshed = await complaintsApi.getById(detail.id);
      if (refreshed?.complaint) {
        setDetail(refreshed.complaint);
        setHistory(refreshed.complaint.history || []);
      }
    } catch (err) {
      setModalError(err.response?.data?.error || 'Resolution verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const staffOptions = recommendations.length > 0
    ? recommendations.map((r) => ({ ...r.staff, reason: r.reason }))
    : availableStaff.map((s) => ({ ...s, reason: `${s.department} · Load: ${s.workload}` }));

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal modal-lg">
        <div className="modal-heading">
          <div>
            <div className="modal-sub-tag">COMPLAINT DOSSIER · {detail.id}</div>
            <h2>{detail.title}</h2>
          </div>
          <button className="close-button" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-grid-body">
          <div className="modal-main-col">
            <div className="detail-meta-row">
              <span className="meta-item">
                <MapPin size={15} />
                <strong>Location:</strong> {locationDisplay(detail)}
              </span>
              <span className="meta-item">
                <Calendar size={15} />
                <strong>Reported:</strong> {detail.date || 'Recent'}
              </span>
              <span className="meta-item">
                <User size={15} />
                <strong>Student:</strong> {detail.user_name || 'Campus Student'}
                {detail.user_email && isAdmin ? ` (${detail.user_email})` : ''}
              </span>
            </div>

            {detail.is_manual_address && (
              <div className="manual-address-card">
                <div className="manual-address-badge">
                  <MapPin size={13} />
                  <span>Manual Campus Address Details</span>
                </div>
                <div className="manual-address-grid">
                  <div><span className="addr-lbl">Building / Block</span><strong>{detail.address_building || '-'}</strong></div>
                  <div><span className="addr-lbl">Floor</span><strong>{detail.address_floor || '-'}</strong></div>
                  <div><span className="addr-lbl">Room</span><strong>{detail.address_room || 'N/A'}</strong></div>
                  <div><span className="addr-lbl">Landmark / Area</span><strong>{detail.address_landmark || '-'}</strong></div>
                </div>
                {detail.address_directions && (
                  <div className="manual-address-directions">
                    <span className="addr-lbl">Additional Directions</span>
                    <p>{detail.address_directions}</p>
                  </div>
                )}
              </div>
            )}

            <div className="detail-section">
              <h4>Description of Damage / Issue</h4>
              <p className="detail-desc">{detail.description}</p>
            </div>

            {detail.photo_url && (
              <div className="detail-section">
                <h4>Submitted Attachment</h4>
                {detail.photo_url.toLowerCase().endsWith('.pdf') ? (
                  <a href={resolveUploadUrl(detail.photo_url)} target="_blank" rel="noreferrer" className="secondary-button small-btn">
                    <FileText size={14} /> Open Submitted Document
                  </a>
                ) : (
                  <img
                    src={resolveUploadUrl(detail.photo_url)}
                    alt="Complaint evidence"
                    style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                )}
              </div>
            )}

            {detail.status === 'Rejected' && detail.rejection_reason && (
              <div className="login-error-banner" style={{ marginBottom: 14 }}>
                <XCircle size={16} />
                <div>
                  <strong>Complaint Rejected:</strong> {detail.rejection_reason}
                </div>
              </div>
            )}

            {(detail.resolution_summary || detail.resolution_proof_url) && (
              <div className="login-success-banner" style={{ marginBottom: 14, flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <div><strong>Resolution Summary:</strong> {detail.resolution_summary || 'Work completed.'}</div>
                {detail.resolution_proof_url && (
                  <a href={resolveUploadUrl(detail.resolution_proof_url)} target="_blank" rel="noreferrer" className="link-button">
                    View Resolution Evidence
                  </a>
                )}
              </div>
            )}

            {modalError && (
              <div className="login-error-banner" style={{ marginBottom: 12 }}>
                <ShieldAlert size={15} /> <span>{modalError}</span>
              </div>
            )}

            {isAdmin && (
              <div className="admin-actions-box">
                <h4>Admin Verification, Priority &amp; Dispatch</h4>

                <div className="admin-form-group">
                  <label>Verification Remark / Rejection Reason / Reopen Note</label>
                  <input
                    type="text"
                    value={adminRemark}
                    onChange={(e) => setAdminRemark(e.target.value)}
                    placeholder="Enter verification note, rejection reason, or reopen instructions..."
                  />
                </div>

                {/* 1. Genuine Complaint Verification */}
                <div style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6 }}>
                    1. Genuine Complaint Verification
                  </label>
                  <div className="quick-action-buttons">
                    <button type="button" className="action-btn-blue" disabled={busy} onClick={() => handleReview('Review')}>
                      Mark Under Verification
                    </button>
                    <button type="button" className="action-btn-green" disabled={busy} onClick={() => handleReview('Approve')}>
                      <CheckCircle size={15} /> Accept as Genuine
                    </button>
                    <button type="button" className="action-btn-red" disabled={busy} onClick={() => handleReview('Reject')}>
                      <XCircle size={15} /> Reject Complaint
                    </button>
                  </div>
                </div>

                {/* 2. Priority Management */}
                <div style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6 }}>
                    2. Priority Assignment
                  </label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)}>
                      <option value="High">High</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Low">Low</option>
                      <option value="Critical">Critical</option>
                    </select>
                    <button type="button" className="secondary-button small-btn" disabled={busy} onClick={handlePriorityChange}>
                      Update Priority
                    </button>
                  </div>
                </div>

                {/* 3. Balanced Staff Assignment */}
                <div className="staff-assign-inline">
                  <label>3. Fair &amp; Balanced Staff Assignment</label>
                  {!isAcceptedForDispatch ? (
                    <p className="field-hint" style={{ margin: '4px 0 0' }}>
                      Accept this complaint as genuine first before dispatching maintenance staff.
                    </p>
                  ) : (
                    <>
                      <div style={{ marginBottom: 8 }}>
                        <button
                          type="button"
                          className="primary-button small-button"
                          disabled={busy}
                          onClick={handleAutoAssignClick}
                        >
                          <Sparkles size={14} /> Auto-Assign Fairly (Balanced Workload)
                        </button>
                      </div>
                      <div className="assign-controls">
                        <select value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)}>
                          <option value="">-- Manual Override: Select Staff --</option>
                          {staffOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.reason})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="secondary-button small-btn"
                          onClick={handleManualAssign}
                          disabled={!selectedStaffId || busy}
                        >
                          <Wrench size={14} /> Assign
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* 4. Resolution Verification */}
                {detail.status === 'Awaiting Admin Verification' && (
                  <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6, color: '#047857' }}>
                      4. Resolution Verification (Staff Marked Work Completed)
                    </label>
                    <div className="quick-action-buttons">
                      <button type="button" className="action-btn-green" disabled={busy} onClick={() => handleResolutionDecision('Confirm')}>
                        <CheckCircle size={15} /> Confirm &amp; Finalize Resolution
                      </button>
                      <button type="button" className="action-btn-red" disabled={busy} onClick={() => handleResolutionDecision('Reopen')}>
                        <RotateCcw size={15} /> Reject Resolution &amp; Reopen
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Complete Status Timeline */}
            <div className="detail-section" style={{ marginTop: 18 }}>
              <h4><Clock size={14} style={{ verticalAlign: '-2px' }} /> Complete Status Timeline</h4>
              {history.length === 0 ? (
                <p className="field-hint">No status transitions recorded yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {history.map((h) => (
                    <div key={h.id} style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: 8, borderLeft: '3px solid #2563eb', fontSize: 12.5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                        <strong>{h.action}{h.new_status ? ` → ${h.new_status}` : ''}</strong>
                        <span style={{ color: '#64748b', fontSize: 11 }}>
                          {h.timestamp ? new Date(h.timestamp).toLocaleString() : ''}
                        </span>
                      </div>
                      {h.remarks && <div style={{ color: '#334155' }}>{h.remarks}</div>}
                      <div style={{ color: '#64748b', fontSize: 11 }}>By: {h.changed_by_name || 'System'}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="modal-sidebar-col">
            <div className="status-summary-card">
              <span className="summary-label">Verification Status</span>
              <StatusBadge status={detail.verification_status || 'Submitted'} />
              <div className="summary-divider"></div>
              <span className="summary-label">Current Workflow Status</span>
              <StatusBadge status={detail.status} />
              <div className="summary-divider"></div>
              <span className="summary-label">Assigned Priority</span>
              <PriorityBadge priority={detail.priority} />
            </div>

            <div className="assigned-tech-card">
              <h4>Assigned Technician</h4>
              <p>
                {detail.assigned_staff ? (
                  <span className="tech-assigned-name">
                    <User size={15} /> {detail.assigned_staff}
                  </span>
                ) : (
                  <span className="tech-unassigned">Not yet assigned</span>
                )}
              </p>
              {detail.resolved_at && (
                <div style={{ marginTop: 10, fontSize: 12, color: '#059669' }}>
                  <strong>Resolved Date:</strong><br />
                  {new Date(detail.resolved_at).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ComplaintDetailModal;
