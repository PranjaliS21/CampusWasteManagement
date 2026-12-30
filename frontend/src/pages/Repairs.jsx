import React, { useState } from 'react';
import {
  Hammer,
  RefreshCw,
  Trash2,
  DollarSign,
  Filter
} from 'lucide-react';
import StatCard from '../components/StatCard';

export const Repairs = ({ tasks = [] }) => {
  const [filterAction, setFilterAction] = useState('All');

  // Extract all maintenance items from all tasks
  const allItems = tasks.flatMap(task =>
    (task.items || []).map(item => ({
      ...item,
      task_id: task.id,
      complaint_id: task.complaint_id,
      complaint_title: task.complaint_title,
      location: task.location,
      staff_name: task.staff_name
    }))
  );

  // Calculate actual item counts strictly from item records
  const repairedItemsCount = allItems
    .filter(i => i.action === 'Repaired')
    .reduce((sum, i) => sum + (i.quantity || 1), 0);

  const replacedItemsCount = allItems
    .filter(i => i.action === 'Replaced')
    .reduce((sum, i) => sum + (i.quantity || 1), 0);

  const disposedItemsCount = allItems
    .filter(i => i.action === 'Disposed')
    .reduce((sum, i) => sum + (i.quantity || 1), 0);

  const totalActualCost = allItems
    .reduce((sum, i) => sum + (parseFloat(i.actual_cost) || 0), 0);

  const filteredItems = allItems.filter(item => {
    if (filterAction === 'All') return true;
    return item.action === filterAction;
  });

  return (
    <div className="repairs-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSET REMEDIATION</span>
          <h1>Repair & Replacement Tracking</h1>
          <p>Detailed ledger of physical parts repaired, equipment replaced, and campus waste disposed.</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Repaired Units"
          value={repairedItemsCount}
          note="Calculated from item records"
          icon={Hammer}
          color="green"
        />
        <StatCard
          title="Replaced Units"
          value={replacedItemsCount}
          note="New components fitted"
          icon={RefreshCw}
          color="blue"
        />
        <StatCard
          title="Disposed Units"
          value={disposedItemsCount}
          note="Bio-waste & irreparable parts"
          icon={Trash2}
          color="orange"
        />
        <StatCard
          title="Total Expenditure"
          value={`₹${totalActualCost.toLocaleString()}`}
          note="Verified maintenance invoices"
          icon={DollarSign}
          color="purple"
        />
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Item Maintenance Ledger ({filteredItems.length})</h2>
            <p>Granular line-item breakdown distinct from ticket complaint counts</p>
          </div>
          <div className="filter-group-inline">
            <Filter size={15} />
            <select value={filterAction} onChange={(e) => setFilterAction(e.target.value)}>
              <option value="All">All Actions</option>
              <option value="Repaired">Repaired</option>
              <option value="Replaced">Replaced</option>
              <option value="Disposed">Disposed</option>
              <option value="Pending">Pending</option>
              <option value="Not Required">Not Required</option>
            </select>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="empty-state">
            <p>No maintenance items recorded for the chosen action.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Item Description</th>
                  <th>Task / Issue</th>
                  <th>Location</th>
                  <th>Action</th>
                  <th>Quantity</th>
                  <th>Est. Cost</th>
                  <th>Actual Cost</th>
                  <th>Handled By</th>
                  <th>Completion Date</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td><strong>{item.item_name}</strong></td>
                    <td>
                      <div className="item-task-cell">
                        <span>{item.complaint_title}</span>
                        <small>Task #{item.task_id} · {item.complaint_id}</small>
                      </div>
                    </td>
                    <td>{item.location}</td>
                    <td>
                      <span className={`action-badge action-${item.action.toLowerCase()}`}>
                        {item.action}
                      </span>
                    </td>
                    <td><b>{item.quantity}</b></td>
                    <td>₹{item.estimated_cost || 0}</td>
                    <td><b>₹{item.actual_cost || 0}</b></td>
                    <td>{item.staff_name || "Assigned Tech"}</td>
                    <td>{item.completion_date || "Pending"}</td>
                    <td>{item.remarks || "-"}</td>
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

export default Repairs;

