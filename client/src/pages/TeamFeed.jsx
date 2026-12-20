/**
 * Team Work Feed  –  /employee/feed  &  /admin/feed
 *
 * Chat-style wall showing every team member's daily report for the selected
 * date. Employees can only POST their own report (via TodayReport). Here they
 * read everyone else's submitted work. Auto-refreshes every 30 seconds.
 *
 * Rules:
 *  - Employees: read-only. Can see all reports. Cannot post here.
 *  - Admin: same read-only view, plus a "Review" link on each card.
 *  - The form for submitting is always "Today's Report" – this page is feed-only.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { Badge, statusBadge } from '../components/ui.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

const STATUS_RING = {
  Present:       'border-emerald-400',
  Late:          'border-amber-400',
  'Extra Hours': 'border-violet-500',
  WFH:           'border-blue-500',
  Absent:        'border-red-400',
};

function initials(name) {
  return String(name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function ago(isoStr) {
  if (!isoStr) return '';
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(isoStr).toLocaleDateString();
}

function WorkItems({ items }) {
  const [expanded, setExpanded] = useState(true);
  if (!items || !items.length) return null;
  let n = 0;
  return (
    <div className="mt-2">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
      >
        {expanded ? '▾ Hide work items' : `▸ Show ${items.length} work items`}
      </button>
      {expanded && (
        <div className="mt-2 text-sm text-slate-700 dark:text-slate-300 space-y-0.5">
          {items.map((it, i) => {
            if (it.type === 'heading') return <div key={i} className="font-bold text-slate-900 dark:text-slate-100 mt-1">{it.text}</div>;
            if (it.type === 'bullet')  return <div key={i} className="ml-2">• {it.text}</div>;
            n++;
            return <div key={i} className="ml-2">{n}. {it.text}</div>;
          })}
        </div>
      )}
    </div>
  );
}

function FeedPost({ post, role, currentUserId }) {
  const isOwn = post.userId === currentUserId;
  return (
    <div className={`flex gap-3 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white border-2 ${STATUS_RING[post.status] || 'border-slate-300'} bg-gradient-to-br from-blue-500 to-violet-600`}>
        {initials(post.authorName)}
      </div>

      {/* Bubble */}
      <div className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm
        ${isOwn
          ? 'rounded-tr-sm bg-blue-600 text-white'
          : 'rounded-tl-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
        }`}>
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className={`font-semibold text-sm ${isOwn ? 'text-blue-100' : 'text-slate-900 dark:text-slate-100'}`}>
            {post.authorName}{isOwn && ' (you)'}
          </span>
          {statusBadge[post.status] || <Badge>{post.status}</Badge>}
          <span className={`text-xs ${isOwn ? 'text-blue-200' : 'text-slate-400'}`}>{ago(post.postedAt)}</span>
        </div>

        {/* Times */}
        <div className={`text-xs flex flex-wrap gap-x-3 gap-y-0.5 ${isOwn ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
          {post.login  && <span>🕘 In: {post.login}</span>}
          {post.logout && <span>🕕 Out: {post.logout}</span>}
          {post.wfh    && <span>🏠 WFH: {post.wfh}</span>}
          {post.totalHours > 0 && <span>⏱ {post.totalHours}h{post.extraHours > 0 ? ` (+${post.extraHours}h extra)` : ''}</span>}
          {post.earlyLogout && <span className="text-amber-400">⚠ Early logout</span>}
        </div>

        {/* Work items */}
        <WorkItems items={post.items} />

        {/* Admin review link */}
        {role === 'admin' && post.id && (
          <div className="mt-2">
            <Link to={`/admin/report/${post.id}`} className="text-xs font-semibold text-blue-300 hover:text-white underline underline-offset-2">
              Review / comment →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TeamFeed({ role }) {
  const { user } = useAuth();
  const [date, setDate] = useState(todayStr());
  const [posts, setPosts] = useState([]);
  const [notSubmitted, setNotSubmitted] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const timerRef = useRef(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const r = await api.get('/feed/today', { params: { date } });
      setPosts(r.data.posts);
      setNotSubmitted(r.data.notSubmitted || []);
      setLastUpdated(new Date());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
    // Auto-refresh every 30 s — silent so the UI doesn't flicker.
    timerRef.current = setInterval(() => load(true), 30000);
    return () => clearInterval(timerRef.current);
  }, [load]);

  const resolvedRole = role || user?.role || 'employee';

  return (
    <Layout role={resolvedRole} title="Team Work Feed">
      <div className="max-w-2xl mx-auto">
        {/* Header controls */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <input
            type="date"
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
            value={date}
            max={todayStr()}
            onChange={(e) => setDate(e.target.value)}
          />
          <button
            onClick={() => load()}
            className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            🔄 Refresh
          </button>
          {lastUpdated && (
            <span className="text-xs text-slate-400">Updated {ago(lastUpdated.toISOString())}</span>
          )}
          {resolvedRole === 'employee' && (
            <Link
              to="/employee/report"
              className="ml-auto rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2"
            >
              + Post my report
            </Link>
          )}
        </div>

        {/* Not submitted yet banner */}
        {notSubmitted.length > 0 && (
          <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 px-4 py-2 text-sm text-amber-800 dark:text-amber-200">
            <span className="font-semibold">Not submitted yet:</span>{' '}
            {notSubmitted.join(', ')}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 px-4 py-2 text-sm text-red-700 dark:text-red-300 flex items-center justify-between">
            {error}
            <button onClick={() => load()} className="text-xs font-semibold underline ml-3">Retry</button>
          </div>
        )}

        {/* Feed */}
        {loading ? (
          <div className="space-y-6 mt-2">
            {[1, 2, 3].map((i) => <CardSkeleton key={i} rows={4} />)}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-16 text-slate-400 dark:text-slate-500">
            <div className="text-5xl mb-3">📋</div>
            <div className="font-semibold">No reports submitted yet for {date.split('-').reverse().join('/')}</div>
            {resolvedRole === 'employee' && (
              <Link to="/employee/report" className="mt-4 inline-block rounded-lg bg-blue-600 text-white text-sm font-semibold px-4 py-2">
                Be the first — submit yours now
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-5 pb-24">
            {posts.map((post) => (
              <FeedPost
                key={post.id}
                post={post}
                role={resolvedRole}
                currentUserId={user?.id}
              />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
