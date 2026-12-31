import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { getSectionPath } from '../../routes/routeConfig';

export interface ModulePageLayoutProps {
  title: string;
  description: string;
  breadcrumbLabel: string;
  icon: LucideIcon;
  emptyStateTitle: string;
  emptyStateDescription: string;
  plannedItems: string[];
  sections?: { label: string; detail: string }[];
  headerSlot?: ReactNode;
}

export function ModulePageLayout({
  title,
  description,
  breadcrumbLabel,
  icon: Icon,
  emptyStateTitle,
  emptyStateDescription,
  plannedItems,
  sections,
  headerSlot,
}: ModulePageLayoutProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E9F0] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[12px] text-[#64748B]">
            <Link
              to={getSectionPath('overview')}
              className="font-medium text-[#475569] transition-colors hover:text-[#0B1F3A]"
            >
              Overview
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
            <span className="font-medium text-[#0B1F3A]" aria-current="page">
              {breadcrumbLabel}
            </span>
          </nav>

          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-[#0B1F3A]">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#475569]">
            {description}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 self-start sm:self-auto">
          {headerSlot}
          <Link
            to={getSectionPath('overview')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F6F8FB] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 text-[#475569]" aria-hidden="true" />
            <span>Back to overview</span>
          </Link>
        </div>
      </div>

      {sections && sections.length > 0 && (
        <section aria-label={`${title} workspace areas`} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map((section) => (
            <div
              key={section.label}
              className="rounded-lg border border-[#E4E9F0] bg-white p-5"
            >
              <h2 className="text-[14px] font-semibold text-[#0B1F3A]">
                {section.label}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#64748B]">
                {section.detail}
              </p>
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section
          aria-labelledby="module-empty-state-heading"
          className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-14 text-center xl:col-span-7"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#E4E9F0] bg-[#F2F6FA] text-[#0B1F3A]">
            <Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2
            id="module-empty-state-heading"
            className="mt-4 text-[16px] font-semibold text-[#0B1F3A]"
          >
            {emptyStateTitle}
          </h2>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[#64748B]">
            {emptyStateDescription}
          </p>
          <Link
            to={getSectionPath('overview')}
            className="mt-6 inline-flex items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
          >
            Return to practice overview
          </Link>
        </section>

        <section
          aria-labelledby="module-scope-heading"
          className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white xl:col-span-5"
        >
          <div className="border-b border-[#E4E9F0] px-5 py-4">
            <h2
              id="module-scope-heading"
              className="text-[15px] font-semibold text-[#0B1F3A]"
            >
              Planned capabilities
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Scheduled for upcoming implementation phases
            </p>
          </div>
          <ul className="divide-y divide-[#F1F5F9]">
            {plannedItems.map((item, index) => (
              <li
                key={item}
                className="flex items-start gap-3 px-5 py-3.5 text-[13px] text-[#334155]"
              >
                <span className="pt-0.5 font-mono text-[11px] font-medium text-[#64748B] tabular-nums">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <span className="leading-snug">{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
