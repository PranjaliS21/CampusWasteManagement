import React, { useEffect, useState } from 'react';
import { TrendingUp, Clock, CheckCircle, AlertTriangle, Users } from 'lucide-react';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import StatCard from '../components/StatCard';
import LocationAnalytics from '../components/LocationAnalytics';
import { analyticsApi } from '../services/api';

export const Analytics = ({
  complaints = [],
  staff = [],
  tasks = [],
  analyticsData = {}
}) => {
  const [monthly, setMonthly] = useState(null);
  const [staffWorkload, setStaffWorkload] = useState(null);

  useEffect(() => {
    analyticsApi.getMonthly().then(setMonthly).catch(() => {});
    analyticsApi.getStaffWorkload().then(setStaffWorkload).catch(() => {});
  }, [complaints.length, staff.length]);

  const totalComplaints = analyticsData.total_complaints ?? complaints.length;
  const resolvedComplaints = analyticsData.resolved_complaints ?? complaints.filter(c => c.status === 'Resolved').length;
  const resolutionRate = analyticsData.resolution_rate ?? (totalComplaints ? Math.round((resolvedComplaints / totalComplaints) * 100) : 0);
  const avgResolutionHours = analyticsData.avg_resolution_hours ?? 0;
  const criticalCount = analyticsData.critical_complaints ?? complaints.filter(c => ['Critical', 'High'].includes(c.priority)).length;

  const monthlyData = {
    labels: monthly?.labels || ['Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Current'],
    datasets: [
      {
        label: 'Reported Complaints',
        data: monthly?.reported || [0, 0, 0, 0, 0, totalComplaints],
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37,99,235,0.12)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Confirmed Resolved',
        data: monthly?.resolved || [0, 0, 0, 0, 0, resolvedComplaints],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16,185,129,0.10)',
        fill: true,
        tension: 0.35,
      }
    ]
  };

  const categories = ['Waste', 'Furniture', 'Electrical', 'Plumbing', 'Infrastructure', 'Other'];
  const categoryCounts = categories.map(cat => complaints.filter(c => c.category === cat).length);
  const categoryChartData = {
    labels: categories,
    datasets: [{
      data: categoryCounts,
      backgroundColor: ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899', '#64748b'],
      borderWidth: 0,
    }]
  };

  const priorities = ['Critical', 'High', 'Moderate', 'Medium', 'Low'];
  const priorityCounts = priorities.map(p => complaints.filter(c => c.priority === p).length);
  const priorityChartData = {
    labels: priorities,
    datasets: [{
      label: 'Complaints',
      data: priorityCounts,
      backgroundColor: ['#dc2626', '#ea580c', '#d97706', '#f59e0b', '#16a34a'],
      borderRadius: 6
    }]
  };

  const allItems = tasks.flatMap(t => t.items || []);
  const repairedQty = allItems.filter(i => i.action === 'Repaired').reduce((s, i) => s + (i.quantity || 1), 0);
  const replacedQty = allItems.filter(i => i.action === 'Replaced').reduce((s, i) => s + (i.quantity || 1), 0);
  const disposedQty = allItems.filter(i => i.action === 'Disposed').reduce((s, i) => s + (i.quantity || 1), 0);

  const repairReplacementChartData = {
    labels: ['Repaired', 'Replaced', 'Disposed'],
    datasets: [{
      label: 'Total Units Actioned',
      data: [repairedQty, replacedQty, disposedQty],
      backgroundColor: ['#10b981', '#6366f1', '#f97316'],
      borderRadius: 6
    }]
  };

  const staffChartData = {
    labels: staffWorkload?.staff_names || staff.map(s => s.name),
    datasets: [
      {
        label: 'High / Critical',
        data: staffWorkload?.high_priority || staff.map(s => s.priority_breakdown?.high || 0),
        backgroundColor: '#ef4444',
        borderRadius: 4
      },
      {
        label: 'Moderate / Medium',
        data: staffWorkload?.moderate_priority || staff.map(s => s.priority_breakdown?.moderate || 0),
        backgroundColor: '#f59e0b',
        borderRadius: 4
      },
      {
        label: 'Low',
        data: staffWorkload?.low_priority || staff.map(s => s.priority_breakdown?.low || 0),
        backgroundColor: '#10b981',
        borderRadius: 4
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' } },
    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
  };

  // Compute dynamic top category insight from real DB data
  const topCatIndex = categoryCounts.indexOf(Math.max(...categoryCounts));
  const topCat = categoryCounts[topCatIndex] > 0 ? categories[topCatIndex] : 'None';

  return (
    <div className="analytics-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">EXECUTIVE INTELLIGENCE</span>
          <h1>Campus Analytics &amp; Performance Reports</h1>
          <p>Live database metrics on complaint resolution cycles, hardware repairs, and balanced crew workload.</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard title="Campus Resolution Rate" value={`${resolutionRate}%`} note="Confirmed completed tickets" icon={CheckCircle} color="green" />
        <StatCard title="Avg. Resolution Time" value={`${avgResolutionHours} hrs`} note="Calculated from DB timestamps" icon={Clock} color="blue" />
        <StatCard title="Active Technician Load" value={staff.reduce((s, st) => s + (st.workload || 0), 0)} note="Live active assignments" icon={Users} color="orange" />
        <StatCard title="High / Critical Issues" value={criticalCount} note="Elevated priority complaints" icon={AlertTriangle} color="red" />
      </div>

      <div className="charts-grid">
        <LocationAnalytics />

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>1. Monthly Complaints: Reported vs. Resolved</h2>
              <p>Calculated directly from database timestamps</p>
            </div>
          </div>
          <div className="chart-wrap">
            <Line data={monthlyData} options={chartOptions} />
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>2. Complaints by Category</h2>
              <p>Breakdown across waste, furniture, plumbing, electrical, infrastructure</p>
            </div>
          </div>
          <div className="doughnut-wrap">
            <Doughnut
              data={categoryChartData}
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, cutout: '70%' }}
            />
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>3. Complaints by Priority Level</h2>
              <p>Risk severity distribution</p>
            </div>
          </div>
          <div className="chart-wrap">
            <Bar data={priorityChartData} options={chartOptions} />
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>4. Physical Items: Repaired vs Replaced vs Disposed</h2>
              <p>Calculated strictly from maintenance item logs</p>
            </div>
          </div>
          <div className="chart-wrap">
            <Bar data={repairReplacementChartData} options={chartOptions} />
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>5. Staff Priority &amp; Workload Balance</h2>
            <p>High, Moderate, and Low priority active assignments per technician</p>
          </div>
        </div>
        <div className="chart-wrap-wide" style={{ height: 260 }}>
          <Bar
            data={staffChartData}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'bottom' } },
              scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } } }
            }}
          />
        </div>
      </section>

      <section className="panel insight-panel">
        <div className="insight-icon">
          <TrendingUp size={24} />
        </div>
        <div className="insight-text">
          <h3>6. Live Database Summary Insight</h3>
          <p>
            {totalComplaints === 0
              ? 'No complaints recorded in the database yet.'
              : `${totalComplaints} total complaints logged (${resolvedComplaints} confirmed resolved, ${resolutionRate}% completion rate). Highest volume category: ${topCat} (${categoryCounts[topCatIndex]} tickets).`}
          </p>
        </div>
      </section>
    </div>
  );
};

export default Analytics;
