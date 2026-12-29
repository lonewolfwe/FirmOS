import { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { ClientAttentionItem, NavSectionId } from '../../types/firmos';

interface ClientDetailDrawerProps {
  client: ClientAttentionItem | null;
  onClose: () => void;
  onNavigateModule: (section: NavSectionId) => void;
  onLogReminder: (clientName: string) => void;
}

export function ClientDetailDrawer({
  client,
  onClose,
  onNavigateModule,
  onLogReminder,
}: ClientDetailDrawerProps) {
  useEffect(() => {
    if (!client) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [client, onClose]);

  if (!client) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-drawer-title"
    >
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 bg-[#071527]/40 transition-opacity"
        aria-label="Close client detail drawer"
      />

      <div className="relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-[#E4E9F0] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] px-6 py-5">
          <div className="min-w-0">
            <p className="text-[12px] text-[#64748B]">
              {client.entityType}
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">{client.taxId}</span>
            </p>
            <h2
              id="client-drawer-title"
              className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-[#0B1F3A]"
            >
              {client.clientName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E4E9F0] text-[#475569] transition-colors hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-3 gap-4 border-b border-[#E4E9F0] pb-5">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Priority</p>
              <p
                className={`mt-1 text-[14px] font-semibold ${
                  client.urgency === 'Critical'
                    ? 'text-[#B91C1C]'
                    : client.urgency === 'High'
                      ? 'text-[#B45309]'
                      : 'text-[#334155]'
                }`}
              >
                {client.urgency}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Open flags</p>
              <p className="mt-1 font-mono text-[15px] font-semibold text-[#0B1F3A] tabular-nums">
                {client.openFlags}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Pending docs</p>
              <p className="mt-1 font-mono text-[15px] font-semibold text-[#0B1F3A] tabular-nums">
                {client.pendingDocs}
              </p>
            </div>
          </div>

          <div className="border-b border-[#E4E9F0] py-5">
            <h3 className="text-[13px] font-semibold text-[#0B1F3A]">
              Issue summary
            </h3>
            <p className="mt-1.5 text-[14px] font-medium text-[#0F172A]">
              {client.issueSummary}
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
              {client.detailedNote}
            </p>
          </div>

          <div className="border-b border-[#E4E9F0] py-5">
            <h3 className="text-[13px] font-semibold text-[#0B1F3A]">
              Recommended next steps
            </h3>
            <ul className="mt-3 space-y-2.5 text-[13px] text-[#334155]">
              {client.actionItems.map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="font-mono text-[12px] font-medium text-[#64748B] tabular-nums">
                    0{index + 1}.
                  </span>
                  <span className="leading-snug">{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-4 py-5 text-[13px]">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Engagement partner</p>
              <p className="mt-1 font-medium text-[#0F172A]">{client.partner}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Manager</p>
              <p className="mt-1 font-medium text-[#0F172A]">{client.manager}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Workstream</p>
              <p className="mt-1 font-medium text-[#0F172A]">{client.filingType}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">Last contact</p>
              <p className="mt-1 font-medium text-[#0F172A]">{client.lastContact}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E4E9F0] bg-[#F9FAFC] px-6 py-4">
          <button
            type="button"
            onClick={() => {
              onLogReminder(client.clientName);
              onClose();
            }}
            className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F2F6FA] whitespace-nowrap shrink-0"
          >
            Send follow-up
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigateModule('verification');
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] whitespace-nowrap shrink-0"
          >
            <span>Open verification</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
