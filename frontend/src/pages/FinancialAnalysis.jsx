import React, { useState, useEffect } from 'react';
import { DollarSign, Download, TrendingUp, ShoppingCart, Package, Clock } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import StatCard from '../components/StatCard';
import { analyticsApi } from '../services/api';

export const FinancialAnalysis = ({ staff = [] }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    department: 'All',
    staff_id: '',
    category: 'All'
  });

  const loadFinancials = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;
      if (filters.department !== 'All') params.department = filters.department;
      if (filters.staff_id) params.staff_id = filters.staff_id;
      if (filters.category !== 'All') params.category = filters.category;

      const res = await analyticsApi.getFinancials(params);
      setData(res);
    } catch (err) {
      console.error('Failed to load financials', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancials();
  }, [filters.start_date, filters.end_date, filters.department, filters.staff_id, filters.category]);

  const summary = data?.summary || {};

  const downloadCsv = () => {
    if (!data) return;
    const rows = [
      ['Complaint ID', 'Title', 'Category', 'Location', 'Estimated Cost', 'Approved Expenditure', 'Actual Cost']
    ];
    for (const c of (data.cost_per_complaint || [])) {
      rows.push([
        c.complaint_id,
        `"${(c.title || '').replace(/"/g, '""')}"`,
        c.category,
        `"${(c.location || '').replace(/"/g, '""')}"`,
        c.estimated,
        c.approved,
        c.actual
      ]);
    }
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campuscare-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthlyChart = {
    labels: (data?.monthly_expenditure || []).map(m => m.month),
    datasets: [
      { label: 'Estimated (₹)', data: (data?.monthly_expenditure || []).map(m => m.estimated), backgroundColor: '#94a3b8', borderRadius: 4 },
      { label: 'Approved (₹)', data: (data?.monthly_expenditure || []).map(m => m.approved), backgroundColor: '#3b82f6', borderRadius: 4 },
      { label: 'Actual (₹)', data: (data?.monthly_expenditure || []).map(m => m.actual), backgroundColor: '#10b981', borderRadius: 4 },
    ]
  };

  const categoryChart = {
    labels: (data?.cost_per_category || []).map(c => c.category),
    datasets: [
      { label: 'Estimated (₹)', data: (data?.cost_per_category || []).map(c => c.estimated), backgroundColor: '#cbd5e1', borderRadius: 4 },
      { label: 'Actual (₹)', data: (data?.cost_per_category || []).map(c => c.actual), backgroundColor: '#6366f1', borderRadius: 4 },
    ]
  };

  const departments = Array.from(new Set(staff.map(s => s.department).filter(Boolean)));

  return (
    <div className="financial-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">EXPENDITURE &amp; BUDGET AUDIT</span>
          <h1>Financial Analysis &amp; Cost Reports</h1>
          <p>Live database comparison of estimated costs, approved purchase expenditure, actual spend, and inventory valuation.</p>
        </div>
        <button className="primary-button" onClick={downloadCsv} disabled={!data}>
          <Download size={16} /> Export CSV Report
        </button>
      </div>

      <div className="filter-toolbar panel">
        <div className="filter-group">
          <label>From:</label>
          <input type="date" value={filters.start_date} onChange={(e) => setFilters({ ...filters, start_date: e.target.value })} />
        </div>
        <div className="filter-group">
          <label>To:</label>
          <input type="date" value={filters.end_date} onChange={(e) => setFilters({ ...filters, end_date: e.target.value })} />
        </div>
        <div className="filter-group">
          <label>Department:</label>
          <select value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value })}>
            <option value="All">All Departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label>Staff:</label>
          <select value={filters.staff_id} onChange={(e) => setFilters({ ...filters, staff_id: e.target.value })}>
            <option value="">All Staff</option>
            {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label>Category:</label>
          <select value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
            <option value="All">All Categories</option>
            <option value="Electrical">Electrical</option>
            <option value="Plumbing">Plumbing</option>
            <option value="Furniture">Furniture</option>
            <option value="Waste">Waste</option>
            <option value="Infrastructure">Infrastructure</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard title="Estimated Maintenance" value={`₹${Number(summary.estimated_maintenance_cost || 0).toLocaleString()}`} note="Items + PR estimates" icon={TrendingUp} color="blue" />
        <StatCard title="Approved Expenditure" value={`₹${Number(summary.approved_expenditure || 0).toLocaleString()}`} note={`${summary.approved_purchase_requests_count || 0} approved PRs`} icon={ShoppingCart} color="purple" />
        <StatCard title="Actual Maintenance Cost" value={`₹${Number(summary.actual_maintenance_cost || 0).toLocaleString()}`} note="Verified actual spend" icon={DollarSign} color="green" />
        <StatCard title="Pending Purchase Spend" value={`₹${Number(summary.pending_purchase_expenditure || 0).toLocaleString()}`} note="Awaiting approval" icon={Clock} color="orange" />
        <StatCard title="Inventory Valuation" value={`₹${Number(summary.inventory_value || 0).toLocaleString()}`} note="Current spare parts stock" icon={Package} color="blue" />
      </div>

      {loading ? (
        <div className="panel empty-state"><p>Calculating financial breakdowns...</p></div>
      ) : (
        <>
          <div className="charts-grid">
            <section className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <h2>Monthly Expenditure (Estimated vs Approved vs Actual)</h2>
                  <p>Grouped by record month</p>
                </div>
              </div>
              <div className="chart-wrap">
                <Bar data={monthlyChart} options={{ responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }} />
              </div>
            </section>

            <section className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <h2>Cost by Complaint Category</h2>
                  <p>Estimated vs Actual spend per trade</p>
                </div>
              </div>
              <div className="chart-wrap">
                <Bar data={categoryChart} options={{ responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }} />
              </div>
            </section>
          </div>

          <div className="charts-grid">
            <section className="panel">
              <div className="panel-heading">
                <div><h2>Cost per Location</h2></div>
              </div>
              <div className="table-scroll">
                <table className="cc-table">
                  <thead><tr><th>Location</th><th>Estimated</th><th>Approved</th><th>Actual</th></tr></thead>
                  <tbody>
                    {(data?.cost_per_location || []).map((l) => (
                      <tr key={l.location}>
                        <td><strong>{l.location}</strong></td>
                        <td>&#8377;{l.estimated.toLocaleString()}</td>
                        <td>&#8377;{l.approved.toLocaleString()}</td>
                        <td><strong>&#8377;{l.actual.toLocaleString()}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div><h2>Cost per Maintenance Staff</h2></div>
              </div>
              <div className="table-scroll">
                <table className="cc-table">
                  <thead><tr><th>Staff Member</th><th>Department</th><th>Estimated</th><th>Actual</th></tr></thead>
                  <tbody>
                    {(data?.cost_per_staff || []).map((s) => (
                      <tr key={s.staff_id}>
                        <td><strong>{s.staff_name}</strong></td>
                        <td>{s.department}</td>
                        <td>&#8377;{s.estimated.toLocaleString()}</td>
                        <td><strong>&#8377;{s.actual.toLocaleString()}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Cost per Complaint ({(data?.cost_per_complaint || []).length})</h2>
                <p>Detailed itemized cost attribution per complaint</p>
              </div>
            </div>
            <div className="table-scroll">
              <table className="cc-table">
                <thead>
                  <tr>
                    <th>Complaint ID</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Location</th>
                    <th>Estimated</th>
                    <th>Approved</th>
                    <th>Actual</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.cost_per_complaint || []).map((c) => (
                    <tr key={c.complaint_id}>
                      <td><span className="complaint-id-tag">{c.complaint_id}</span></td>
                      <td>{c.title}</td>
                      <td>{c.category}</td>
                      <td>{c.location}</td>
                      <td>&#8377;{c.estimated.toLocaleString()}</td>
                      <td>&#8377;{c.approved.toLocaleString()}</td>
                      <td><strong>&#8377;{c.actual.toLocaleString()}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default FinancialAnalysis;
