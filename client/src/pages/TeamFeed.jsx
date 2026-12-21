/**
 * Team Work Feed  –  /employee/feed  &  /admin/feed
 *
 * Enhanced real-time team activity feed showing all employees' daily reports.
 * Features:
 *  - View reports from any date (today and historical)
 *  - Auto-refresh every 30 seconds
 *  - Clear timestamps (posted & edited)
 *  - Date navigation with prev/next buttons
 *  - WhatsApp-style chat bubbles
 *  - Status-based avatar rings
 *  - Expandable work items
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { Badge, statusBadge } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

const STATUS_RING = {
  Present:       'border-emerald-500',
  Late:          'border-amber-500',
  'Extra Hours': 'border-violet-600',
  WFH:           'border-blue-500',
  Absent:        'border-red-500',
};

function initials(name) {
  return String(name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function formatTimestamp(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  
  // Show full date and time for older posts
  return date.toLocaleString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true 
  });
}

function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  
  if (date.getTime() === today.getTime()) return 'Today';
  if (date.getTime() === yesterday.getTime()) return 'Yesterday';
  
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function WorkItems({ items }) {
  const [expanded, setExpanded] = useState(true);
  if (!items || !items.length) return null;
  let n = 0;
  return (
    <div className="mt-3">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
      >
        {expanded ? '▾ Hide work items' : `▸ Show ${items.length} work items`}
      </button>
      {expanded && (
        <div className="mt-2 text-sm space-y-1">
          {items.map((it, i) => {
            if (it.type === 'heading') return (
              <div key={i} className="font-bold text-slate-900 dark:text-white mt-2 first:mt-0">
                {it.text}
              </div>
            );
            if (it.type === 'bullet') return (
              <div key={i} className="ml-3 text-slate-700 dark:text-slate-200">
                • {it.text}
              </div>
            );
            n++;
            return (
              <div key={i} className="ml-3 text-slate-700 dark:text-slate-200">
                {n}. {it.text}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FeedPost({ post, role, currentUserId }) {
  const isOwn = post.userId === currentUserId;
  const isEdited = post.isEdited;
  
  return (
    <div className={`flex gap-3 ${isOwn ? 'flex-row-reverse' : 'flex-row'} animate-slide-in`}>
      {/* Avatar */}
      <div className={`flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm text-white border-[3px] ${STATUS_RING[post.status] || 'border-slate-400'} bg-gradient-to-br from-blue-600 to-violet-600 shadow-md`}>
        {initials(post.authorName)}
      </div>

      {/* Bubble */}
      <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-md
        ${isOwn
          ? 'rounded-tr-sm bg-gradient-to-br from-blue-600 to-blue-700 text-white'
          : 'rounded-tl-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
        }`}>
        
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className={`font-bold text-sm ${isOwn ? 'text-blue-50' : 'text-slate-900 dark:text-white'}`}>
            {post.authorName}{isOwn && ' (you)'}
          </span>
          {statusBadge[post.status] || <Badge>{post.status}</Badge>}
        </div>

        {/* Timestamp */}
        <div className={`text-xs flex items-center gap-2 mb-2 ${isOwn ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
          <span>📅 {formatTimestamp(post.postedAt)}</span>
          {isEdited && (
            <span className={`italic ${isOwn ? 'text-blue-200' : 'text-slate-400'}`}>
              • edited {formatTimestamp(post.updatedAt)}
            </span>
          )}
        </div>

        {/* Times & Stats */}
        <div className={`text-xs flex flex-wrap gap-x-4 gap-y-1 pb-2 border-b ${isOwn ? 'border-blue-500' : 'border-slate-200 dark:border-slate-700'}`}>
          {post.login && <span className="flex items-center gap-1">🕘 In: <strong>{post.login}</strong></span>}
          {post.logout && <span className="flex items-center gap-1">🕕 Out: <strong>{post.logout}</strong></span>}
          {post.wfh && <span className="flex items-center gap-1">🏠 WFH: <strong>{post.wfh}</strong></span>}
          {post.totalHours > 0 && (
            <span className="flex items-center gap-1">
              ⏱ <strong>{post.totalHours}h</strong>
              {post.extraHours > 0 && <span className="text-violet-300">(+{post.extraHours}h extra)</span>}
            </span>
          )}
          {post.earlyLogout && <span className="text-amber-300 font-semibold">⚠ Early logout</span>}
        </div>

        {/* Work items */}
        <WorkItems items={post.items} />

        {/* Admin review link */}
        {role === 'admin' && post.id && (
          <div className="mt-3 pt-2 border-t border-blue-500">
            <Link 
              to={`/admin/report/${post.id}`} 
              className={`text-xs font-bold hover:underline underline-offset-2 transition-colors ${isOwn ? 'text-blue-100 hover:text-white' : 'text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300'}`}
            >
              📋 Review / comment →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TeamFeed({ role }) {
  const { user } = useAuth();
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [posts, setPosts] = useState([]);
  const [notSubmitted, setNotSubmitted] = useState([]);
  const [hasMore, setHasMore] = useState(false);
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
      setHasMore(r.data.hasMore || false);
      setLastUpdated(new Date());
      // No success toast here: routine loads must not announce themselves —
      // a toast changes provider state, and any consumer whose effect keys on
      // this context would re-run and refetch (previous infinite reload loop).
    } catch (e) {
      setError(errMsg(e));
      if (!silent) toast.error('Failed to load feed');
    } finally {
      setLoading(false);
    }
  }, [date, toast]);

  useEffect(() => {
    load();
    // Auto-refresh every 30 s — silent so the UI doesn't flicker.
    timerRef.current = setInterval(() => load(true), 30000);
    return () => clearInterval(timerRef.current);
  }, [load]);

  const resolvedRole = role || user?.role || 'employee';

  const goToDate = (offset) => {
    const d = new Date(date + 'T00:00:00');
    d.setDate(d.getDate() + offset);
    setDate(d.toISOString().slice(0, 10));
  };

  const isToday = date === todayStr();

  return (
    <Layout role={resolvedRole} title="Team Work Feed">
      <div className="max-w-3xl mx-auto">
        {/* Header controls */}
        <div className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 pb-4 mb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-3">
            {/* Date navigation */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => goToDate(-1)}
                disabled={!hasMore && !isToday}
                className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Previous day"
              >
                ◀
              </button>
              <input
                type="date"
                className="rounded-lg border-2 border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 transition-all"
                value={date}
                max={todayStr()}
                onChange={(e) => setDate(e.target.value)}
              />
              <button
                onClick={() => goToDate(1)}
                disabled={isToday}
                className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Next day"
              >
                ▶
              </button>
            </div>

            {/* Date display */}
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {formatDate(date)}
            </div>

            {/* Refresh button */}
            <button
              onClick={() => load()}
              className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-900 transition-colors"
              title="Refresh feed"
            >
              🔄
            </button>

            {/* Last updated */}
            {lastUpdated && (
              <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto">
                Updated {formatTimestamp(lastUpdated.toISOString())}
              </span>
            )}

            {/* Post report button (employee only) */}
            {resolvedRole === 'employee' && isToday && (
              <Link
                to="/employee/report"
                className="rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-bold px-5 py-2.5 shadow-md hover:shadow-lg transition-all"
              >
                ✍️ Post my report
              </Link>
            )}
          </div>
        </div>

        {/* Not submitted yet banner */}
        {notSubmitted.length > 0 && isToday && (
          <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border-2 border-amber-300 dark:border-amber-700 px-4 py-3 text-sm shadow-sm">
            <span className="font-bold text-amber-900 dark:text-amber-200">⏰ Not submitted yet:</span>{' '}
            <span className="text-amber-800 dark:text-amber-300">{notSubmitted.join(', ')}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-900/30 border-2 border-red-300 dark:border-red-700 px-4 py-3 text-sm text-red-800 dark:text-red-200 flex items-center justify-between shadow-sm">
            <span>❌ {error}</span>
            <button onClick={() => load()} className="text-xs font-bold underline ml-3 hover:text-red-900 dark:hover:text-red-100">
              Retry
            </button>
          </div>
        )}

        {/* Feed */}
        {loading ? (
          <div className="space-y-6 mt-2">
            {[1, 2, 3, 4].map((i) => <CardSkeleton key={i} rows={5} />)}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-20 text-slate-500 dark:text-slate-400">
            <div className="text-6xl mb-4">📋</div>
            <div className="font-bold text-lg mb-2 text-slate-700 dark:text-slate-300">
              No reports submitted for {formatDate(date)}
            </div>
            {resolvedRole === 'employee' && isToday && (
              <Link 
                to="/employee/report" 
                className="mt-4 inline-block rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-bold px-6 py-3 shadow-md hover:shadow-lg transition-all"
              >
                🚀 Be the first — submit yours now
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-6 pb-24">
            {posts.map((post) => (
              <FeedPost
                key={post.id}
                post={post}
                role={resolvedRole}
                currentUserId={user?.id}
              />
            ))}
            
            {/* Load earlier button */}
            {hasMore && (
              <div className="text-center py-4">
                <button
                  onClick={() => goToDate(-1)}
                  className="rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-semibold px-5 py-2 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  ⬇ View earlier reports
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
