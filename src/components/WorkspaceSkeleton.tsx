import React from 'react';
import { BrandLogo } from './BrandLogo';

interface WorkspaceSkeletonProps {
  label?: string;
}

const SkeletonBar: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`rounded-lg bg-[var(--wf-surface-muted)] animate-pulse ${className}`}
    aria-hidden="true"
  />
);

export const WorkspaceSkeleton: React.FC<WorkspaceSkeletonProps> = ({
  label = 'Загружаем рабочий контур…',
}) => {
  return (
    <div
      className="min-h-screen bg-[var(--wf-bg)] text-[var(--wf-ink)] flex flex-col lg:flex-row"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--wf-surface)] border-r border-[var(--wf-border)] px-4 py-6 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="px-2">
            <BrandLogo size="md" />
          </div>
          <SkeletonBar className="h-11 w-full rounded-xl" />
          <div className="space-y-2">
            <SkeletonBar className="h-11 w-full rounded-xl" />
            <SkeletonBar className="h-11 w-full rounded-xl" />
            <SkeletonBar className="h-11 w-full rounded-xl" />
            <SkeletonBar className="h-11 w-full rounded-xl" />
          </div>
          <div className="pt-4 border-t border-[var(--wf-border)] space-y-2">
            <SkeletonBar className="h-4 w-24" />
            <SkeletonBar className="h-9 w-full rounded-xl" />
            <SkeletonBar className="h-9 w-full rounded-xl" />
            <SkeletonBar className="h-9 w-full rounded-xl" />
          </div>
        </div>
        <div className="pt-4 border-t border-[var(--wf-border)] flex items-center justify-between gap-2">
          <SkeletonBar className="h-4 w-32" />
          <SkeletonBar className="h-8 w-8 rounded-lg" />
        </div>
      </aside>

      {/* Mobile Top Bar Skeleton */}
      <header className="lg:hidden sticky top-0 z-30 h-13 bg-[var(--wf-surface)]/95 border-b border-[var(--wf-border)] px-4 flex items-center justify-between pt-safe">
        <BrandLogo size="sm" />
        <div className="flex items-center gap-2">
          <SkeletonBar className="h-9 w-20 rounded-xl" />
          <SkeletonBar className="h-9 w-16 rounded-xl" />
        </div>
      </header>

      {/* Main Content Skeleton */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-2">
              <SkeletonBar className="h-3.5 w-32" />
              <SkeletonBar className="h-7 w-56" />
              <p className="text-xs text-[var(--wf-muted)]">{label}</p>
            </div>
            <SkeletonBar className="h-11 w-56 rounded-xl" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-5 space-y-3">
                <SkeletonBar className="h-3.5 w-28" />
                <SkeletonBar className="h-6 w-4/5" />
                <SkeletonBar className="h-4 w-full" />
                <SkeletonBar className="h-12 w-full rounded-xl" />
                <div className="flex gap-2 pt-1">
                  <SkeletonBar className="h-11 w-28 rounded-xl" />
                  <SkeletonBar className="h-11 w-24 rounded-xl" />
                </div>
              </div>

              <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-5 space-y-3">
                <SkeletonBar className="h-4 w-32" />
                <SkeletonBar className="h-14 w-full rounded-xl" />
                <SkeletonBar className="h-14 w-full rounded-xl" />
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-5 space-y-3">
                <SkeletonBar className="h-4 w-24" />
                <SkeletonBar className="h-20 w-full rounded-xl" />
              </div>
              <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-5 space-y-3">
                <SkeletonBar className="h-4 w-28" />
                <SkeletonBar className="h-12 w-full rounded-xl" />
                <SkeletonBar className="h-12 w-full rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
