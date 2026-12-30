import React, { useState, useEffect } from 'react';
import {
  ShoppingCart, Plus, CheckCircle, XCircle, Truck, PackageCheck, Upload, AlertCircle
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { purchaseRequestsApi, inventoryApi, uploadsApi, resolveUploadUrl } from '../services/api';

export const PurchaseRequests = ({
  tasks = [],
  onDataRefresh,
}) => {
  const { effectiveRole } = useAuth();
  const isAdmin = effectiveRole === 'admin';
  const isStaff = effectiveRole === 'staff';

  const [requests, setRequests] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Staff Request Form
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [form, setForm] = useState({
    complaint_id: '',
    spare_part_id: '',
    part_name: '',
    specifications: '',
    quantity_requested: 1,
    unit: 'pcs',
    estimated_unit_price: 0,
    reason: '',
    supplier_info: '',
    supporting_doc_url: ''
  });

  // Admin Review / Receive Modal
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('Approve');
  const [reviewForm, setReviewForm] = useState({
    approved_quantity: 1,
    actual_unit_price: 0,
    actual_total_cost: 0,
    supplier_info: '',
    purchase_reference: '',
    admin_remarks: '',
    rejection_reason: ''
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [prRes, invRes] = await Promise.all([
        purchaseRequestsApi.list({ status: statusFilter }),
        inventoryApi.list()
      ]);
      setRequests(prRes.purchase_requests || []);
      setInventory(invRes.parts || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to load purchase requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const matchedInventoryPart = inventory.find((p) =>
    (form.spare_part_id && String(p.id) === String(form.spare_part_id)) ||
    (form.part_name && p.name.toLowerCase() === form.part_name.trim().toLowerCase())
  );

  const estimatedTotal = (Number(form.quantity_requested) || 0) * (Number(form.estimated_unit_price) || 0);

  const handleSelectInventoryPart = (partId) => {
    const part = inventory.find((p) => String(p.id) === String(partId));
    if (part) {
      setForm((prev) => ({
        ...prev,
        spare_part_id: part.id,
        part_name: part.name,
        specifications: part.description || prev.specifications,
        unit: part.unit || 'pcs',
        estimated_unit_price: part.unit_cost || 0,
        supplier_info: part.supplier_name || prev.supplier_info
      }));
    } else {
      setForm((prev) => ({ ...prev, spare_part_id: '' }));
    }
  };

  const handleDocUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const res = await uploadsApi.upload(file);
      setForm((prev) => ({ ...prev, supporting_doc_url: res.url }));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await purchaseRequestsApi.create({
        ...form,
        spare_part_id: form.spare_part_id || null,
        quantity_requested: parseInt(form.quantity_requested, 10) || 1,
        estimated_unit_price: parseFloat(form.estimated_unit_price) || 0
      });
      setShowRequestModal(false);
      setSuccessMsg('Purchase request submitted for Admin approval.');
      setForm({
        complaint_id: '', spare_part_id: '', part_name: '', specifications: '',
        quantity_requested: 1, unit: 'pcs', estimated_unit_price: 0,
        reason: '', supplier_info: '', supporting_doc_url: ''
      });
      await loadData();
      if (onDataRefresh) onDataRefresh();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not submit purchase request.');
    }
  };

  const openAdminAction = (req, action) => {
    setReviewTarget(req);
    setReviewAction(action);
    const qty = req.approved_quantity ?? req.quantity_requested;
    const unitPrice = req.actual_unit_price ?? req.estimated_unit_price ?? 0;
    setReviewForm({
      approved_quantity: qty,
      actual_unit_price: unitPrice,
      actual_total_cost: req.actual_total_cost ?? (qty * unitPrice),
      supplier_info: req.supplier_info || '',
      purchase_reference: req.purchase_reference || '',
      admin_remarks: req.admin_remarks || '',
      rejection_reason: ''
    });
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      if (reviewAction === 'Order') {
        await purchaseRequestsApi.markOrdered(reviewTarget.id, {
          supplier_info: reviewForm.supplier_info,
          purchase_reference: reviewForm.purchase_reference,
          actual_unit_price: parseFloat(reviewForm.actual_unit_price) || 0,
          actual_total_cost: parseFloat(reviewForm.actual_total_cost) || 0
        });
        setSuccessMsg(`Purchase request ${reviewTarget.request_code} marked as Ordered.`);
      } else if (reviewAction === 'Receive') {
        await purchaseRequestsApi.markReceived(reviewTarget.id, {
          received_quantity: parseInt(reviewForm.approved_quantity, 10) || reviewTarget.quantity_requested,
          actual_unit_price: parseFloat(reviewForm.actual_unit_price) || 0,
          purchase_reference: reviewForm.purchase_reference
        });
        setSuccessMsg(`Purchase request ${reviewTarget.request_code} received and inventory updated!`);
      } else {
        await purchaseRequestsApi.review(reviewTarget.id, {
          action: reviewAction,
          approved_quantity: parseInt(reviewForm.approved_quantity, 10),
          actual_unit_price: parseFloat(reviewForm.actual_unit_price),
          actual_total_cost: parseFloat(reviewForm.actual_total_cost),
          supplier_info: reviewForm.supplier_info,
          purchase_reference: reviewForm.purchase_reference,
          admin_remarks: reviewForm.admin_remarks,
          rejection_reason: reviewForm.rejection_reason
        });
        setSuccessMsg(`Purchase request ${reviewTarget.request_code} updated to ${reviewAction}.`);
      }
      setReviewTarget(null);
      await loadData();
      if (onDataRefresh) onDataRefresh();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Action failed.');
    }
  };

  const assignedComplaints = Array.from(
    new Map(tasks.map((t) => [t.complaint_id, { id: t.complaint_id, title: t.complaint_title }])).values()
  );

  return (
    <div className="purchase-requests-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">PROCUREMENT &amp; SPARE PARTS</span>
          <h1>{isAdmin ? 'Spare Parts Purchase Approvals' : 'Spare Parts Purchase Requests'}</h1>
          <p>
            {isAdmin
              ? 'Approve or reject staff purchase requests, record actual vendor costs, mark orders, and receive stock into inventory.'
              : 'Request spare parts for your assigned complaints and track approval, order, and receipt status.'}
          </p>
        </div>
        {isStaff && (
          <button className="primary-button" onClick={() => setShowRequestModal(true)}>
            <Plus size={16} /> New Purchase Request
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

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {['All', 'Submitted', 'Under Review', 'Approved', 'Ordered', 'Received', 'Rejected', 'Cancelled'].map((st) => (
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

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Purchase Requests ({requests.length})</h2>
            <p>{isAdmin ? 'Inventory is updated ONLY when an Approved/Ordered purchase is marked Received' : 'Only your submitted requests are visible'}</p>
          </div>
        </div>

        {loading ? (
          <div className="empty-state"><p>Loading purchase requests...</p></div>
        ) : requests.length === 0 ? (
          <div className="empty-state"><p>No purchase requests found.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Complaint</th>
                  {isAdmin && <th>Staff Member</th>}
                  <th>Spare Part &amp; Specs</th>
                  <th>Inventory Stock</th>
                  <th>Qty</th>
                  <th>Est. Cost</th>
                  <th>Actual Cost</th>
                  <th>Status</th>
                  <th>Details / Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td><span className="complaint-id-tag">{r.request_code}</span></td>
                    <td>
                      <strong>{r.complaint_id}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.complaint_title}</div>
                    </td>
                    {isAdmin && <td>{r.staff_name}</td>}
                    <td>
                      <strong>{r.part_name}</strong>
                      {r.specifications && <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.specifications}</div>}
                      <div style={{ fontSize: 11, color: '#475569' }}>Reason: {r.reason}</div>
                      {r.supporting_doc_url && (
                        <a href={resolveUploadUrl(r.supporting_doc_url)} target="_blank" rel="noreferrer" style={{ fontSize: 11 }}>
                          View Document
                        </a>
                      )}
                    </td>
                    <td>
                      <span style={{ fontSize: 12 }}>
                        {r.inventory_stock_status} ({r.inventory_available_qty})
                      </span>
                    </td>
                    <td>
                      <div>Req: <b>{r.quantity_requested}</b> {r.unit}</div>
                      {r.approved_quantity != null && (
                        <small style={{ color: '#059669' }}>Appr: <b>{r.approved_quantity}</b></small>
                      )}
                    </td>
                    <td>
                      <div>&#8377;{Number(r.estimated_total_cost || 0).toLocaleString()}</div>
                      <small style={{ color: '#64748b' }}>&#8377;{r.estimated_unit_price}/{r.unit}</small>
                    </td>
                    <td>
                      {r.actual_total_cost != null ? (
                        <div>
                          <strong>&#8377;{Number(r.actual_total_cost).toLocaleString()}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>&#8377;{r.actual_unit_price}/{r.unit}</div>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Pending</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.status === 'Rejected' && r.rejection_reason && (
                        <div style={{ fontSize: 11, color: '#dc2626', marginTop: 4 }}>{r.rejection_reason}</div>
                      )}
                      {r.purchase_reference && (
                        <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>Ref: {r.purchase_reference}</div>
                      )}
                    </td>
                    <td>
                      {isAdmin ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {['Submitted', 'Under Review'].includes(r.status) && (
                            <>
                              <button className="action-btn-green" onClick={() => openAdminAction(r, 'Approve')}>
                                <CheckCircle size={12} /> Approve
                              </button>
                              <button className="action-btn-red" onClick={() => openAdminAction(r, 'Reject')}>
                                <XCircle size={12} /> Reject
                              </button>
                            </>
                          )}
                          {r.status === 'Approved' && (
                            <button className="action-btn-blue" onClick={() => openAdminAction(r, 'Order')}>
                              <Truck size={12} /> Mark Ordered
                            </button>
                          )}
                          {['Approved', 'Ordered'].includes(r.status) && !r.inventory_updated && (
                            <button className="primary-button small-btn" onClick={() => openAdminAction(r, 'Receive')}>
                              <PackageCheck size={12} /> Mark Received
                            </button>
                          )}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: '#475569' }}>
                          {r.supplier_info ? `Supplier: ${r.supplier_info}` : 'Awaiting Admin'}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff New Purchase Request Modal */}
      {showRequestModal && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowRequestModal(false); }}>
          <div className="modal modal-lg">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">SPARE PARTS REQUEST</span>
                <h2>Submit Purchase Request</h2>
              </div>
              <button className="close-button" onClick={() => setShowRequestModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleCreateRequest}>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Assigned Complaint ID <span className="req">*</span></label>
                  <select
                    required
                    value={form.complaint_id}
                    onChange={(e) => setForm({ ...form, complaint_id: e.target.value })}
                  >
                    <option value="">-- Select Assigned Complaint --</option>
                    {assignedComplaints.map((c) => (
                      <option key={c.id} value={c.id}>{c.id} — {c.title}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Select Existing Inventory Part <span className="opt-tag">(Optional)</span></label>
                  <select
                    value={form.spare_part_id}
                    onChange={(e) => handleSelectInventoryPart(e.target.value)}
                  >
                    <option value="">-- New / Custom Spare Part --</option>
                    {inventory.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.part_code} · {p.name} ({p.stock_status}: {p.available_qty} {p.unit})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {matchedInventoryPart && (
                <div className={matchedInventoryPart.available_qty > 0 ? 'login-success-banner' : 'login-error-banner'} style={{ marginBottom: 12 }}>
                  <span>
                    Inventory check for <strong>{matchedInventoryPart.name}</strong>: <strong>{matchedInventoryPart.stock_status}</strong> ({matchedInventoryPart.available_qty} {matchedInventoryPart.unit} available in store).
                  </span>
                </div>
              )}

              <div className="form-row-2">
                <div className="form-group">
                  <label>Spare Part Name <span className="req">*</span></label>
                  <input
                    type="text"
                    required
                    value={form.part_name}
                    onChange={(e) => setForm({ ...form, part_name: e.target.value })}
                    placeholder="e.g. Brass Ball Valve 1-inch"
                  />
                </div>
                <div className="form-group">
                  <label>Specifications</label>
                  <input
                    type="text"
                    value={form.specifications}
                    onChange={(e) => setForm({ ...form, specifications: e.target.value })}
                    placeholder="Size, rating, model"
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Quantity Required <span className="req">*</span></label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.quantity_requested}
                    onChange={(e) => setForm({ ...form, quantity_requested: parseInt(e.target.value, 10) || 1 })}
                  />
                </div>
                <div className="form-group">
                  <label>Estimated Unit Price (&#8377;) <span className="req">*</span></label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.estimated_unit_price}
                    onChange={(e) => setForm({ ...form, estimated_unit_price: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '10px 14px', borderRadius: 8, marginBottom: 12 }}>
                <strong>Estimated Total Cost: &#8377;{estimatedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                <span style={{ fontSize: 12, color: '#475569', marginLeft: 8 }}>
                  ({form.quantity_requested || 0} &times; &#8377;{form.estimated_unit_price || 0})
                </span>
              </div>

              <div className="form-group">
                <label>Reason for Request <span className="req">*</span></label>
                <textarea
                  rows="2"
                  required
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Why is this spare part needed for the complaint?"
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Supplier Info <span className="opt-tag">(Optional)</span></label>
                  <input
                    type="text"
                    value={form.supplier_info}
                    onChange={(e) => setForm({ ...form, supplier_info: e.target.value })}
                    placeholder="Vendor name / contact"
                  />
                </div>
                <div className="form-group">
                  <label>Supporting Quote / Image <span className="opt-tag">(Optional)</span></label>
                  <div className="file-upload-box" style={{ padding: 10 }}>
                    <Upload size={16} />
                    <span>{uploadingDoc ? 'Uploading...' : (form.supporting_doc_url ? 'Attached' : 'Upload quote/photo')}</span>
                    <input type="file" accept="image/*,application/pdf" onChange={handleDocUpload} />
                  </div>
                </div>
              </div>

              <button type="submit" className="primary-button full-width" disabled={uploadingDoc}>
                Submit Purchase Request
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Review / Order / Receive Modal */}
      {reviewTarget && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setReviewTarget(null); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">{reviewTarget.request_code} · {reviewTarget.complaint_id}</span>
                <h2>{reviewAction} Purchase Request</h2>
              </div>
              <button className="close-button" onClick={() => setReviewTarget(null)}>&times;</button>
            </div>
            <form onSubmit={handleAdminSubmit}>
              <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>
                Part: <strong>{reviewTarget.part_name}</strong> (Requested: {reviewTarget.quantity_requested} {reviewTarget.unit}, Est. Total: &#8377;{reviewTarget.estimated_total_cost})
              </p>

              {reviewAction === 'Reject' ? (
                <div className="form-group">
                  <label>Rejection Reason <span className="req">*</span></label>
                  <textarea
                    rows="3"
                    required
                    value={reviewForm.rejection_reason}
                    onChange={(e) => setReviewForm({ ...reviewForm, rejection_reason: e.target.value })}
                    placeholder="Provide clear reason why this request is rejected..."
                  />
                </div>
              ) : (
                <>
                  <div className="form-row-2">
                    <div className="form-group">
                      <label>{reviewAction === 'Receive' ? 'Received Quantity' : 'Approved Quantity'}</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={reviewForm.approved_quantity}
                        onChange={(e) => {
                          const qty = parseInt(e.target.value, 10) || 1;
                          setReviewForm((p) => ({
                            ...p,
                            approved_quantity: qty,
                            actual_total_cost: round2(qty * (parseFloat(p.actual_unit_price) || 0))
                          }));
                        }}
                      />
                    </div>
                    <div className="form-group">
                      <label>Actual Unit Purchase Price (&#8377;)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={reviewForm.actual_unit_price}
                        onChange={(e) => {
                          const price = parseFloat(e.target.value) || 0;
                          setReviewForm((p) => ({
                            ...p,
                            actual_unit_price: price,
                            actual_total_cost: round2((parseInt(p.approved_quantity, 10) || 1) * price)
                          }));
                        }}
                      />
                    </div>
                  </div>
                  <div className="form-row-2">
                    <div className="form-group">
                      <label>Actual Total Cost (&#8377;)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={reviewForm.actual_total_cost}
                        onChange={(e) => setReviewForm({ ...reviewForm, actual_total_cost: parseFloat(e.target.value) || 0 })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Purchase / PO Reference</label>
                      <input
                        type="text"
                        value={reviewForm.purchase_reference}
                        onChange={(e) => setReviewForm({ ...reviewForm, purchase_reference: e.target.value })}
                        placeholder="e.g. PO-2026-041"
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Supplier Details</label>
                    <input
                      type="text"
                      value={reviewForm.supplier_info}
                      onChange={(e) => setReviewForm({ ...reviewForm, supplier_info: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Admin Remarks</label>
                    <input
                      type="text"
                      value={reviewForm.admin_remarks}
                      onChange={(e) => setReviewForm({ ...reviewForm, admin_remarks: e.target.value })}
                    />
                  </div>
                </>
              )}

              <button type="submit" className="primary-button full-width">
                Confirm {reviewAction}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function round2(n) {
  return Math.round(n * 100) / 100;
}

export default PurchaseRequests;
