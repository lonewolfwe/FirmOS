import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ClientAttentionItem, NavSectionId, UrgencyLevel } from '../../types/firmos';

interface ClientsAttentionTableProps {
  clients: ClientAttentionItem[];
  searchQuery: string;
  onSelectClient: (client: ClientAttentionItem) => void;
  onViewAll: (section: NavSectionId) => void;
}

const URGENCY_TEXT_CLASS: Record<UrgencyLevel, string> = {
  Critical: 'text-[#B91C1C] font-semibold',
  High: 'text-[#B45309] font-medium',
  Moderate: 'text-[#475569] font-medium',
};

export function ClientsAttentionTable({
  clients,
  searchQuery,
  onSelectClient,
  onViewAll,
}: ClientsAttentionTableProps) {
  const filteredClients = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return clients;
    return clients.filter(
      (c) =>
        c.clientName.toLowerCase().includes(normalized) ||
        c.taxId.toLowerCase().includes(normalized) ||
        c.issueSummary.toLowerCase().includes(normalized) ||
        c.manager.toLowerCase().includes(normalized) ||
        c.filingType.toLowerCase().includes(normalized)
    );
  }, [clients, searchQuery]);

  return (
    <section
      aria-labelledby="clients-attention-heading"
      className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-[#E4E9F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="clients-attention-heading"
            className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B1F3A]"
          >
            Clients Requiring Attention
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Entities with verification variances, stalled uploads, or partner escalations
          </p>
        </div>

        <button
          type="button"
          onClick={() => onViewAll('clients')}
          className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-[#1C406D] transition-colors hover:text-[#0B1F3A] whitespace-nowrap shrink-0 sm:self-auto"
        >
          <span>Client directory</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E4E9F0] bg-[#F9FAFC] text-[12px] font-medium text-[#64748B]">
              <th scope="col" className="px-5 py-3 font-medium">
                Client entity
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Issue summary
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Manager
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Open flags
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Priority
              </th>
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
            {filteredClients.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-[13px] text-[#64748B]">
                  No flagged clients match “{searchQuery}”.
                </td>
              </tr>
            ) : (
              filteredClients.map((client) => (
                <tr
                  key={client.id}
                  onClick={() => onSelectClient(client)}
                  className="cursor-pointer transition-colors duration-100 hover:bg-[#F9FAFC]"
                >
                  <td className="px-5 py-3.5 align-top">
                    <p className="font-medium text-[#0F172A]">{client.clientName}</p>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      <span>{client.entityType}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px]">{client.taxId}</span>
                    </p>
                  </td>
                  <td className="max-w-[260px] px-4 py-3.5 align-top">
                    <p className="text-[#1E293B]">{client.issueSummary}</p>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      {client.filingType}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      Last contact {client.lastContact}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 align-top text-[#475569] whitespace-nowrap">
                    {client.manager}
                  </td>
                  <td className="px-4 py-3.5 text-right align-top font-mono text-[13px] font-medium text-[#0B1F3A] tabular-nums">
                    {client.openFlags}
                  </td>
                  <td className="px-4 py-3.5 align-top whitespace-nowrap">
                    <span className={`text-[12px] ${URGENCY_TEXT_CLASS[client.urgency]}`}>
                      {client.urgency}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right align-top whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectClient(client);
                      }}
                      className="text-[12px] font-semibold text-[#1C406D] transition-colors hover:text-[#0B1F3A] hover:underline"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
