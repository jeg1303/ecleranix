import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import api from './api.js';
import { useAuth } from './auth/AuthContext.jsx';
import Login from './pages/Login.jsx';
import Setup from './pages/Setup.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import EmployeeHome from './pages/EmployeeHome.jsx';
import TodayReport from './pages/TodayReport.jsx';
import MyReports from './pages/MyReports.jsx';
import Profile from './pages/Profile.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AllReports from './pages/AllReports.jsx';
import ManageEmployees from './pages/ManageEmployees.jsx';
import AdminSettings from './pages/AdminSettings.jsx';
import AdminProfile from './pages/AdminProfile.jsx';
import AuditLog from './pages/AuditLog.jsx';
import TeamFeed from './pages/TeamFeed.jsx';
import TeamSummary from './pages/TeamSummary.jsx';
import AdminReportDetail from './pages/AdminReportDetail.jsx';

// Blocks navigation until auth check is done, then redirects to the right place.
function Protected({ role, children }) {
  const { user, authReady } = useAuth();

  // Still validating the token — render nothing (not a redirect).
  if (!authReady) return null;

  if (!user) return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace />;
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/employee'} replace />;
  return children;
}

export default function App() {
  const { user, authReady } = useAuth();
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    if (!user) {
      api
        .get('/auth/setup-required')
        .then((r) => setSetupRequired(r.data.setupRequired))
        .catch(() => setSetupRequired(false));
    }
  }, [user]);

  // While the token is being validated, show a plain loading screen
  // so the user sees something instead of a black page.
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <svg className="animate-spin h-8 w-8" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm font-medium">Loading…</span>
        </div>
      </div>
    );
  }

  const home = user
    ? (user.role === 'admin' ? '/admin' : '/employee')
    : setupRequired ? '/setup' : '/login';

  return (
    <Routes>
      <Route path="/" element={<Navigate to={home} replace />} />
      <Route path="/setup" element={user ? <Navigate to={home} replace /> : <Setup />} />
      <Route path="/login" element={<Login portal="employee" />} />
      <Route path="/admin/login" element={<Login portal="admin" />} />
      <Route path="/admin/forgot" element={<ForgotPassword />} />

      <Route path="/employee" element={<Protected role="employee"><EmployeeHome /></Protected>} />
      <Route path="/employee/report" element={<Protected role="employee"><TodayReport /></Protected>} />
      <Route path="/employee/feed" element={<Protected role="employee"><TeamFeed role="employee" /></Protected>} />
      <Route path="/employee/reports" element={<Protected role="employee"><MyReports /></Protected>} />
      <Route path="/employee/profile" element={<Protected role="employee"><Profile /></Protected>} />

      <Route path="/admin" element={<Protected role="admin"><AdminDashboard /></Protected>} />
      <Route path="/admin/feed" element={<Protected role="admin"><TeamFeed role="admin" /></Protected>} />
      <Route path="/admin/reports" element={<Protected role="admin"><AllReports /></Protected>} />
      <Route path="/admin/employees" element={<Protected role="admin"><ManageEmployees /></Protected>} />
      <Route path="/admin/settings" element={<Protected role="admin"><AdminSettings /></Protected>} />
      <Route path="/admin/profile" element={<Protected role="admin"><AdminProfile /></Protected>} />
      <Route path="/admin/audit" element={<Protected role="admin"><AuditLog /></Protected>} />
      <Route path="/admin/team-summary" element={<Protected role="admin"><TeamSummary /></Protected>} />
      <Route path="/admin/report/:reportId" element={<Protected role="admin"><AdminReportDetail /></Protected>} />
    </Routes>
  );
}
