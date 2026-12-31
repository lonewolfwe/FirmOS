import { Ban, Eye, Pencil } from 'lucide-react';
import type { RequirementRecord } from '../../types/requirements';
import {
  ProcessingStatusBadge,
  RequirementStatusBadge,
  formatIsoDate,
  isRequirementOverdue,
} from './RequirementStatusBadge';

interface RequirementTableProps {
  requirements: RequirementRecord[];
  loading: boolean;
  canManage: boolean;
  onView: (requirement: RequirementRecord) => void;
  onEdit: (requirement: RequirementRecord) => void;
  onCancel: (requirement: RequirementRecord) => void;
}

export function RequirementTable({
  requirements,
  loading,
  canManage,
  onView,
  onEdit,
  onCancel,
}: RequirementTableProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[#E4E9F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
              <th className="px-4 py-3">Document &amp; Category</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">Due Date</th>
              <th className="px-4 py-3">Assigned Staff</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Processing</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading && requirements.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-[#64748B]">
                  Loading requirements…
                </td>
              </tr>
            ) : requirements.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-[#64748B]">
                  No requirements match the current view.
                  {canManage ? ' Create a requirement or pick a predefined CA template to get started.' : ''}
                </td>
              </tr>
            ) : (
              requirements.map((item) => {
                const overdue = isRequirementOverdue(item.dueDate, item.status, item.cancelled);
                return (
                  <tr
                    key={item.requirementId}
                    className={`hover:bg-[#F8FAFC] ${item.cancelled ? 'opacity-70' : ''}`}
                  >
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => onView(item)}
                        className="text-left font-medium text-[#0B1F3A] hover:underline"
                      >
                        {item.title}
                      </button>
                      <p className="mt-0.5 text-[12px] text-[#64748B]">
                        {item.category} · {item.documentType}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-[#334155]">
                      {item.clientName || item.clientId}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#475569]">
                      {item.financialPeriod || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <p
                        className={`font-mono text-[12px] ${
                          overdue ? 'font-semibold text-[#B91C1C]' : 'text-[#334155]'
                        }`}
                      >
                        {formatIsoDate(item.dueDate)}
                      </p>
                      {overdue && (
                        <p className="mt-0.5 text-[11px] font-medium text-[#B91C1C]">Overdue</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[#475569]">
                      {item.assignedToName || (item.assignedTo ? 'Assigned' : 'Unassigned')}
                    </td>
                    <td className="px-4 py-3.5">
                      <RequirementStatusBadge status={item.status} cancelled={item.cancelled} />
                    </td>
                    <td className="px-4 py-3.5">
                      <ProcessingStatusBadge status={item.processingStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onView(item)}
                          title="View details and history"
                          aria-label={`View ${item.title}`}
                          className="rounded p-1.5 text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0B1F3A]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canManage && !item.cancelled && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEdit(item)}
                              title="Edit requirement"
                              aria-label={`Edit ${item.title}`}
                              className="rounded p-1.5 text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0B1F3A]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onCancel(item)}
                              title="Cancel requirement"
                              aria-label={`Cancel ${item.title}`}
                              className="rounded p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
