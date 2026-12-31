import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { getSectionPath } from '../routes/routeConfig';

export function NotFoundPage() {
  const location = useLocation();

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-lg rounded-lg border border-[#E4E9F0] bg-white px-8 py-12 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#E4E9F0] bg-[#F2F6FA] text-[#0B1F3A]">
          <Compass className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <p className="mt-5 font-mono text-[12px] font-medium text-[#64748B]">
          404 · Route not found
        </p>
        <h1 className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
          This page does not exist
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          The requested path{' '}
          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[12px] text-[#0F172A]">
            {location.pathname}
          </span>{' '}
          is not part of FirmOS.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={getSectionPath('overview')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to overview</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
