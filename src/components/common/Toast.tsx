import { Check, X } from 'lucide-react';

interface ToastProps {
  message: string | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex max-w-[380px] items-center gap-3 rounded-lg border border-[#1E3A5F] bg-[#0B1F3A] px-4 py-3 text-[13px] text-white shadow-lg"
    >
      <Check className="h-4 w-4 shrink-0 text-[#86EFAC]" aria-hidden="true" />
      <span className="leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-1 shrink-0 rounded p-0.5 text-[#CBD5E1] transition-colors hover:bg-white/10 hover:text-white"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
