import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { DeadlineItem, FilingCategory, NavSectionId } from '../../types/firmos';

interface UpcomingDeadlinesCardProps {
  deadlines: DeadlineItem[];
  onViewAll: (section: NavSectionId) => void;
}

type CategoryFilter = 'All' | Extract<FilingCategory, 'GST' | 'Direct Tax' | 'Audit'>;

const FILTER_OPTIONS: CategoryFilter[] = ['All', 'GST', 'Direct Tax', 'Audit'];

export function UpcomingDeadlinesCard({
  deadlines,
  onViewAll,
}: UpcomingDeadlinesCardProps) {
  const [category, setCategory] = useState<CategoryFilter>('All');

  const visibleDeadlines = useMemo(() => {
    return category === 'All'
      ? deadlines
      : deadlines.filter((item) => item.category === category);
  }, [deadlines, category]);

  return (
    <section
      aria-labelledby="upcoming-deadlines-heading"
      className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E4E9F0] px-5 py-4">
        <div>
          <h2
            id="upcoming-deadlines-heading"
            className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B1F3A]"
          >
            Upcoming Deadlines
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Statutory filing schedule
          </p>
        </div>

        <button
          type="button"
          onClick={() => onViewAll('deadlines')}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#1C406D] transition-colors hover:text-[#0B1F3A] whitespace-nowrap shrink-0"
        >
          <span>Calendar</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Interactive category selector */}
      <div className="flex items-center gap-1 border-b border-[#E4E9F0] bg-[#F9FAFC] px-5 py-2.5">
        {FILTER_OPTIONS.map((option) => {
          const isActive = category === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setCategory(option)}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-[#0B1F3A] shadow-sm ring-1 ring-[#DCE3EC]'
                  : 'text-[#64748B] hover:text-[#0B1F3A]'
              }`}
            >
              {option === 'Direct Tax' ? 'Tax' : option}
            </button>
          );
        })}
      </div>

      <ul className="divide-y divide-[#F1F5F9]">
        {visibleDeadlines.map((deadline) => {
          const pct = Math.round((deadline.clientsFiled / deadline.clientsAffected) * 100);
          return (
            <li key={deadline.id} className="px-5 py-3.5 transition-colors hover:bg-[#F9FAFC]">
              <div className="flex items-start gap-3.5">
                {/* Clean unboxed typographic date block */}
                <div className="flex w-11 shrink-0 flex-col items-center rounded border border-[#E4E9F0] bg-[#F9FAFC] py-1.5 text-center">
                  <span className="text-[10px] font-semibold tracking-[0.04em] text-[#64748B]">
                    {deadline.month}
                  </span>
                  <span className="font-mono text-[15px] font-semibold leading-tight text-[#0B1F3A] tabular-nums">
                    {deadline.day}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold leading-snug text-[#0F172A]">
                      {deadline.title}
                    </p>
                    {deadline.urgency === 'Urgent' && (
                      <span className="shrink-0 text-[11px] font-semibold text-[#B91C1C]">
                        Urgent
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 text-[12px] text-[#64748B]">
                    {deadline.category}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {deadline.owner}
                  </p>

                  {/* Hairline readiness bar */}
                  <div className="mt-2.5 flex items-center gap-2.5">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#EBF0F6]"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${deadline.title} completion`}
                    >
                      <div
                        className="h-full bg-[#0B1F3A] transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-[#475569] tabular-nums">
                      {deadline.clientsFiled}/{deadline.clientsAffected}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
