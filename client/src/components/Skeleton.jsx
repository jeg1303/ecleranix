import React from 'react';

export function Skeleton({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 animate-pulse ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 bg-slate-200 dark:bg-slate-700 rounded-lg"
          style={{ width: `${70 + (i * 13) % 30}%` }}
        />
      ))}
    </div>
  );
}

export function CardSkeleton({ rows = 4, className = '' }) {
  return (
    <div className={`bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 ${className}`}>
      <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700 rounded mb-4 animate-pulse" />
      <Skeleton lines={rows} />
    </div>
  );
}
