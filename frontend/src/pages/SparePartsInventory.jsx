import React, { useState, useEffect } from 'react';
import {
  Package, Search, Plus, AlertTriangle, CheckCircle2, XCircle, Edit3, History
} from 'lucide-react';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { inventoryApi } from '../services/api';

export const SparePartsInventory = ({ onInventoryUpdated }) => {
  const { effectiveRole } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [parts, setParts] = useState([]);
  const [summary, setSummary] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'audit'

  // Add / Edit Modals (Admin only)
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '', category: 'Electrical', description: '', available_qty: 0,
    min_threshold: 5, unit: 'pcs', unit_cost: 0, supplier_name: ''
  });
  const [editingPart, setEditingPart] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [errorMsg, setErrorMsg] = useState('');

  const loadInventory = async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.list({
        search,
        category: categoryFilter,
        stock_status: statusFilter
      });
      setParts(res.parts || []);
      setSummary(res.summary || {});
      if (isAdmin) {
        const txRes = await inventoryApi.getTransactions();
        setTransactions(txRes.transactions || []);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to load spare parts inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, [categoryFilter, statusFilter, isAdmin]);

  const displayedParts = parts.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${p.part_code} ${p.name} ${p.category} ${p.description || ''}`.toLowerCase().includes(q);
  });

  const handleCreatePart = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await inventoryApi.create(addForm);
      setShowAddModal(false);
      setAddForm({
        name: '', category: 'Electrical', description: '', available_qty: 0,
        min_threshold: 5, unit: 'pcs', unit_cost: 0, supplier_name: ''
      });
      await loadInventory();
      if (onInventoryUpdated) onInventoryUpdated();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not create spare part.');
    }
  };

  const openEditModal = (part) => {
    setEditingPart(part);
    setEditForm({
      name: part.name,
      category: part.category,
      description: part.description || '',
      available_qty: part.available_qty,
      reserved_qty: part.reserved_qty,
      min_threshold: part.min_threshold,
      unit: part.unit,
      unit_cost: part.unit_cost,
      supplier_name: part.supplier_name || '',
      remarks: ''
    });
  };

  const handleUpdatePart = async (e) => {
    e.preventDefault();
    if (!editingPart) return;
    setErrorMsg('');
    if (parseInt(editForm.available_qty, 10) < 0 || parseInt(editForm.reserved_qty, 10) < 0) {
      setErrorMsg('Stock quantities cannot be negative.');
      return;
    }
    try {
      await inventoryApi.update(editingPart.id, editForm);
      setEditingPart(null);
      await loadInventory();
      if (onInventoryUpdated) onInventoryUpdated();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not update spare part.');
    }
  };

  const getStockBadgeStyle = (st) => {
    if (st === 'Out of Stock') return { bg: '#fee2e2', color: '#b91c1c' };
    if (st === 'Low Stock') return { bg: '#fef3c7', color: '#b45309' };
    return { bg: '#dcfce7', color: '#15803d' };
  };

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">SPARE PARTS &amp; STOCK</span>
          <h1>Spare Parts Inventory</h1>
          <p>
            {isAdmin
              ? 'Manage campus spare parts catalog, thresholds, stock levels, valuation, and audit transactions.'
              : 'Search real-time spare part availability and stock status before requesting replacements.'}
          </p>
        </div>
        {isAdmin && (
          <button className="primary-button" onClick={() => setShowAddModal(true)}>
            <Plus size={16} /> Add Spare Part
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="login-error-banner" style={{ marginBottom: 14 }}>
          <AlertTriangle size={15} /> <span>{errorMsg}</span>
        </div>
      )}

      <div className="stats-grid">
        <StatCard title="Total Parts" value={summary.total_parts ?? parts.length} note="Catalog SKUs" icon={Package} color="blue" />
        <StatCard title="Available" value={summary.available_count ?? 0} note="Above min threshold" icon={CheckCircle2} color="green" />
        <StatCard title="Low Stock" value={summary.low_stock_count ?? 0} note="At or below threshold" icon={AlertTriangle} color="orange" />
        <StatCard title="Out of Stock" value={summary.out_of_stock_count ?? 0} note="Requires purchase request" icon={XCircle} color="red" />
      </div>

      {isAdmin && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            className={activeTab === 'catalog' ? 'primary-button small-btn' : 'secondary-button small-btn'}
            onClick={() => setActiveTab('catalog')}
          >
            <Package size={14} /> Stock Catalog
          </button>
          <button
            type="button"
            className={activeTab === 'audit' ? 'primary-button small-btn' : 'secondary-button small-btn'}
            onClick={() => setActiveTab('audit')}
          >
            <History size={14} /> Inventory Audit Log ({transactions.length})
          </button>
        </div>
      )}

      {activeTab === 'catalog' ? (
        <>
          <div className="filter-toolbar panel">
            <div className="search-field">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search by Part ID, name, category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <label>Category:</label>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="All">All Categories</option>
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="Furniture">Furniture</option>
                <option value="Waste">Waste</option>
                <option value="Infrastructure">Infrastructure</option>
                <option value="General">General</option>
              </select>
            </div>

            <div className="filter-group">
              <label>Stock Status:</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="All">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Spare Parts Catalog ({displayedParts.length})</h2>
                {isAdmin && summary.total_inventory_value !== undefined && (
                  <p>Total Inventory Valuation: <strong>&#8377;{Number(summary.total_inventory_value || 0).toLocaleString()}</strong></p>
                )}
              </div>
            </div>

            {loading ? (
              <div className="empty-state"><p>Loading inventory...</p></div>
            ) : displayedParts.length === 0 ? (
              <div className="empty-state"><p>No spare parts match your search criteria.</p></div>
            ) : (
              <div className="table-scroll">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Part ID</th>
                      <th>Spare Part Name</th>
                      <th>Category</th>
                      <th>Available Qty</th>
                      {isAdmin && <th>Reserved</th>}
                      {isAdmin && <th>Min Threshold</th>}
                      <th>Unit</th>
                      <th>Unit Cost</th>
                      <th>Stock Status</th>
                      {isAdmin && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {displayedParts.map((p) => {
                      const badge = getStockBadgeStyle(p.stock_status);
                      return (
                        <tr key={p.id}>
                          <td><span className="complaint-id-tag">{p.part_code}</span></td>
                          <td>
                            <strong>{p.name}</strong>
                            {p.description && <div style={{ fontSize: 11.5, color: '#64748b' }}>{p.description}</div>}
                          </td>
                          <td><span className="category-tag">{p.category}</span></td>
                          <td><strong>{p.available_qty}</strong></td>
                          {isAdmin && <td>{p.reserved_qty}</td>}
                          {isAdmin && <td>{p.min_threshold}</td>}
                          <td>{p.unit}</td>
                          <td>&#8377;{Number(p.unit_cost || 0).toLocaleString()}</td>
                          <td>
                            <span style={{
                              background: badge.bg, color: badge.color,
                              padding: '3px 9px', borderRadius: 20, fontSize: 11.5, fontWeight: 700
                            }}>
                              {p.stock_status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td>
                              <button className="view-action-btn" onClick={() => openEditModal(p)}>
                                <Edit3 size={13} /> Edit / Stock
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Inventory Audit Log ({transactions.length})</h2>
              <p>Every stock addition, deduction, adjustment, and purchase receipt recorded automatically</p>
            </div>
          </div>
          {transactions.length === 0 ? (
            <div className="empty-state"><p>No inventory transactions recorded yet.</p></div>
          ) : (
            <div className="table-scroll">
              <table className="cc-table">
                <thead>
                  <tr>
                    <th>Part</th>
                    <th>Type</th>
                    <th>Change</th>
                    <th>Prev Qty</th>
                    <th>New Qty</th>
                    <th>Reference</th>
                    <th>Performed By</th>
                    <th>Remarks</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td><strong>{tx.part_name}</strong> <small>({tx.part_code})</small></td>
                      <td><span className="category-tag">{tx.transaction_type}</span></td>
                      <td style={{ fontWeight: 700, color: tx.quantity_change >= 0 ? '#15803d' : '#dc2626' }}>
                        {tx.quantity_change >= 0 ? `+${tx.quantity_change}` : tx.quantity_change}
                      </td>
                      <td>{tx.previous_qty}</td>
                      <td><strong>{tx.new_qty}</strong></td>
                      <td>{tx.reference_id || '-'}</td>
                      <td>{tx.performed_by}</td>
                      <td>{tx.remarks || '-'}</td>
                      <td>{tx.created_at ? new Date(tx.created_at).toLocaleString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Spare Part Modal (Admin) */}
      {showAddModal && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowAddModal(false); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">INVENTORY CATALOG</span>
                <h2>Add New Spare Part</h2>
              </div>
              <button className="close-button" onClick={() => setShowAddModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleCreatePart}>
              <div className="form-group">
                <label>Spare Part Name <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  placeholder="e.g. 32A MCB Circuit Breaker"
                />
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Category</label>
                  <select value={addForm.category} onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}>
                    <option value="Electrical">Electrical</option>
                    <option value="Plumbing">Plumbing</option>
                    <option value="Furniture">Furniture</option>
                    <option value="Waste">Waste</option>
                    <option value="Infrastructure">Infrastructure</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Unit</label>
                  <input type="text" value={addForm.unit} onChange={(e) => setAddForm({ ...addForm, unit: e.target.value })} placeholder="pcs, meters, liters" />
                </div>
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Initial Available Qty</label>
                  <input type="number" min="0" value={addForm.available_qty} onChange={(e) => setAddForm({ ...addForm, available_qty: parseInt(e.target.value, 10) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Min Stock Threshold</label>
                  <input type="number" min="0" value={addForm.min_threshold} onChange={(e) => setAddForm({ ...addForm, min_threshold: parseInt(e.target.value, 10) || 0 })} />
                </div>
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Unit Cost (&#8377;)</label>
                  <input type="number" min="0" step="0.01" value={addForm.unit_cost} onChange={(e) => setAddForm({ ...addForm, unit_cost: parseFloat(e.target.value) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Supplier</label>
                  <input type="text" value={addForm.supplier_name} onChange={(e) => setAddForm({ ...addForm, supplier_name: e.target.value })} placeholder="Supplier name" />
                </div>
              </div>
              <div className="form-group">
                <label>Specifications / Description</label>
                <input type="text" value={addForm.description} onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} />
              </div>
              <button type="submit" className="primary-button full-width">Add Spare Part</button>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Adjust Stock Modal (Admin) */}
      {editingPart && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingPart(null); }}>
          <div className="modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">{editingPart.part_code}</span>
                <h2>Edit Spare Part &amp; Stock</h2>
              </div>
              <button className="close-button" onClick={() => setEditingPart(null)}>&times;</button>
            </div>
            <form onSubmit={handleUpdatePart}>
              <div className="form-group">
                <label>Part Name</label>
                <input type="text" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Available Qty</label>
                  <input type="number" min="0" required value={editForm.available_qty} onChange={(e) => setEditForm({ ...editForm, available_qty: parseInt(e.target.value, 10) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Reserved Qty</label>
                  <input type="number" min="0" value={editForm.reserved_qty} onChange={(e) => setEditForm({ ...editForm, reserved_qty: parseInt(e.target.value, 10) || 0 })} />
                </div>
              </div>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Min Stock Threshold</label>
                  <input type="number" min="0" value={editForm.min_threshold} onChange={(e) => setEditForm({ ...editForm, min_threshold: parseInt(e.target.value, 10) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Unit Cost (&#8377;)</label>
                  <input type="number" min="0" step="0.01" value={editForm.unit_cost} onChange={(e) => setEditForm({ ...editForm, unit_cost: parseFloat(e.target.value) || 0 })} />
                </div>
              </div>
              <div className="form-group">
                <label>Audit Remark (for stock change log)</label>
                <input type="text" placeholder="e.g. Monthly stock recount / issued to electrical workshop" value={editForm.remarks} onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })} />
              </div>
              <button type="submit" className="primary-button full-width">Save Inventory Changes</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SparePartsInventory;
