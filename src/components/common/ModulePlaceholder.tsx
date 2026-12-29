import { ArrowLeft } from 'lucide-react';
import type { NavItem } from '../../types/firmos';

interface ModulePlaceholderProps {
  item: NavItem;
  onBackToOverview: () => void;
}

export function ModulePlaceholder({
  item,
  onBackToOverview,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E9F0] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[12px] text-[#64748B]">
            Route: {item.primaryRoute}
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#0B1F3A]">
            {item.label}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#475569]">
            {item.description}
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToOverview}
          className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F6F8FB] whitespace-nowrap shrink-0 sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4 text-[#475569]" aria-hidden="true" />
          <span>Back to overview</span>
        </button>
      </div>

      <div className="max-w-3xl rounded-lg border border-[#E4E9F0] bg-white">
        <div className="border-b border-[#E4E9F0] px-6 py-4">
          <h2 className="text-[15px] font-semibold text-[#0B1F3A]">
            Planned module scope
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            This view is a navigation placeholder reserved for the next phase of FirmOS.
          </p>
        </div>

        <ul className="divide-y divide-[#F1F5F9]">
          {item.plannedFeatures.map((feature, index) => (
            <li key={feature} className="flex items-start gap-4 px-6 py-4 text-[14px] text-[#334155]">
              <span className="font-mono text-[12px] font-medium text-[#64748B] tabular-nums pt-0.5">
                0{index + 1}.
              </span>
              <span className="leading-snug">{feature}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
