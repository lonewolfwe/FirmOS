import { ArrowUpRight } from 'lucide-react';
import type { OverviewMetric } from '../../types/firmos';

interface MetricCardProps {
  metric: OverviewMetric;
  onSelect: (metric: OverviewMetric) => void;
}

const DELTA_TONE_CLASSES: Record<OverviewMetric['deltaTone'], string> = {
  positive: 'text-[#15803D]',
  neutral: 'text-[#475569]',
  warning: 'text-[#B45309]',
  critical: 'text-[#B91C1C]',
};

export function MetricCard({ metric, onSelect }: MetricCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(metric)}
      className="group flex flex-col justify-between rounded-lg border border-[#E4E9F0] bg-white p-5 text-left transition-colors duration-150 hover:border-[#B8C7D9] hover:bg-[#FCFDFE]"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#475569]">
          {metric.label}
        </span>
        <ArrowUpRight
          className="h-4 w-4 shrink-0 text-[#94A3B8] transition-colors group-hover:text-[#0B1F3A]"
          aria-hidden="true"
        />
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-3">
        <span className="font-mono text-[30px] font-semibold leading-none tracking-[-0.03em] text-[#0B1F3A] tabular-nums">
          {metric.value.toLocaleString('en-IN')}
        </span>
        <span
          className={`shrink-0 text-[12px] font-medium tabular-nums ${DELTA_TONE_CLASSES[metric.deltaTone]}`}
        >
          {metric.deltaLabel}
        </span>
      </div>

      <p className="mt-3 text-[12px] text-[#64748B] tabular-nums">
        {metric.subtext}
      </p>
    </button>
  );
}
