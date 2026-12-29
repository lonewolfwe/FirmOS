import { useMemo, useState } from 'react';
import type { ActivityEvent } from '../../types/firmos';
import { getInitials } from '../../lib/formatters';

interface RecentActivityFeedProps {
  events: ActivityEvent[];
}

type ActivityFilter = 'All' | 'Client' | 'Staff';

export function RecentActivityFeed({ events }: RecentActivityFeedProps) {
  const [filter, setFilter] = useState<ActivityFilter>('All');

  const visibleEvents = useMemo(() => {
    if (filter === 'All') return events;
    return events.filter((event) => event.actorType === filter);
  }, [events, filter]);

  return (
    <section
      aria-labelledby="recent-activity-heading"
      className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E4E9F0] px-5 py-4">
        <div>
          <h2
            id="recent-activity-heading"
            className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B1F3A]"
          >
            Recent Client Activity
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Latest uploads, reviews, and approvals
          </p>
        </div>

        <div className="flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5">
          {(['All', 'Client', 'Staff'] as ActivityFilter[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === option
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1F3A]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-[#F1F5F9]">
        {visibleEvents.map((event) => (
          <li key={event.id} className="flex items-start gap-3 px-5 py-3.5">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border text-[11px] font-semibold ${
                event.actorType === 'Client'
                  ? 'border-[#D5E0EC] bg-[#F2F6FA] text-[#0B1F3A]'
                  : 'border-[#E4E9F0] bg-[#F9FAFC] text-[#475569]'
              }`}
              aria-hidden="true"
            >
              {getInitials(event.actor)}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug text-[#334155]">
                <span className="font-semibold text-[#0F172A]">{event.actor}</span>{' '}
                <span>{event.action}</span>{' '}
                <span className="font-medium text-[#0B1F3A] break-words">
                  {event.subject}
                </span>
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                <span>{event.clientName}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="font-mono text-[11px] tabular-nums">{event.timestamp}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
