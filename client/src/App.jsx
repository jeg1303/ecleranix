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
import Templates from './pages/Templates.jsx';

function Protected({ role, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace />;
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/employee'} replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const [setupRequired, setSetupRequired] = useState(null);

  useEffect(() => {
    if (!user) {
      api.get('/auth/setup-required').then((r) => setSetupRequired(r.data.setupRequired)).catch(() => setSetupRequired(false));
    }
  }, [user]);

  const home = user ? (user.role === 'admin' ? '/admin' : '/employee') : setupRequired ? '/setup' : '/login';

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
      <Route path="/employee/templates" element={<Protected role="employee"><Templates /></Protected>} />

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
