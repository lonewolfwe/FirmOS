import { FirmLogo } from '../layout/FirmLogo';

export function AuthLoadingScreen() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-5 rounded-lg border border-[#E4E9F0] bg-white px-10 py-10 shadow-xs">
        <FirmLogo variant="dark" />
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#E4E9F0] border-t-[#0B1F3A]" />
        <div className="text-center">
          <p className="text-[14px] font-medium text-[#0B1F3A]">Verifying session</p>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Checking your FirmOS credentials and access permissions…
          </p>
        </div>
      </div>
    </div>
  );
}
