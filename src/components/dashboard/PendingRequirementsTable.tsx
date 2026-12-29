import { useMemo, useState } from 'react';
import { ArrowRight, Check, Send } from 'lucide-react';
import type { NavSectionId, RequirementItem, RequirementStatus } from '../../types/firmos';

interface PendingRequirementsTableProps {
  items: RequirementItem[];
  searchQuery: string;
  onSendReminder: (id: string) => void;
  onViewAll: (section: NavSectionId) => void;
}

type FilterOption = 'All' | RequirementStatus;

const FILTER_OPTIONS: FilterOption[] = ['All', 'Overdue', 'Awaiting upload', 'In review'];

const STATUS_TEXT_CLASS: Record<RequirementStatus, string> = {
  Overdue: 'text-[#B91C1C] font-semibold',
  'Awaiting upload': 'text-[#B45309] font-medium',
  'In review': 'text-[#1C406D] font-medium',
};

export function PendingRequirementsTable({
  items,
  searchQuery,
  onSendReminder,
  onViewAll,
}: PendingRequirementsTableProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');

  const counts = useMemo(() => {
    return {
      All: items.length,
      Overdue: items.filter((item) => item.status === 'Overdue').length,
      'Awaiting upload': items.filter((item) => item.status === 'Awaiting upload').length,
      'In review': items.filter((item) => item.status === 'In review').length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => (activeFilter === 'All' ? true : item.status === activeFilter))
      .filter((item) => {
        if (!normalized) return true;
        return (
          item.clientName.toLowerCase().includes(normalized) ||
          item.clientCode.toLowerCase().includes(normalized) ||
          item.requirementTitle.toLowerCase().includes(normalized) ||
          item.engagement.toLowerCase().includes(normalized) ||
          item.assignedTo.toLowerCase().includes(normalized) ||
          item.category.toLowerCase().includes(normalized)
        );
      })
      .sort((a, b) => a.dueSortOrder - b.dueSortOrder);
  }, [items, activeFilter, searchQuery]);

  return (
    <section
      aria-labelledby="pending-requirements-heading"
      className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white"
    >
      <div className="flex flex-col gap-4 border-b border-[#E4E9F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="pending-requirements-heading"
            className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B1F3A]"
          >
            Pending Requirements
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Open client document requests ordered by due date
          </p>
        </div>

        <button
          type="button"
          onClick={() => onViewAll('requirements')}
          className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-[#1C406D] transition-colors hover:text-[#0B1F3A] whitespace-nowrap shrink-0 sm:self-auto"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Interactive segmented filter bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E4E9F0] bg-[#F9FAFC] px-5 py-2.5">
        {FILTER_OPTIONS.map((option) => {
          const isActive = activeFilter === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setActiveFilter(option)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-[#475569] hover:bg-[#EBF0F6] hover:text-[#0B1F3A]'
              }`}
            >
              <span>{option}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isActive ? 'text-white/80' : 'text-[#64748B]'
                }`}
              >
                {counts[option]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E4E9F0] bg-white text-[12px] font-medium text-[#64748B]">
              <th scope="col" className="px-5 py-3 font-medium">
                Client &amp; engagement
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Requirement
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Owner
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Due date
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Status
              </th>
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center">
                  <p className="text-[14px] font-medium text-[#334155]">
                    No pending requirements match your filter
                  </p>
                  <p className="mt-1 text-[13px] text-[#64748B]">
                    Adjust the status filter or clear your search query to view all open requests.
                  </p>
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const reminded = Boolean(item.reminderSentAt);
                return (
                  <tr
                    key={item.id}
                    className="transition-colors duration-100 hover:bg-[#F9FAFC]"
                  >
                    <td className="px-5 py-3.5 align-top">
                      <p className="font-medium text-[#0F172A]">{item.clientName}</p>
                      <p className="mt-0.5 text-[12px] text-[#64748B]">
                        <span className="font-mono text-[11px]">{item.clientCode}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.engagement}</span>
                      </p>
                    </td>
                    <td className="max-w-[230px] px-4 py-3.5 align-top">
                      <p className="text-[#1E293B]">{item.requirementTitle}</p>
                      <p className="mt-0.5 text-[12px] text-[#64748B]">{item.category}</p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-[#475569] whitespace-nowrap">
                      {item.assignedTo}
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-[12px] text-[#334155] tabular-nums whitespace-nowrap">
                      {item.dueDate}
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <span className={`text-[12px] ${STATUS_TEXT_CLASS[item.status]}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right align-top whitespace-nowrap">
                      {item.status === 'In review' ? (
                        <button
                          type="button"
                          onClick={() => onViewAll('verification')}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E4E9F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0B1F3A] transition-colors hover:border-[#B8C7D9] hover:bg-[#F6F8FB]"
                        >
                          Review
                        </button>
                      ) : reminded ? (
                        <span className="inline-flex items-center gap-1 px-1 py-1.5 text-[12px] font-medium text-[#15803D]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sent</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSendReminder(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E9F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0B1F3A] transition-colors hover:border-[#0B1F3A] hover:bg-[#0B1F3A] hover:text-white"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          <span>Remind</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
