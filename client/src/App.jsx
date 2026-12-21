import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import api from './api.js';
import { useAuth } from './auth/AuthContext.jsx';

// The login screen is the first thing most sessions render, so it stays in
// the eager entry graph and paints as soon as the small main chunk loads.
import Login from './pages/Login.jsx';

// Every other page is a separate chunk fetched on demand. This keeps the
// entry bundle free of the chart stack (recharts/d3/lodash), the export
// forms, admin tables etc., which is the main LCP lever for this app.
const Setup            = lazy(() => import('./pages/Setup.jsx'));
const ForgotPassword   = lazy(() => import('./pages/ForgotPassword.jsx'));
const EmployeeHome     = lazy(() => import('./pages/EmployeeHome.jsx'));
const TodayReport      = lazy(() => import('./pages/TodayReport.jsx'));
const MyReports        = lazy(() => import('./pages/MyReports.jsx'));
const Profile          = lazy(() => import('./pages/Profile.jsx'));
const AdminDashboard   = lazy(() => import('./pages/AdminDashboard.jsx'));
const AllReports       = lazy(() => import('./pages/AllReports.jsx'));
const ManageEmployees  = lazy(() => import('./pages/ManageEmployees.jsx'));
const AdminSettings    = lazy(() => import('./pages/AdminSettings.jsx'));
const AdminProfile     = lazy(() => import('./pages/AdminProfile.jsx'));
const AuditLog         = lazy(() => import('./pages/AuditLog.jsx'));
const TeamFeed         = lazy(() => import('./pages/TeamFeed.jsx'));
const TeamSummary      = lazy(() => import('./pages/TeamSummary.jsx'));
const AdminReportDetail = lazy(() => import('./pages/AdminReportDetail.jsx'));

/**
 * Suspense fallback for lazy routes and the pre-auth gate.
 * Deliberately a real, styled shell (not a blank page): it keeps a large
 * visible element on screen while route chunks stream in, so LCP does not
 * regress to "blank root div" moments between chunk loads.
 */
function BootShell() {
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

  // While the token is being validated, keep the styled boot shell visible
  // instead of an empty document.
  if (!authReady) return <BootShell />;

  const home = user
    ? (user.role === 'admin' ? '/admin' : '/employee')
    : setupRequired ? '/setup' : '/login';

  return (
    <Suspense fallback={<BootShell />}>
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
    </Suspense>
  );
}
