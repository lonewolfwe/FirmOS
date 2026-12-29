interface FirmLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function FirmLogo({ variant = 'light', compact = false }: FirmLogoProps) {
  const isLightOnDark = variant === 'light';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
          isLightOnDark
            ? 'border-white/20 bg-white text-[#0B1F3A]'
            : 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
        }`}
        aria-hidden="true"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="4" y="4" width="16" height="3.2" rx="0.6" fill="currentColor" />
          <rect x="4" y="10.4" width="10.5" height="3.2" rx="0.6" fill="currentColor" />
          <rect x="4" y="16.8" width="5.2" height="3.2" rx="0.6" fill="currentColor" />
          <rect x="16.8" y="10.4" width="3.2" height="9.6" rx="0.6" fill="currentColor" fillOpacity="0.45" />
        </svg>
      </div>
      {!compact && (
        <span
          className={`text-[18px] font-semibold tracking-[-0.025em] whitespace-nowrap shrink-0 ${
            isLightOnDark ? 'text-white' : 'text-[#0B1F3A]'
          }`}
        >
          FirmOS
        </span>
      )}
    </div>
  );
}
