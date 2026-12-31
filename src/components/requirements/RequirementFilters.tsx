import { Search, X } from 'lucide-react';
import {
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_STATUS_OPTIONS,
} from '../../types/requirements';
import type { FirmClientRecord } from '../../services/onboardingApi';

export interface RequirementFilterValues {
  search: string;
  clientId: string;
  status: string;
  category: string;
  financialPeriod: string;
  includeCancelled: boolean;
}

interface RequirementFiltersProps {
  values: RequirementFilterValues;
  clients?: FirmClientRecord[];
  availablePeriods: string[];
  onChange: (next: RequirementFilterValues) => void;
  onReset: () => void;
}

export function RequirementFilters({
  values,
  clients,
  availablePeriods,
  onChange,
  onReset,
}: RequirementFiltersProps) {
  const hasActiveFilter =
    Boolean(values.search.trim()) ||
    values.clientId !== 'all' ||
    values.status !== 'all' ||
    values.category !== 'all' ||
    values.financialPeriod !== 'all' ||
    values.includeCancelled;

  return (
    <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
        <div className={clients ? 'lg:col-span-3' : 'lg:col-span-4'}>
          <label htmlFor="req-search" className="sr-only">
            Search requirements
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              id="req-search"
              type="text"
              value={values.search}
              onChange={(e) => onChange({ ...values, search: e.target.value })}
              placeholder="Search document, client, assignee…"
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>
        </div>

        {clients && (
          <div className="lg:col-span-3">
            <label htmlFor="req-filter-client" className="sr-only">
              Filter by client
            </label>
            <select
              id="req-filter-client"
              value={values.clientId}
              onChange={(e) => onChange({ ...values, clientId: e.target.value })}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] focus:border-[#0B1F3A] focus:outline-none"
            >
              <option value="all">All clients</option>
              {clients.map((client) => (
                <option key={client.clientId} value={client.clientId}>
                  {client.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="lg:col-span-2">
          <label htmlFor="req-filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="req-filter-status"
            value={values.status}
            onChange={(e) => onChange({ ...values, status: e.target.value })}
            className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] focus:border-[#0B1F3A] focus:outline-none"
          >
            <option value="all">All statuses</option>
            {REQUIREMENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="req-filter-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="req-filter-category"
            value={values.category}
            onChange={(e) => onChange({ ...values, category: e.target.value })}
            className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] focus:border-[#0B1F3A] focus:outline-none"
          >
            <option value="all">All categories</option>
            {REQUIREMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="req-filter-period" className="sr-only">
            Filter by financial period
          </label>
          <select
            id="req-filter-period"
            value={values.financialPeriod}
            onChange={(e) => onChange({ ...values, financialPeriod: e.target.value })}
            className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] focus:border-[#0B1F3A] focus:outline-none"
          >
            <option value="all">All periods</option>
            {availablePeriods.map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[#475569]">
          <input
            type="checkbox"
            checked={values.includeCancelled}
            onChange={(e) => onChange({ ...values, includeCancelled: e.target.checked })}
            className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0B1F3A]"
          />
          <span>Show cancelled requirements</span>
        </label>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1C406D] hover:text-[#0B1F3A]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
