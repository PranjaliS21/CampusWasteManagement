import React, { useState, useEffect, useCallback } from 'react';
import {
  BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation
} from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ComplaintDetailModal from './components/ComplaintDetailModal';
import LoadingState from './components/LoadingState';
import ErrorMessage from './components/ErrorMessage';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardSelection from './components/DashboardSelection';
import Login from './pages/Login';

// Pages
import Dashboard from './pages/Dashboard';
import StudentDashboard from './pages/StudentDashboard';
import StaffDashboard from './pages/StaffDashboard';
import Complaints from './pages/Complaints';
import ReportProblem from './pages/ReportProblem';
import MaintenanceTasks from './pages/MaintenanceTasks';
import SparePartsInventory from './pages/SparePartsInventory';
import PurchaseRequests from './pages/PurchaseRequests';
import StaffHistory from './pages/StaffHistory';
import Staff from './pages/Staff';
import Repairs from './pages/Repairs';
import FinancialAnalysis from './pages/FinancialAnalysis';
import Analytics from './pages/Analytics';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import SuperAdminOverview from './pages/SuperAdminOverview';

import { AuthProvider, useAuth, ROLE_HOME } from './context/AuthContext';
import {
  complaintsApi,
  staffApi,
  tasksApi,
  analyticsApi,
  notificationsApi,
  purchaseRequestsApi
} from './services/api';

import './App.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

const PAGE_TO_PATH = {
  student: {
    'Overview': '/student/dashboard',
    'Report a Problem': '/student/report',
    'Complaints': '/student/complaints',
    'Notifications': '/student/notifications',
    'Settings': '/student/settings',
  },
  staff: {
    'Overview': '/staff/dashboard',
    'Maintenance Tasks': '/staff/tasks',
    'Spare Parts Inventory': '/staff/inventory',
    'Purchase Requests': '/staff/purchase-requests',
    'Maintenance History': '/staff/history',
    'Notifications': '/staff/notifications',
    'Settings': '/staff/settings',
  },
  admin: {
    'Overview': '/admin/dashboard',
    'Complaints': '/admin/complaints',
    'Report a Problem': '/admin/report',
    'Maintenance Tasks': '/admin/tasks',
    'Staff & Skills': '/admin/staff',
    'Spare Parts Inventory': '/admin/inventory',
    'Purchase Requests': '/admin/purchase-requests',
    'Repair & Replacement': '/admin/repairs',
    'Financial Analysis': '/admin/financials',
    'Analysis & Reports': '/admin/analytics',
    'Notifications': '/admin/notifications',
    'Settings': '/admin/settings',
  },
  super_admin: {
    'Super Admin Overview': '/super-admin/overview',
    'Overview': '/super-admin/overview',
    'Notifications': '/super-admin/notifications',
    'Settings': '/super-admin/settings',
  }
};

function pathToPage(pathname, effectiveRole) {
  const map = PAGE_TO_PATH[effectiveRole] || PAGE_TO_PATH.student;
  for (const [page, p] of Object.entries(map)) {
    if (pathname === p) return page;
  }
  return effectiveRole === 'super_admin' ? 'Super Admin Overview' : (ROLE_HOME[effectiveRole] || 'Overview');
}

function MainApp() {
  const { user, role, effectiveRole, logout, switchInterface } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLiveDatabase, setIsLiveDatabase] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Core Data State
  const [complaints, setComplaints] = useState([]);
  const [staff, setStaff] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [analyticsData, setAnalyticsData] = useState({});
  const [purchaseRequests, setPurchaseRequests] = useState([]);
  const [selectedComplaint, setSelectedComplaint] = useState(null);

  const activePage = pathToPage(location.pathname, effectiveRole);

  const setActivePage = useCallback((pageId) => {
    const map = PAGE_TO_PATH[effectiveRole] || PAGE_TO_PATH.student;
    const targetPath = map[pageId] || Object.values(map)[0];
    if (targetPath) navigate(targetPath);
  }, [effectiveRole, navigate]);

  const handleSwitchInterface = useCallback((nextRole) => {
    switchInterface(nextRole);
    if (nextRole === 'selection') {
      navigate('/select-dashboard');
    } else {
      const targetMap = PAGE_TO_PATH[nextRole];
      if (targetMap) {
        const defaultPath = nextRole === 'super_admin' ? targetMap['Super Admin Overview'] : targetMap['Overview'];
        navigate(defaultPath);
      }
    }
  }, [switchInterface, navigate]);

  // Role-scoped data fetching — students NEVER query admin analytics or staff lists
  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const promises = [
        complaintsApi.getAll(),
        notificationsApi.getAll()
      ];

      const isAdminOrSuper = user.role === 'admin' || user.role === 'super_admin';
      const isStaff = user.role === 'staff';

      if (isStaff) {
        promises.push(tasksApi.getAll());
        promises.push(purchaseRequestsApi.list());
      } else if (isAdminOrSuper) {
        promises.push(staffApi.getAll());
        promises.push(tasksApi.getAll());
        promises.push(analyticsApi.getSummary());
        promises.push(purchaseRequestsApi.list());
      }

      const results = await Promise.all(promises);
      const cRes = results[0];
      const nRes = results[1];

      setComplaints(cRes?.complaints || []);
      setNotifications(nRes?.notifications || []);

      if (isStaff) {
        setTasks(results[2]?.tasks || []);
        setPurchaseRequests(results[3]?.purchase_requests || []);
      } else if (isAdminOrSuper) {
        setStaff(results[2]?.staff || []);
        setTasks(results[3]?.tasks || []);
        setAnalyticsData(results[4] || {});
        setPurchaseRequests(results[5]?.purchase_requests || []);
      }

      setIsLiveDatabase(true);
    } catch (err) {
      console.error('Failed to load data from backend:', err);
      setError('Unable to load data from the CampusCare server. Confirm the backend is running.');
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (user) loadData();
  }, [loadData, user?.id]);

  // Redirect authenticated users onto their authorized home route when on / or /login
  useEffect(() => {
    if (!user) return;
    if (location.pathname === '/' || location.pathname === '/login' || location.pathname === '/reset-password') {
      if (user.role === 'super_admin' && !user.active_interface) {
        navigate('/select-dashboard', { replace: true });
      } else {
        const map = PAGE_TO_PATH[effectiveRole] || PAGE_TO_PATH.student;
        navigate(Object.values(map)[0], { replace: true });
      }
    }
  }, [user, effectiveRole, location.pathname, navigate]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Real API-backed Handlers
  const handleUpdatePriority = async (id, priority, remarks = '') => {
    const res = await complaintsApi.updatePriority(id, priority, remarks);
    if (res?.complaint) {
      setComplaints(prev => prev.map(c => c.id === id ? res.complaint : c));
      if (selectedComplaint?.id === id) setSelectedComplaint(res.complaint);
    }
  };

  const handleUpdateStatus = async (id, status, remarks = '') => {
    const res = await complaintsApi.updateStatus(id, status, remarks);
    if (res?.complaint) {
      setComplaints(prev => prev.map(c => c.id === id ? res.complaint : c));
      if (selectedComplaint?.id === id) setSelectedComplaint(res.complaint);
    }
    await loadData();
  };

  const handleReviewComplaint = async (id, action, remarks, priority) => {
    const res = await complaintsApi.review(id, action, remarks, priority, remarks);
    if (res?.complaint) {
      setComplaints(prev => prev.map(c => c.id === id ? res.complaint : c));
      if (selectedComplaint?.id === id) setSelectedComplaint(res.complaint);
    }
    await loadData();
  };

  const handleVerifyResolution = async (id, action, remarks) => {
    const res = await complaintsApi.verifyResolution(id, action, remarks);
    if (res?.complaint) {
      setComplaints(prev => prev.map(c => c.id === id ? res.complaint : c));
      if (selectedComplaint?.id === id) setSelectedComplaint(res.complaint);
    }
    await loadData();
  };

  const handleAssignStaff = async (complaintId, staffId, remarks = '') => {
    const res = await tasksApi.create({
      complaint_id: complaintId,
      staff_id: parseInt(staffId, 10),
      work_notes: remarks
    });
    if (res?.complaint && selectedComplaint?.id === complaintId) {
      setSelectedComplaint(res.complaint);
    }
    await loadData();
  };

  const handleAutoAssign = async (complaintId) => {
    const res = await tasksApi.autoAssign(complaintId);
    if (res?.complaint && selectedComplaint?.id === complaintId) {
      setSelectedComplaint(res.complaint);
    }
    await loadData();
    return res;
  };

  const handleCreateComplaint = async (newComplaintData) => {
    const res = await complaintsApi.create(newComplaintData);
    const created = res.complaint;
    await loadData();
    return created;
  };

  const handleUpdateTaskStatus = async (taskId, payload) => {
    await tasksApi.updateStatus(taskId, payload);
    await loadData();
  };

  const handleAddItemToTask = async (taskId, itemData) => {
    await tasksApi.addItem(taskId, itemData);
    await loadData();
  };

  const handleAddStaff = async (newStaffData) => {
    const res = await staffApi.create(newStaffData);
    await loadData();
    return res.staff;
  };

  const handleMarkNotificationRead = async (notifId) => {
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, is_read: true } : n));
    await notificationsApi.markRead(notifId);
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    await notificationsApi.markAllRead();
  };

  const openComplaintsCount = complaints.filter(c => !['Resolved', 'Rejected'].includes(c.status)).length;
  const unreadNotificationsCount = notifications.filter(n => !n.is_read).length;

  const goHome = () => {
    const map = PAGE_TO_PATH[effectiveRole] || PAGE_TO_PATH.student;
    navigate(Object.values(map)[0]);
  };

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        mobileMenu={mobileMenu}
        setMobileMenu={setMobileMenu}
        openCount={openComplaintsCount}
        unreadCount={unreadNotificationsCount}
        onLogout={handleLogout}
        effectiveRole={effectiveRole}
        isSuperAdmin={user?.role === 'super_admin'}
        onSwitchInterface={handleSwitchInterface}
      />

      <main className="main-area">
        <Header
          activePage={activePage}
          mobileMenu={mobileMenu}
          setMobileMenu={setMobileMenu}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          unreadCount={unreadNotificationsCount}
          onOpenNotifications={() => setActivePage('Notifications')}
          isLiveDatabase={isLiveDatabase}
          onLogout={handleLogout}
        />

        <div className="page-content">
          {error && <ErrorMessage message={error} onRetry={loadData} />}

          <Routes>
            {/* STUDENT ROUTES */}
            <Route path="/student/dashboard" element={
              <ProtectedRoute allowedRoles={['student']} onGoHome={goHome}>
                <StudentDashboard
                  complaints={complaints}
                  notifications={notifications}
                  onOpenReportModal={() => navigate('/student/report')}
                  onNavigate={setActivePage}
                  onSelectComplaint={setSelectedComplaint}
                />
              </ProtectedRoute>
            } />
            <Route path="/student/report" element={
              <ProtectedRoute allowedRoles={['student']} onGoHome={goHome}>
                <ReportProblem onSubmitComplaint={handleCreateComplaint} onNavigate={setActivePage} />
              </ProtectedRoute>
            } />
            <Route path="/student/complaints" element={
              <ProtectedRoute allowedRoles={['student']} onGoHome={goHome}>
                <Complaints
                  complaints={complaints}
                  onOpenReportModal={() => navigate('/student/report')}
                  onSelectComplaint={setSelectedComplaint}
                />
              </ProtectedRoute>
            } />
            <Route path="/student/notifications" element={
              <ProtectedRoute allowedRoles={['student']} onGoHome={goHome}>
                <Notifications
                  notifications={notifications}
                  onMarkRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllNotificationsRead}
                />
              </ProtectedRoute>
            } />
            <Route path="/student/settings" element={
              <ProtectedRoute allowedRoles={['student']} onGoHome={goHome}>
                <Settings isLiveDatabase={isLiveDatabase} onTestDbConnection={loadData} />
              </ProtectedRoute>
            } />

            {/* MAINTENANCE STAFF ROUTES */}
            <Route path="/staff/dashboard" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <StaffDashboard tasks={tasks} purchaseRequests={purchaseRequests} onNavigate={setActivePage} />
              </ProtectedRoute>
            } />
            <Route path="/staff/tasks" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <MaintenanceTasks
                  tasks={tasks}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onAddItemToTask={handleAddItemToTask}
                  onNavigate={setActivePage}
                />
              </ProtectedRoute>
            } />
            <Route path="/staff/inventory" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <SparePartsInventory />
              </ProtectedRoute>
            } />
            <Route path="/staff/purchase-requests" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <PurchaseRequests tasks={tasks} onDataRefresh={loadData} />
              </ProtectedRoute>
            } />
            <Route path="/staff/history" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <StaffHistory tasks={tasks} purchaseRequests={purchaseRequests} />
              </ProtectedRoute>
            } />
            <Route path="/staff/notifications" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <Notifications
                  notifications={notifications}
                  onMarkRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllNotificationsRead}
                />
              </ProtectedRoute>
            } />
            <Route path="/staff/settings" element={
              <ProtectedRoute allowedRoles={['staff']} onGoHome={goHome}>
                <Settings isLiveDatabase={isLiveDatabase} onTestDbConnection={loadData} />
              </ProtectedRoute>
            } />

            {/* ADMIN ROUTES */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Dashboard
                  complaints={complaints}
                  staff={staff}
                  onOpenReportModal={() => navigate('/admin/report')}
                  onNavigate={setActivePage}
                  onSelectComplaint={setSelectedComplaint}
                  onUpdatePriority={handleUpdatePriority}
                  onUpdateStatus={handleUpdateStatus}
                  analyticsData={analyticsData}
                />
              </ProtectedRoute>
            } />
            <Route path="/admin/complaints" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Complaints
                  complaints={complaints}
                  onOpenReportModal={() => navigate('/admin/report')}
                  onSelectComplaint={setSelectedComplaint}
                  onUpdatePriority={handleUpdatePriority}
                  onUpdateStatus={handleUpdateStatus}
                />
              </ProtectedRoute>
            } />
            <Route path="/admin/report" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <ReportProblem onSubmitComplaint={handleCreateComplaint} onNavigate={setActivePage} />
              </ProtectedRoute>
            } />
            <Route path="/admin/tasks" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <MaintenanceTasks
                  tasks={tasks}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onAddItemToTask={handleAddItemToTask}
                />
              </ProtectedRoute>
            } />
            <Route path="/admin/staff" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Staff staff={staff} onAddStaff={handleAddStaff} onRefreshStaff={loadData} />
              </ProtectedRoute>
            } />
            <Route path="/admin/inventory" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <SparePartsInventory onInventoryUpdated={loadData} />
              </ProtectedRoute>
            } />
            <Route path="/admin/purchase-requests" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <PurchaseRequests tasks={tasks} onDataRefresh={loadData} />
              </ProtectedRoute>
            } />
            <Route path="/admin/repairs" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Repairs tasks={tasks} />
              </ProtectedRoute>
            } />
            <Route path="/admin/financials" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <FinancialAnalysis staff={staff} />
              </ProtectedRoute>
            } />
            <Route path="/admin/analytics" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Analytics complaints={complaints} staff={staff} tasks={tasks} analyticsData={analyticsData} />
              </ProtectedRoute>
            } />
            <Route path="/admin/notifications" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Notifications
                  notifications={notifications}
                  onMarkRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllNotificationsRead}
                />
              </ProtectedRoute>
            } />
            <Route path="/admin/settings" element={
              <ProtectedRoute allowedRoles={['admin']} onGoHome={goHome}>
                <Settings isLiveDatabase={isLiveDatabase} onTestDbConnection={loadData} />
              </ProtectedRoute>
            } />

            {/* SUPER ADMIN COMMAND CENTER ROUTES */}
            <Route path="/super-admin/overview" element={
              <ProtectedRoute allowedRoles={['super_admin']} onGoHome={goHome}>
                <SuperAdminOverview complaints={complaints} staff={staff} analyticsData={analyticsData} />
              </ProtectedRoute>
            } />
            <Route path="/super-admin/notifications" element={
              <ProtectedRoute allowedRoles={['super_admin']} onGoHome={goHome}>
                <Notifications
                  notifications={notifications}
                  onMarkRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllNotificationsRead}
                />
              </ProtectedRoute>
            } />
            <Route path="/super-admin/settings" element={
              <ProtectedRoute allowedRoles={['super_admin']} onGoHome={goHome}>
                <Settings isLiveDatabase={isLiveDatabase} onTestDbConnection={loadData} />
              </ProtectedRoute>
            } />

            <Route path="*" element={<Navigate to={Object.values(PAGE_TO_PATH[effectiveRole] || PAGE_TO_PATH.student)[0]} replace />} />
          </Routes>
        </div>
      </main>

      {selectedComplaint && (
        <ComplaintDetailModal
          complaint={selectedComplaint}
          onClose={() => setSelectedComplaint(null)}
          onReviewComplaint={handleReviewComplaint}
          onVerifyResolution={handleVerifyResolution}
          onUpdatePriority={handleUpdatePriority}
          onAssignStaff={handleAssignStaff}
          onAutoAssign={handleAutoAssign}
          availableStaff={staff}
        />
      )}
    </div>
  );
}

function AuthGate() {
  const { user, initializing } = useAuth();
  const navigate = useNavigate();

  if (initializing) return <LoadingState message="Loading CampusCare..." />;
  if (!user) return <Login />;

  if (user.role === 'super_admin' && !user.active_interface) {
    return <DashboardSelection />;
  }

  return <MainApp />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
