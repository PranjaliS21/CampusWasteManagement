import React, { useEffect, useState } from 'react';
import {
  ClipboardList, CheckCircle2, Clock, AlertTriangle, Plus, ArrowRight,
  TrendingUp, XCircle, ShieldCheck, DollarSign, ShoppingCart, Wrench
} from 'lucide-react';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import StatCard from '../components/StatCard';
import ComplaintTable from '../components/ComplaintTable';
import { useAuth } from '../context/AuthContext';
import { analyticsApi } from '../services/api';

export const Dashboard = ({
  complaints = [],
  onOpenReportModal,
  onNavigate,
  onSelectComplaint,
  onUpdatePriority,
  onUpdateStatus,
  analyticsData = {}
}) => {
  const { user } = useAuth();
  const [monthly, setMonthly] = useState(null);
  const [staffWorkload, setStaffWorkload] = useState(null);

  useEffect(() => {
    analyticsApi.getMonthly().then(setMonthly).catch(() => {});
    analyticsApi.getStaffWorkload().then(setStaffWorkload).catch(() => {});
  }, [complaints.length]);

  const s = analyticsData || {};
  const totalComplaints = s.total_complaints ?? complaints.length;
  const pendingVerification = s.pending_verification ?? complaints.filter(c => ['Submitted', 'Under Review'].includes(c.status)).length;
  const genuineAccepted = s.genuine_accepted ?? complaints.filter(c => !['Submitted', 'Under Review', 'Rejected'].includes(c.status)).length;
  const rejectedCount = s.rejected_complaints ?? complaints.filter(c => c.status === 'Rejected').length;
  const notYetStarted = s.not_yet_started ?? complaints.filter(c => ['Approved', 'Assigned', 'Not Yet Started'].includes(c.status)).length;
  const inProgress = s.in_progress_complaints ?? complaints.filter(c => c.status === 'In Progress').length;
  const pendingMaint = s.pending_maintenance ?? complaints.filter(c => c.status === 'Pending').length;
  const awaitingVerify = s.awaiting_verification ?? complaints.filter(c => c.status === 'Awaiting Admin Verification').length;
  const resolvedCount = s.resolved_complaints ?? complaints.filter(c => c.status === 'Resolved').length;
  const totalExpenditure = s.total_maintenance_expenditure ?? 0;
  const pendingPR = s.pending_purchase_requests ?? 0;
  const approvedPR = s.approved_purchase_requests ?? 0;
  const rejectedPR = s.rejected_purchase_requests ?? 0;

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
        data: monthly?.resolved || [0, 0, 0, 0, 0, resolvedCount],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16,185,129,0.10)',
        fill: true,
        tension: 0.35,
      }
    ]
  };

  const categories = ['Waste', 'Furniture', 'Electrical', 'Plumbing', 'Infrastructure', 'Other'];
  const categoryCounts = categories.map(cat => complaints.filter(c => c.category === cat).length);

  const categoryDoughnutData = {
    labels: categories,
    datasets: [{
      data: categoryCounts,
      backgroundColor: ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899', '#64748b'],
      borderWidth: 0,
      hoverOffset: 4
    }]
  };

  const staffPriorityData = {
    labels: staffWorkload?.staff_names || [],
    datasets: [
      {
        label: 'High / Critical',
        data: staffWorkload?.high_priority || [],
        backgroundColor: '#ef4444',
        borderRadius: 4,
      },
      {
        label: 'Moderate / Medium',
        data: staffWorkload?.moderate_priority || [],
        backgroundColor: '#f59e0b',
        borderRadius: 4,
      },
      {
        label: 'Low',
        data: staffWorkload?.low_priority || [],
        backgroundColor: '#10b981',
        borderRadius: 4,
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' } },
    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
  };

  const pendingQueue = complaints.filter(c => ['Submitted', 'Under Review', 'Awaiting Admin Verification'].includes(c.status));

  return (
    <div className="dashboard-page">
      <div className="welcome-banner">
        <div className="banner-text">
          <span className="banner-tag">CAMPUSCARE INSTITUTIONAL ADMIN</span>
          <h2>Welcome back, {user?.name || 'Administrator'}!</h2>
          <p>
            Real-time database statistics across complaint verification, balanced staff dispatch, spare parts procurement, and maintenance expenditure.
          </p>
        </div>
        <div className="banner-actions">
          <button className="primary-button light-button" onClick={onOpenReportModal}>
            <Plus size={16} /> Log Complaint
          </button>
        </div>
      </div>

      <div className="section-title">
        <div>
          <h2>Institution-Wide Live Metrics</h2>
          <span>100% dynamically calculated from live database records</span>
        </div>
        <button className="text-button" onClick={() => onNavigate('Financial Analysis')}>
          Financial Reports <ArrowRight size={14} />
        </button>
      </div>

      <div className="stats-grid">
        <StatCard title="Total Complaints" value={totalComplaints} note="All received" icon={ClipboardList} color="blue" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Pending Verification" value={pendingVerification} note="Submitted / Under Review" icon={Clock} color="orange" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Genuine Accepted" value={genuineAccepted} note="Entered maintenance flow" icon={ShieldCheck} color="purple" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Rejected Complaints" value={rejectedCount} note="False / duplicate / invalid" icon={XCircle} color="red" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Not Yet Started" value={notYetStarted} note="Approved / Assigned" icon={Wrench} color="blue" onClick={() => onNavigate('Maintenance Tasks')} />
        <StatCard title="In Progress" value={inProgress} note="Active repair work" icon={TrendingUp} color="purple" onClick={() => onNavigate('Maintenance Tasks')} />
        <StatCard title="Pending Maintenance" value={pendingMaint} note="Awaiting parts / access" icon={AlertTriangle} color="orange" onClick={() => onNavigate('Maintenance Tasks')} />
        <StatCard title="Awaiting Resolution Verify" value={awaitingVerify} note="Needs Admin sign-off" icon={Clock} color="orange" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Confirmed Resolved" value={resolvedCount} note={`${s.resolution_rate ?? 0}% resolution rate`} icon={CheckCircle2} color="green" onClick={() => onNavigate('Complaints')} />
        <StatCard title="Total Expenditure" value={`₹${Number(totalExpenditure).toLocaleString()}`} note="Actual repairs & purchases" icon={DollarSign} color="green" onClick={() => onNavigate('Financial Analysis')} />
        <StatCard title="Pending Parts Requests" value={pendingPR} note="Awaiting Admin approval" icon={ShoppingCart} color="orange" onClick={() => onNavigate('Purchase Requests')} />
        <StatCard title="Approved / Rejected PRs" value={`${approvedPR} / ${rejectedPR}`} note="Purchase requests" icon={ShoppingCart} color="blue" onClick={() => onNavigate('Purchase Requests')} />
      </div>

      <div className="charts-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>Monthly Complaints Trend</h2>
              <p>Live reported vs. confirmed resolved counts (last 6 months)</p>
            </div>
          </div>
          <div className="chart-wrap">
            <Line data={monthlyData} options={chartOptions} />
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>Complaints by Category</h2>
              <p>Distribution across campus maintenance domains</p>
            </div>
          </div>
          <div className="doughnut-wrap">
            <Doughnut
              data={categoryDoughnutData}
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, cutout: '65%' }}
            />
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Staff Workload &amp; Priority Balance</h2>
            <p>Active High, Moderate, and Low-priority complaints distributed per staff member</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Staff & Skills')}>
            Manage Staff <ArrowRight size={14} />
          </button>
        </div>
        <div className="chart-wrap-wide" style={{ height: 260 }}>
          <Bar
            data={staffPriorityData}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'bottom' } },
              scales: {
                x: { stacked: true },
                y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } }
              }
            }}
          />
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Action Required: Verification &amp; Sign-Off Queue ({pendingQueue.length})</h2>
            <p>Complaints awaiting genuine verification or final Admin resolution confirmation</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Complaints')}>
            Full Register &rarr;
          </button>
        </div>
        <ComplaintTable
          complaints={(pendingQueue.length > 0 ? pendingQueue : complaints).slice(0, 8)}
          onSelectComplaint={onSelectComplaint}
          onUpdatePriority={onUpdatePriority}
          onUpdateStatus={onUpdateStatus}
        />
      </section>
    </div>
  );
};

export default Dashboard;
