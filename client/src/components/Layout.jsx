import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { btnAltCls } from './ui.jsx';
import { pendingReports } from '../offline.js';

const ICONS = {
  '/employee': '🏠', '/employee/report': '📝', '/employee/feed': '💬',
  '/employee/reports': '📅', '/employee/profile': '👤', '/employee/templates': '📋',
  '/admin': '📊', '/admin/feed': '💬', '/admin/reports': '🗂️', '/admin/employees': '👥',
  '/admin/settings': '⚙️', '/admin/team-summary': '📨',
  '/admin/profile': '👤', '/admin/audit': '🧾',
};

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('wrp_theme', dark ? 'dark' : 'light');
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export default function Layout({ role, title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();
  const [pending, setPending] = useState(pendingReports().length);

  useEffect(() => {
    const update = () => setPending(pendingReports().length);
    window.addEventListener('wrp:synced', update);
    window.addEventListener('wrp:queued', update);
    return () => {
      window.removeEventListener('wrp:synced', update);
      window.removeEventListener('wrp:queued', update);
    };
  }, []);

  const links =
    role === 'admin'
      ? [
          ['/admin', 'Dashboard'],
          ['/admin/feed', 'Team Feed'],
          ['/admin/reports', 'All Reports'],
          ['/admin/employees', 'Employees'],
          ['/admin/settings', 'Timings & Holidays'],
          ['/admin/team-summary', 'Team Summary'],
          ['/admin/profile', 'Profile'],
          ['/admin/audit', 'Audit Log'],
        ]
      : [
          ['/employee', 'My Summary'],
          ['/employee/report', "Today's Report"],
          ['/employee/feed', 'Team Feed'],
          ['/employee/reports', 'My Reports'],
          ['/employee/profile', 'Profile'],
          ['/employee/templates', 'Templates'],
        ];

  const navLink = (to, label, mobile) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/admin' || to === '/employee'}
      className={({ isActive }) =>
        mobile
          ? `flex-1 min-w-[84px] shrink-0 flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[11px] font-semibold ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`
          : `block px-3 py-2 rounded-lg text-sm ${isActive ? 'bg-blue-600 text-white font-semibold' : 'hover:bg-slate-800 text-slate-200'}`
      }
    >
      <span aria-hidden>{ICONS[to]}</span>
      <span>{label}</span>
    </NavLink>
  );

  return (
    <div className="min-h-screen md:flex bg-slate-100 dark:bg-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-56 flex-col bg-slate-900 text-slate-200 dark:bg-black fixed inset-y-0 left-0">
        <div className="px-4 py-5 border-b border-slate-700">
          <div className="font-bold text-white leading-tight">Work Report Portal</div>
          <div className="text-xs text-slate-400 mt-1">{role === 'admin' ? 'Admin Console' : 'Employee Portal'}</div>
        </div>
        <nav className="flex-1 px-2 py-4 space-y-1">{links.map(([to, label]) => navLink(to, label, false))}</nav>
        <div className="px-4 py-4 border-t border-slate-700 text-xs">
          <div className="text-slate-300 font-semibold truncate">{user?.name}</div>
          <div className="text-slate-500 truncate">{user?.email}</div>
          <button
            onClick={() => { logout(); navigate('/'); }}
            className="mt-3 w-full rounded-lg bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold text-sm px-4 py-3"
          >
            Log out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 md:ml-56 pb-16 md:pb-0">
        <header className="sticky top-0 z-10 bg-white/90 dark:bg-slate-800/90 backdrop-blur border-b border-slate-200 dark:border-slate-700 px-4 py-3 flex items-center gap-3">
          <h1 className="text-lg font-bold flex-1 truncate">{title}</h1>
          {pending > 0 && (
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900 rounded-full px-2 py-1">
              {pending} queued
            </span>
          )}
          <button onClick={toggle} aria-label="Toggle dark mode" className="rounded-lg px-3 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
            {dark ? '☀️' : '🌙'}
          </button>
        </header>
        <main className="p-4 md:p-6 max-w-6xl mx-auto">{children}</main>
      </div>

      {/* Mobile bottom navigation (scrolls when a role has many items) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex overflow-x-auto z-20">
        {links.map(([to, label]) => navLink(to, label, true))}
      </nav>
    </div>
  );
}
