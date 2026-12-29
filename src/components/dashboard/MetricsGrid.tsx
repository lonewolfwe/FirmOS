import type { OverviewMetric } from '../../types/firmos';
import { MetricCard } from './MetricCard';

interface MetricsGridProps {
  metrics: OverviewMetric[];
  onSelectMetric: (metric: OverviewMetric) => void;
}

export function MetricsGrid({ metrics, onSelectMetric }: MetricsGridProps) {
  return (
    <section aria-label="Key practice metrics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard
            key={metric.id}
            metric={metric}
            onSelect={onSelectMetric}
          />
        ))}
      </div>
    </section>
  );
}
