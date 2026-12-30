import React, { useState } from 'react';
import {
  MapPin, CheckCircle, Plus, Calendar, User, Upload, FileText, ShoppingCart, Clock
} from 'lucide-react';
import PriorityBadge from '../components/PriorityBadge';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { uploadsApi, resolveUploadUrl } from '../services/api';

export const MaintenanceTasks = ({
  tasks = [],
  onUpdateTaskStatus,
  onAddItemToTask,
  onNavigate
}) => {
  const { effectiveRole } = useAuth();
  const [statusFilter, setStatusFilter] = useState('All');

  // Record Item Modal
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [showItemModal, setShowItemModal] = useState(false);
  const [itemForm, setItemForm] = useState({
    item_name: '',
    quantity: 1,
    action: 'Repaired',
    estimated_cost: 0,
    actual_cost: 0,
    remarks: ''
  });

  // Rich Status Update Modal
  const [statusModalTask, setStatusModalTask] = useState(null);
  const [statusForm, setStatusForm] = useState({
    status: 'In Progress',
    work_notes: '',
    pending_reason: '',
    required_materials: '',
    resolution_summary: '',
    time_taken_hours: '',
    proof_url: ''
  });
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingStatus, setSubmittingStatus] = useState(false);

  const filteredTasks = tasks.filter(t => {
    if (statusFilter === 'All') return true;
    if (statusFilter === 'Not Yet Started') return ['Not Yet Started', 'Assigned'].includes(t.status);
    return t.status === statusFilter;
  });

  const handleOpenAddItem = (taskId) => {
    setActiveTaskId(taskId);
    setShowItemModal(true);
  };

  const handleOpenStatusModal = (task, targetStatus) => {
    setStatusModalTask(task);
    setStatusForm({
      status: targetStatus,
      work_notes: task.work_notes || '',
      pending_reason: task.pending_reason || '',
      required_materials: task.required_materials || '',
      resolution_summary: task.resolution_summary || '',
      time_taken_hours: task.time_taken_hours ?? '',
      proof_url: task.proof_url || ''
    });
  };

  const handleProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const res = await uploadsApi.upload(file);
      setStatusForm((prev) => ({ ...prev, proof_url: res.url }));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to upload supporting evidence.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!statusModalTask || submittingStatus) return;
    if (statusForm.status === 'Pending' && !statusForm.pending_reason.trim()) {
      alert('Please specify a reason for setting the complaint to Pending.');
      return;
    }
    if (statusForm.status === 'Resolved' && !statusForm.resolution_summary.trim() && !statusForm.work_notes.trim()) {
      alert('Please describe the work performed / resolution summary before marking completed.');
      return;
    }

    setSubmittingStatus(true);
    try {
      await onUpdateTaskStatus(statusModalTask.id, {
        status: statusForm.status,
        work_notes: statusForm.work_notes.trim(),
        pending_reason: statusForm.pending_reason.trim(),
        required_materials: statusForm.required_materials.trim(),
        resolution_summary: statusForm.resolution_summary.trim(),
        time_taken_hours: statusForm.time_taken_hours === '' ? null : parseFloat(statusForm.time_taken_hours),
        proof_url: statusForm.proof_url || null
      });
      setStatusModalTask(null);
    } finally {
      setSubmittingStatus(false);
    }
  };

  const handleItemSubmit = async (e) => {
    e.preventDefault();
    if (!itemForm.item_name.trim() || itemForm.quantity < 1) {
      alert('Please enter a valid item name and positive quantity.');
      return;
    }
    if (onAddItemToTask && activeTaskId) {
      await onAddItemToTask(activeTaskId, {
        ...itemForm,
        completion_date: new Date().toISOString().split('T')[0]
      });
      setShowItemModal(false);
      setItemForm({
        item_name: '',
        quantity: 1,
        action: 'Repaired',
        estimated_cost: 0,
        actual_cost: 0,
        remarks: ''
      });
    }
  };

  return (
    <div className="tasks-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORK ORDER DISPATCH</span>
          <h1>{effectiveRole === 'staff' ? 'My Assigned Maintenance Tasks' : 'Maintenance Tasks & Work Orders'}</h1>
          <p>
            {effectiveRole === 'staff'
              ? 'Update progress on complaints assigned to you. Marking work completed sends it to Admin for final verification.'
              : 'Supervise active work assignments, technician job progress, and repair items.'}
          </p>
        </div>
        {effectiveRole === 'staff' && onNavigate && (
          <button className="secondary-button" onClick={() => onNavigate('Purchase Requests')}>
            <ShoppingCart size={15} /> Request Spare Parts
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {['All', 'Not Yet Started', 'In Progress', 'Pending', 'Awaiting Admin Verification', 'Resolved'].map((st) => (
          <button
            key={st}
            type="button"
            className={statusFilter === st ? 'primary-button small-btn' : 'secondary-button small-btn'}
            onClick={() => setStatusFilter(st)}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="task-cards-list">
        {filteredTasks.length === 0 ? (
          <div className="panel empty-state">
            <p>No maintenance tasks match the selected status.</p>
          </div>
        ) : (
          filteredTasks.map((task) => (
            <div className="panel task-card-full" key={task.id}>
              <div className="task-header-row">
                <div className="task-title-group">
                  <div className="task-badge-id">ORDER #{task.id}</div>
                  <h3>{task.complaint_title}</h3>
                  <span className="complaint-ref">Complaint: {task.complaint_id}</span>
                  <PriorityBadge priority={task.complaint_priority} />
                </div>
                <div className="task-status-group">
                  <StatusBadge status={task.status} />
                </div>
              </div>

              {task.complaint_description && (
                <p style={{ margin: '8px 0 12px', color: '#475569', fontSize: 13.5 }}>
                  {task.complaint_description}
                </p>
              )}

              <div className="task-meta-row">
                <span><MapPin size={14} /> {task.location_display || task.location}</span>
                <span><User size={14} /> Assigned Tech: <b>{task.staff_name}</b></span>
                <span><Calendar size={14} /> Assigned: {task.assigned_date}</span>
                {task.time_taken_hours != null && <span><Clock size={14} /> Time: {task.time_taken_hours} hrs</span>}
                {task.completion_date && <span><CheckCircle size={14} /> Done: {task.completion_date}</span>}
              </div>

              {(task.pending_reason || task.required_materials || task.work_notes || task.resolution_summary) && (
                <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginTop: 10, fontSize: 13 }}>
                  {task.work_notes && <div><strong>Work Notes:</strong> {task.work_notes}</div>}
                  {task.pending_reason && <div style={{ color: '#b45309', marginTop: 4 }}><strong>Pending Reason:</strong> {task.pending_reason}</div>}
                  {task.required_materials && <div style={{ marginTop: 4 }}><strong>Required Materials:</strong> {task.required_materials}</div>}
                  {task.resolution_summary && <div style={{ color: '#047857', marginTop: 4 }}><strong>Resolution Summary:</strong> {task.resolution_summary}</div>}
                  {task.proof_url && (
                    <div style={{ marginTop: 8 }}>
                      <a href={resolveUploadUrl(task.proof_url)} target="_blank" rel="noreferrer" className="link-button">
                        View Uploaded Evidence
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Items Section */}
              <div className="task-items-section">
                <div className="items-header">
                  <h4>Repair &amp; Maintenance Items Used ({task.items?.length || 0})</h4>
                  {(effectiveRole === 'staff' || effectiveRole === 'admin') && (
                    <button
                      className="secondary-button small-btn"
                      onClick={() => handleOpenAddItem(task.id)}
                    >
                      <Plus size={14} /> Record Used Item
                    </button>
                  )}
                </div>

                {task.items && task.items.length > 0 ? (
                  <div className="items-table-wrap">
                    <table className="items-table">
                      <thead>
                        <tr>
                          <th>Item Description</th>
                          <th>Qty</th>
                          <th>Action Taken</th>
                          <th>Est. Cost</th>
                          <th>Actual Cost</th>
                          <th>Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {task.items.map((item, idx) => (
                          <tr key={item.id || idx}>
                            <td><strong>{item.item_name}</strong></td>
                            <td>{item.quantity}</td>
                            <td>
                              <span className={`action-badge action-${item.action.toLowerCase()}`}>
                                {item.action}
                              </span>
                            </td>
                            <td>&#8377;{item.estimated_cost || 0}</td>
                            <td>&#8377;{item.actual_cost || 0}</td>
                            <td>{item.remarks || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="no-items-hint">
                    No repair or replacement items recorded for this task yet.
                  </div>
                )}
              </div>

              {(effectiveRole === 'staff' || effectiveRole === 'admin') && task.status !== 'Resolved' && (
                <div className="task-footer-controls">
                  <span className="status-label">Update Work Status:</span>
                  <div className="status-buttons">
                    <button
                      className={`status-pill ${['Not Yet Started', 'Assigned'].includes(task.status) ? 'active' : ''}`}
                      onClick={() => handleOpenStatusModal(task, 'Not Yet Started')}
                    >
                      Not Yet Started
                    </button>
                    <button
                      className={`status-pill in-prog ${task.status === 'In Progress' ? 'active' : ''}`}
                      onClick={() => handleOpenStatusModal(task, 'In Progress')}
                    >
                      In Progress
                    </button>
                    <button
                      className={`status-pill ${task.status === 'Pending' ? 'active' : ''}`}
                      onClick={() => handleOpenStatusModal(task, 'Pending')}
                    >
                      Pending
                    </button>
                    <button
                      className={`status-pill resolved ${task.status === 'Awaiting Admin Verification' ? 'active' : ''}`}
                      onClick={() => handleOpenStatusModal(task, 'Resolved')}
                    >
                      Work Completed (Send for Verification)
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Rich Status Update Modal */}
      {statusModalTask && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setStatusModalTask(null); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">WORK ORDER #{statusModalTask.id} · {statusModalTask.complaint_id}</span>
                <h2>Update Status &rarr; {statusForm.status === 'Resolved' ? 'Work Completed' : statusForm.status}</h2>
              </div>
              <button className="close-button" onClick={() => setStatusModalTask(null)}>&times;</button>
            </div>
            <form onSubmit={handleStatusSubmit}>
              {statusForm.status === 'Resolved' && effectiveRole === 'staff' && (
                <div className="login-success-banner" style={{ marginBottom: 12 }}>
                  <span>Submitting as completed moves <strong>{statusModalTask.complaint_id}</strong> to <strong>Awaiting Admin Verification</strong> until the Admin confirms resolution.</span>
                </div>
              )}

              <div className="form-group">
                <label>Progress Description / Work Performed</label>
                <textarea
                  rows="3"
                  placeholder="Describe diagnostics, repair work performed, or current progress..."
                  value={statusForm.work_notes}
                  onChange={(e) => setStatusForm({ ...statusForm, work_notes: e.target.value })}
                />
              </div>

              {statusForm.status === 'Pending' && (
                <div className="form-group">
                  <label>Reason for Pending Status <span className="req">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Waiting for replacement valve approval / room locked"
                    value={statusForm.pending_reason}
                    onChange={(e) => setStatusForm({ ...statusForm, pending_reason: e.target.value })}
                  />
                </div>
              )}

              <div className="form-group">
                <label>Required Materials <span className="opt-tag">(Optional)</span></label>
                <input
                  type="text"
                  placeholder="e.g. 2m 2.5sqmm copper wire, 16A MCB"
                  value={statusForm.required_materials}
                  onChange={(e) => setStatusForm({ ...statusForm, required_materials: e.target.value })}
                />
              </div>

              {statusForm.status === 'Resolved' && (
                <>
                  <div className="form-group">
                    <label>Resolution Summary <span className="req">*</span></label>
                    <textarea
                      rows="2"
                      required
                      placeholder="Summarize what was fixed/replaced and verification tests performed..."
                      value={statusForm.resolution_summary}
                      onChange={(e) => setStatusForm({ ...statusForm, resolution_summary: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Time Taken (Hours)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="e.g. 1.5"
                      value={statusForm.time_taken_hours}
                      onChange={(e) => setStatusForm({ ...statusForm, time_taken_hours: e.target.value })}
                    />
                  </div>
                </>
              )}

              <div className="form-group">
                <label>Supporting Evidence Image / Document <span className="opt-tag">(Optional)</span></label>
                <div className="file-upload-box">
                  <Upload size={18} />
                  <span>{uploadingProof ? 'Uploading...' : (statusForm.proof_url ? 'Evidence attached (click to replace)' : 'Upload repair photo or PDF')}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleProofUpload} />
                </div>
                {statusForm.proof_url && (
                  <div style={{ marginTop: 8, fontSize: 12 }}>
                    <FileText size={13} style={{ verticalAlign: '-2px' }} />{' '}
                    <a href={resolveUploadUrl(statusForm.proof_url)} target="_blank" rel="noreferrer">View attached file</a>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="submit" className="primary-button full-width" disabled={submittingStatus || uploadingProof}>
                  {submittingStatus ? 'Saving Update...' : 'Save Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Item Modal */}
      {showItemModal && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowItemModal(false); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">REPAIR RECORD</span>
                <h2>Record Maintenance Item</h2>
              </div>
              <button className="close-button" onClick={() => setShowItemModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleItemSubmit}>
              <div className="form-group">
                <label>Item Name / Material Description <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 16A Switch, Wooden Plywood 4x2ft, Pipe Valve"
                  value={itemForm.item_name}
                  onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })}
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Quantity <span className="req">*</span></label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={itemForm.quantity}
                    onChange={(e) => setItemForm({ ...itemForm, quantity: parseInt(e.target.value, 10) || 1 })}
                  />
                </div>
                <div className="form-group">
                  <label>Action Taken <span className="req">*</span></label>
                  <select
                    value={itemForm.action}
                    onChange={(e) => setItemForm({ ...itemForm, action: e.target.value })}
                  >
                    <option value="Repaired">Repaired</option>
                    <option value="Replaced">Replaced</option>
                    <option value="Disposed">Disposed</option>
                    <option value="Pending">Pending</option>
                    <option value="Not Required">Not Required</option>
                  </select>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Estimated Cost (&#8377;)</label>
                  <input
                    type="number"
                    min="0"
                    value={itemForm.estimated_cost}
                    onChange={(e) => setItemForm({ ...itemForm, estimated_cost: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="form-group">
                  <label>Actual Cost (&#8377;)</label>
                  <input
                    type="number"
                    min="0"
                    value={itemForm.actual_cost}
                    onChange={(e) => setItemForm({ ...itemForm, actual_cost: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Work Remarks</label>
                <input
                  type="text"
                  placeholder="e.g. Replaced burnt fuse, soldered switch terminal"
                  value={itemForm.remarks}
                  onChange={(e) => setItemForm({ ...itemForm, remarks: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="submit" className="primary-button full-width">
                  Save Item Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaintenanceTasks;
