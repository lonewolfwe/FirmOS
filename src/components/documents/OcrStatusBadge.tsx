import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
} from 'lucide-react';
import { getOcrStatusLabel, type OcrProcessingStatus } from '../../types/ocr';

interface OcrStatusBadgeProps {
  status: OcrProcessingStatus | null | undefined;
  confidence?: number | null;
}

export function OcrStatusBadge({ status, confidence }: OcrStatusBadgeProps) {
  const effective = status ?? 'pending';
  const label = getOcrStatusLabel(effective);

  const classes =
    effective === 'completed'
      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
      : effective === 'needs_review'
        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
        : effective === 'failed'
          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
          : effective === 'processing'
            ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]'
            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]';

  const Icon =
    effective === 'completed'
      ? CheckCircle2
      : effective === 'needs_review'
        ? AlertTriangle
        : effective === 'failed'
          ? AlertCircle
          : effective === 'processing'
            ? Loader2
            : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${classes}`}
    >
      <Icon
        className={`h-3 w-3 shrink-0 ${effective === 'processing' ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
      {typeof confidence === 'number' &&
        (effective === 'completed' || effective === 'needs_review') && (
          <span className="font-mono opacity-80">· {Math.round(confidence)}%</span>
        )}
    </span>
  );
}
